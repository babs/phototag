# Logged deviations

Review findings accepted without a fix, with the reason. Revisit when the reason no longer holds.

## transformers 5 migration (RAM++ shim in `phototag/models/ram.py`)

- **No automated test for `_patch_transformers_for_ram()`** (`test`). A weight-free harness (q2l `BertModel` in tagging mode + `init_tokenizer`) catches each shim regression, but cannot run in CI until the `[ram]` extra imports cleanly (see below). Parity was checked manually: RAM++ tags and scores bit-identical between transformers 4.57.6, 5.10.1 and 5.27.1.
- **`no_head_pruning` fallback covers all three re-exported names** (`speculative`). Only `find_pruneable_heads_and_indices` is missing in 5.x; if a later 5.x drops `apply_chunking_to_forward`, the error surfaces at forward time with a misleading message. Bounded by `transformers<6`.
- **`init_tokenizer` keeps the `additional_special_tokens` key** (`speculative`). transformers 5 aliases it to `extra_special_tokens` without warning; same token ids as 4.x.
- **`uv.lock` downgrades `filelock` and `python-discovery` by one patch release** (`style`). Side effect of a minimum-package-age resolver policy at lock time.

## Pre-existing, out of scope

- `[ram]` extra misses `scipy` (imported by RAM's `swin_transformer`).
- `timm<1.0` fails at import with the locked torch 2.16 (`torch.jit.script` missing).
- `tests/test_cli.py::test_query_with_clip_filter_intersects` fails once `[clip]` is installed (`matmul` size mismatch at `phototag/cli.py:484`); skipped by the fast CI job.
