import functools
import importlib
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image


def _resolve_device(device: str) -> str:
    import torch

    if device == "auto":
        return "cuda" if torch.cuda.is_available() else "cpu"
    return device


@functools.cache
def _patch_transformers_for_ram() -> None:
    """Adapt RAM's vendored transformers 4.x BERT code to transformers 5 (RAM upstream is unmaintained)."""
    import torch
    import transformers.modeling_utils as mu
    import transformers.pytorch_utils as pu
    from transformers import BertTokenizer

    def no_head_pruning(*_args: Any, **_kwargs: Any) -> Any:
        raise NotImplementedError("RAM head pruning is unsupported on transformers 5")

    # Must run before `ram` is imported: bert.py imports these names from `modeling_utils`.
    for name in ("apply_chunking_to_forward", "find_pruneable_heads_and_indices", "prune_linear_layer"):
        setattr(mu, name, getattr(pu, name, no_head_pruning))

    from ram.models.bert import BertModel, BertPreTrainedModel

    def invert_attention_mask(self: Any, mask: Any) -> Any:
        ext = mask[:, None, None, :] if mask.dim() == 2 else mask[:, None, :, :]
        ext = ext.to(dtype=self.dtype)
        return (1.0 - ext) * torch.finfo(self.dtype).min

    def get_head_mask(self: Any, head_mask: Any, num_hidden_layers: int) -> list[None]:
        if head_mask is not None:
            raise NotImplementedError("RAM head_mask is unsupported on transformers 5")
        return [None] * num_hidden_layers

    base_init_weights = BertPreTrainedModel.init_weights

    # RAM calls `init_weights()` directly; v5 needs `post_init()` first, which re-enters here.
    def init_weights(self: Any) -> None:
        if "all_tied_weights_keys" in self.__dict__:
            base_init_weights(self)
        else:
            self.post_init()

    BertModel.invert_attention_mask = invert_attention_mask
    BertModel.get_head_mask = get_head_mask
    BertPreTrainedModel.init_weights = init_weights

    # RAM's init_tokenizer reads `additional_special_tokens_ids`, removed in transformers 5.
    def init_tokenizer(text_encoder_type: str = "bert-base-uncased") -> Any:
        tok = BertTokenizer.from_pretrained(text_encoder_type)
        tok.add_special_tokens({"bos_token": "[DEC]"})
        tok.add_special_tokens({"additional_special_tokens": ["[ENC]"]})
        tok.enc_token_id = tok.convert_tokens_to_ids("[ENC]")
        return tok

    # `ram.models.ram_plus` as an attribute is the factory function, not the module.
    ram_plus_module: Any = importlib.import_module("ram.models.ram_plus")
    ram_plus_module.init_tokenizer = init_tokenizer


class RamTagger:
    """RAM++ wrapper. Heavy imports are local so the CLI works without the [ram] extra."""

    name = "ram_plus_swin_large_14m"

    def __init__(
        self,
        models_dir: Path,
        *,
        image_size: int = 384,
        threshold: float = 0.68,
        device: str = "auto",
    ) -> None:
        _patch_transformers_for_ram()

        import torch
        from ram import get_transform
        from ram.models import ram_plus

        models_dir.mkdir(parents=True, exist_ok=True)
        weights = models_dir / "ram_plus_swin_large_14m.pth"
        if not weights.exists():
            raise FileNotFoundError(
                f"RAM++ weights not found at {weights}. Download from "
                "https://github.com/xinyu1205/recognize-anything (ram_plus_swin_large_14m.pth)."
            )
        self.image_size = image_size
        self.threshold = threshold
        self.device = _resolve_device(device)
        self.transform = get_transform(image_size=image_size)
        model = ram_plus(pretrained=str(weights), image_size=image_size, vit="swin_l")
        model.eval()
        self.model = model.to(self.device)
        self._torch = torch

    def tag(self, images: list[Image.Image]) -> list[list[tuple[str, float]]]:
        if not images:
            return []
        torch = self._torch
        F = torch.nn.functional
        batch = torch.stack([self.transform(img.convert("RGB")) for img in images]).to(
            self.device, non_blocking=True
        )
        m = self.model
        # Mirror generate_tag but expose sigmoid(logits) so we keep per-class scores.
        with torch.no_grad():
            image_embeds = m.image_proj(m.visual_encoder(batch))
            image_atts = torch.ones(image_embeds.size()[:-1], dtype=torch.long, device=self.device)
            image_cls = image_embeds[:, 0, :]
            bs = image_embeds.size(0)
            des_per_class = int(m.label_embed.shape[0] / m.num_class)

            image_cls = image_cls / image_cls.norm(dim=-1, keepdim=True)
            reweight_scale = m.reweight_scale.exp()
            logits_per_image = (reweight_scale * image_cls @ m.label_embed.t()).view(bs, -1, des_per_class)
            weight_normalized = F.softmax(logits_per_image, dim=2)
            label_embed_reweight = torch.empty(
                bs, m.num_class, 512, device=self.device, dtype=image_embeds.dtype
            )
            reshaped_value = m.label_embed.view(-1, des_per_class, 512)
            for i in range(bs):
                product = weight_normalized[i].unsqueeze(-1) * reshaped_value
                label_embed_reweight[i] = product.sum(dim=1)

            label_embed = F.relu(m.wordvec_proj(label_embed_reweight))
            tagging_embed = m.tagging_head(
                encoder_embeds=label_embed,
                encoder_hidden_states=image_embeds,
                encoder_attention_mask=image_atts,
                return_dict=False,
                mode="tagging",
            )
            logits = m.fc(tagging_embed[0]).squeeze(-1)
            probs = torch.sigmoid(logits).cpu().numpy()
            # RAM masks redundant-class indices via `delete_tag_index`.
            probs[:, m.delete_tag_index] = 0.0

        tag_list: list[Any] = list(m.tag_list)
        out: list[list[tuple[str, float]]] = []
        for row in probs:
            keep = np.where(row >= self.threshold)[0]
            scored = [(str(tag_list[int(i)]), float(row[int(i)])) for i in keep]
            scored.sort(key=lambda kv: kv[1], reverse=True)
            out.append(scored)
        return out
