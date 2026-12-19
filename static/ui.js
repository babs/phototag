(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // static/src/state.js
  var state;
  var init_state = __esm({
    "static/src/state.js"() {
      state = {
        runs: [],
        runId: null,
        clusters: [],
        selectedCluster: null,
        selectedFaceCluster: null,
        selectedPersonName: null,
        activeTags: /* @__PURE__ */ new Set(),
        activePersons: /* @__PURE__ */ new Set(),
        lightboxOpen: false,
        facesVisible: true,
        tagsVisible: false,
        // current set of images in the workspace, used by the lightbox for navigation.
        viewIds: [],
        viewIndex: 0,
        // populated by the lightbox; referenced by overlay/popover code.
        lightboxFaces: [],
        lightboxImage: null,
        // active workspace view: 'clusters' | 'faces'
        view: "clusters"
      };
    }
  });

  // static/src/api.js
  async function api(path, opts) {
    const merged = Object.assign({ cache: "no-store" }, opts || {});
    if (API_TOKEN) {
      const headers = new Headers(merged.headers || {});
      headers.set("X-API-Token", API_TOKEN);
      merged.headers = headers;
    }
    const r = await fetch(path, merged);
    if (!r.ok) throw new Error(`${r.status}: ${await r.text()}`);
    return r.json();
  }
  var ASSET_VERSION, API_TOKEN, tokenQuery, assetUrl, $, html, escape;
  var init_api = __esm({
    "static/src/api.js"() {
      ASSET_VERSION = String(Date.now());
      API_TOKEN = typeof window !== "undefined" && window.PHOTOTAG_API_TOKEN || "";
      tokenQuery = (sep) => API_TOKEN ? `${sep}token=${encodeURIComponent(API_TOKEN)}` : "";
      assetUrl = (kind, id) => `/${kind}/${id}?v=${ASSET_VERSION}${tokenQuery("&")}`;
      $ = (id) => document.getElementById(id);
      html = (s) => {
        const d = document.createElement("div");
        d.innerHTML = s.trim();
        return d.firstElementChild;
      };
      escape = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[c]);
    }
  });

  // static/src/lightbox.js
  var lightbox_exports = {};
  __export(lightbox_exports, {
    bindLightboxRefs: () => bindLightboxRefs,
    closeFaceNameForm: () => closeFaceNameForm,
    closeLightbox: () => closeLightbox,
    enterBboxRedrawMode: () => enterBboxRedrawMode,
    isFaceFormOpen: () => isFaceFormOpen,
    makeTile: () => makeTile,
    navLightbox: () => navLightbox,
    openLightbox: () => openLightbox,
    renderFaceOverlays: () => renderFaceOverlays,
    showCurrentLightbox: () => showCurrentLightbox,
    toggleFaceOverlays: () => toggleFaceOverlays,
    toggleTagsCloud: () => toggleTagsCloud,
    wireLightboxFormHandlers: () => wireLightboxFormHandlers
  });
  function makeTile(image_id, path, score) {
    const name = path.split("/").pop();
    const scoreLabel = score != null ? `<b>${score.toFixed(2)}</b> \xB7 ` : "";
    const tile = html(`<div class="tile" data-id="${image_id}">
    <img loading="lazy" src="${assetUrl("thumb", image_id)}" alt="">
    <div class="meta">${scoreLabel}${escape(name)}</div>
  </div>`);
    tile.onclick = () => openLightbox(image_id);
    return tile;
  }
  function openLightbox(image_id) {
    if (!state.viewIds.length) state.viewIds = [image_id];
    let idx = state.viewIds.indexOf(image_id);
    if (idx < 0) {
      state.viewIds = [image_id, ...state.viewIds];
      idx = 0;
    }
    state.viewIndex = idx;
    state.lightboxOpen = true;
    $("lightbox").classList.add("show");
    showCurrentLightbox();
    writeHashRef();
  }
  async function showCurrentLightbox() {
    if (!state.viewIds.length) return;
    const id = state.viewIds[state.viewIndex];
    const myToken = ++lightboxToken;
    const img = $("lightbox-img");
    img.src = assetUrl("preview", id);
    img.dataset.imageId = id;
    $("face-layer").innerHTML = "";
    $("lightbox-counter").textContent = `${state.viewIndex + 1} / ${state.viewIds.length}`;
    $("lightbox-info").innerHTML = "<div>loading\u2026</div>";
    preloadNeighbors(state.viewIndex);
    const [info, faces] = await Promise.all([
      api(`/api/images/${id}`),
      api(`/api/images/${id}/faces`).catch(() => [])
    ]);
    if (myToken !== lightboxToken) return;
    const tagsBlock = document.createElement("div");
    tagsBlock.className = "tags";
    tagsBlock.id = "info-tags";
    tagsBlock.style.marginTop = "6px";
    tagsBlock.style.display = state.tagsVisible ? "flex" : "none";
    for (const t of info.tags) {
      const chip = document.createElement("span");
      chip.className = "tag";
      chip.textContent = `${t.name} `;
      const cnt = document.createElement("span");
      cnt.className = "count";
      cnt.textContent = t.score.toFixed(2);
      chip.appendChild(cnt);
      chip.addEventListener("click", () => {
        toggleTagRef(t.name);
        closeLightbox();
      });
      tagsBlock.appendChild(chip);
    }
    const infoBar = document.createElement("div");
    const pathSpan = document.createElement("span");
    pathSpan.textContent = info.path + " \xB7 ";
    infoBar.appendChild(pathSpan);
    const rawLink = document.createElement("a");
    rawLink.href = assetUrl("raw", id);
    rawLink.target = "_blank";
    rawLink.style.color = "#9cf";
    rawLink.textContent = "open original";
    infoBar.appendChild(rawLink);
    const sep = () => infoBar.appendChild(document.createTextNode(" \xB7 "));
    if (info.tags && info.tags.length > 0) {
      sep();
      const a = document.createElement("a");
      a.href = "#";
      a.id = "info-toggle-tags";
      a.style.color = "#9cf";
      a.style.opacity = state.tagsVisible ? "1" : "0.5";
      a.textContent = `${info.tags.length} ${info.tags.length === 1 ? "(T)ag" : "(T)ags"}`;
      a.addEventListener("click", (e) => {
        e.preventDefault();
        toggleTagsCloud();
      });
      infoBar.appendChild(a);
    }
    if (faces && faces.length > 0) {
      sep();
      const a = document.createElement("a");
      a.href = "#";
      a.id = "info-toggle-faces";
      a.style.color = "#9cf";
      a.style.opacity = state.facesVisible ? "1" : "0.5";
      a.textContent = `${faces.length} ${faces.length === 1 ? "(F)ace" : "(F)aces"}`;
      a.addEventListener("click", (e) => {
        e.preventDefault();
        toggleFaceOverlays();
      });
      infoBar.appendChild(a);
      const namedCounts = /* @__PURE__ */ new Map();
      for (const f of faces) {
        if (f.named && !f.user_verified && f.label) {
          namedCounts.set(f.label, (namedCounts.get(f.label) || 0) + 1);
        }
      }
      const dups = [...namedCounts.entries()].filter(([, n]) => n > 1);
      if (dups.length) {
        sep();
        const warn = document.createElement("span");
        warn.style.color = "#f59e0b";
        warn.title = "Same person clustered onto multiple faces of the same photo \u2014 almost always a false positive (mirror/montage edge cases excepted).";
        warn.textContent = `\u26A0 ${dups.map(([n, c]) => `${n}\xD7${c}`).join(", ")}`;
        infoBar.appendChild(warn);
      }
      sep();
      const drop = document.createElement("a");
      drop.href = "#";
      drop.style.color = "#fca5a5";
      drop.textContent = `drop ${faces.length} face${faces.length === 1 ? "" : "s"}`;
      drop.addEventListener("click", (e) => {
        e.preventDefault();
        deleteAllFacesOnImage(id);
      });
      infoBar.appendChild(drop);
      const namedUnvalidated = faces.filter((f) => f.named && !f.user_verified).length;
      if (namedUnvalidated > 0) {
        sep();
        const valAll = document.createElement("a");
        valAll.href = "#";
        valAll.style.color = "#86efac";
        valAll.textContent = `validate ${namedUnvalidated} named`;
        valAll.title = "Trust all current name assignments on this photo and mark them verified";
        valAll.addEventListener("click", async (e) => {
          e.preventDefault();
          try {
            await api(`/api/images/${id}/faces/validate-named`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: "{}"
            });
          } catch (err) {
            alert("failed: " + err.message);
            return;
          }
          showCurrentLightbox();
        });
        valAll.addEventListener("mouseenter", () => {
          document.querySelectorAll("#face-layer .face-box").forEach((box, i) => {
            const f = state.lightboxFaces[i];
            if (f && f.named && !f.user_verified) box.classList.add("validate-preview");
          });
        });
        valAll.addEventListener("mouseleave", () => {
          document.querySelectorAll("#face-layer .face-box.validate-preview").forEach((box) => box.classList.remove("validate-preview"));
        });
        infoBar.appendChild(valAll);
      }
      const unident = faces.filter((f) => !f.named).length;
      if (unident > 0 && unident < faces.length) {
        sep();
        const dropU = document.createElement("a");
        dropU.href = "#";
        dropU.style.color = "#fca5a5";
        dropU.textContent = `drop ${unident} unidentified`;
        dropU.addEventListener("click", (e) => {
          e.preventDefault();
          deleteUnidentifiedFacesOnImage(id);
        });
        const previewOn = () => {
          document.querySelectorAll("#face-layer .face-box").forEach((box, i) => {
            const f = state.lightboxFaces[i];
            if (!f) return;
            if (!f.named) box.classList.add("drop-preview");
            else box.classList.add("drop-preview-hide");
          });
        };
        const previewOff = () => {
          document.querySelectorAll("#face-layer .face-box").forEach((box) => {
            box.classList.remove("drop-preview", "drop-preview-hide");
          });
        };
        dropU.addEventListener("mouseenter", previewOn);
        dropU.addEventListener("mouseleave", previewOff);
        infoBar.appendChild(dropU);
      }
    }
    sep();
    const redet = document.createElement("a");
    redet.href = "#";
    redet.style.color = "#9cf";
    redet.textContent = "re-detect faces";
    redet.addEventListener("click", (e) => {
      e.preventDefault();
      redetectFaces(id);
    });
    infoBar.appendChild(redet);
    sep();
    const catChip = document.createElement("a");
    catChip.href = "#";
    catChip.id = "info-image-category";
    catChip.style.color = "#fcd34d";
    const updateCatChip = (val) => {
      catChip.textContent = val ? `\u{1F4C1} ${val}` : "\u{1F4C1} category\u2026";
      catChip.title = val ? `manual category override (#27) \u2014 click to change or clear` : "no manual override; rules apply (click to set one)";
    };
    updateCatChip(info.manual_category);
    catChip.addEventListener("click", (e) => {
      e.preventDefault();
      openImageCategoryForm(id, info.manual_category, updateCatChip);
    });
    infoBar.appendChild(catChip);
    const exifBlock = formatExifNode(info.exif);
    const root = $("lightbox-info");
    root.innerHTML = "";
    root.appendChild(infoBar);
    if (exifBlock) root.appendChild(exifBlock);
    root.appendChild(tagsBlock);
    state.lightboxFaces = faces;
    state.lightboxImage = info;
    scheduleFaceOverlayRender(myToken);
  }
  function _renderIfReady() {
    const img = $("lightbox-img");
    if (img.naturalWidth > 0 && img.clientWidth > 0) renderFaceOverlays();
  }
  function scheduleFaceOverlayRender(token) {
    const img = $("lightbox-img");
    if (!_faceObserver) {
      _faceObserver = new ResizeObserver(_renderIfReady);
      _faceObserver.observe(img);
    }
    const tryRender = () => {
      if (token !== lightboxToken) return;
      _renderIfReady();
    };
    tryRender();
    if (img.decode) {
      img.decode().then(tryRender, tryRender);
    } else {
      img.addEventListener("load", tryRender, { once: true });
      img.addEventListener("error", tryRender, { once: true });
    }
    requestAnimationFrame(tryRender);
  }
  function formatExifNode(exif) {
    if (!exif) return null;
    const wrap = document.createElement("div");
    wrap.style.marginTop = "4px";
    wrap.style.opacity = "0.8";
    const parts = [];
    if (exif.datetime_original) parts.push(document.createTextNode(exif.datetime_original.replace("T", " ")));
    const camera = [exif.make, exif.model].filter(Boolean).join(" ");
    if (camera) parts.push(document.createTextNode(camera));
    if (exif.lens) parts.push(document.createTextNode(exif.lens));
    const expo = [];
    if (exif.f_number) expo.push(`f/${Number(exif.f_number).toFixed(1)}`);
    if (exif.exposure_time) {
      const t = Number(exif.exposure_time);
      expo.push(t >= 1 ? `${t.toFixed(1)}s` : `1/${Math.round(1 / t)}s`);
    }
    if (exif.iso) expo.push(`ISO ${exif.iso}`);
    if (exif.focal_length) expo.push(`${Number(exif.focal_length).toFixed(0)}mm`);
    if (expo.length) parts.push(document.createTextNode(expo.join(" \xB7 ")));
    if (exif.gps) {
      const { lat, lon } = exif.gps;
      const a = document.createElement("a");
      a.href = `https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat)}&mlon=${encodeURIComponent(lon)}&zoom=15`;
      a.target = "_blank";
      a.style.color = "#9cf";
      a.textContent = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
      parts.push(a);
    }
    if (!parts.length) return null;
    parts.forEach((p, i) => {
      if (i > 0) wrap.appendChild(document.createTextNode(" \xB7 "));
      wrap.appendChild(p);
    });
    return wrap;
  }
  function preloadNeighbors(idx) {
    const n = state.viewIds.length;
    if (n <= 1) return;
    for (const o of [1, -1, 2, -2]) {
      const i = ((idx + o) % n + n) % n;
      if (i === idx) continue;
      const im = new Image();
      im.src = assetUrl("preview", state.viewIds[i]);
    }
  }
  function navLightbox(delta) {
    if (!state.viewIds.length) return;
    if (bboxEditState) exitBboxRedrawMode(true);
    const n = state.viewIds.length;
    state.viewIndex = ((state.viewIndex + delta) % n + n) % n;
    showCurrentLightbox();
    writeHashRef();
  }
  function closeLightbox() {
    if (bboxEditState) exitBboxRedrawMode(true);
    state.lightboxOpen = false;
    $("lightbox").classList.remove("show");
    closeFaceNameForm();
    writeHashRef();
  }
  function renderFaceOverlays() {
    const img = $("lightbox-img");
    const layer = $("face-layer");
    if (bboxEditState) {
      _relayoutEditBox();
      return;
    }
    layer.innerHTML = "";
    if (!state.facesVisible || !state.lightboxFaces.length) return;
    if (!img.naturalWidth) return;
    const sx = img.clientWidth / img.naturalWidth;
    const sy = img.clientHeight / img.naturalHeight;
    layer.style.left = img.offsetLeft + "px";
    layer.style.top = img.offsetTop + "px";
    layer.style.width = img.clientWidth + "px";
    layer.style.height = img.clientHeight + "px";
    const nameCount = /* @__PURE__ */ new Map();
    for (const f of state.lightboxFaces) {
      if (f.named && f.label && !f.user_verified) {
        nameCount.set(f.label, (nameCount.get(f.label) || 0) + 1);
      }
    }
    for (const f of state.lightboxFaces) {
      if (!f.bbox || f.bbox.length !== 4) continue;
      const [x, y, w, h] = f.bbox;
      const box = document.createElement("div");
      const suspect = f.verified === 0 || f.det_score != null && f.det_score < 0.65;
      const userVerified = !!f.user_verified;
      const dupName = !userVerified && f.named && f.label && nameCount.get(f.label) > 1;
      box.className = "face-box" + (f.named ? "" : " unnamed") + (suspect ? " suspect" : "") + (dupName ? " dup" : "");
      box.style.setProperty("--c", f.color);
      box.style.left = x * sx + "px";
      box.style.top = y * sy + "px";
      box.style.width = w * sx + "px";
      box.style.height = h * sy + "px";
      box.title = dupName ? `${f.label} appears ${nameCount.get(f.label)}\xD7 on this photo \u2014 likely false positive` : userVerified ? `${f.label} (verified)` : f.named ? `${f.label} \u2014 not yet verified, click to confirm or correct` : "unnamed face";
      const lbl = document.createElement("div");
      lbl.className = "face-label";
      let prefix = "";
      if (dupName) prefix = "\u26A0 ";
      else if (f.named && !userVerified) prefix = "? ";
      let suffix = "";
      if (f.named && typeof f.attach_sim === "number") {
        suffix = ` \xB7 ${f.attach_sim.toFixed(2)}`;
      }
      lbl.textContent = prefix + (f.label || "name\u2026") + suffix;
      box.appendChild(lbl);
      box.onclick = (e) => {
        e.stopPropagation();
        onFaceClicked(f, e.clientX, e.clientY);
      };
      layer.appendChild(box);
    }
  }
  function _bboxClamp(b, naturalW, naturalH) {
    let [x, y, w, h] = b.map((n) => Math.round(n));
    x = Math.max(0, Math.min(x, naturalW - 1));
    y = Math.max(0, Math.min(y, naturalH - 1));
    w = Math.max(24, Math.min(w, naturalW - x));
    h = Math.max(24, Math.min(h, naturalH - y));
    return [x, y, w, h];
  }
  function enterBboxRedrawMode(face) {
    if (!face || !Array.isArray(face.bbox) || face.bbox.length !== 4) return;
    const img = $("lightbox-img");
    if (!img.naturalWidth) return;
    const layer = $("face-layer");
    layer.innerHTML = "";
    state.facesVisible = false;
    const infoBar = $("lightbox-info");
    const previousInfoDisplay = infoBar ? infoBar.style.display : null;
    if (infoBar) infoBar.style.display = "none";
    const toolbar = document.createElement("div");
    toolbar.id = "bbox-edit-toolbar";
    toolbar.className = "info";
    toolbar.style.background = "rgba(0,0,0,0.85)";
    toolbar.style.display = "flex";
    toolbar.style.gap = "10px";
    toolbar.style.alignItems = "center";
    toolbar.style.justifyContent = "center";
    toolbar.innerHTML = `
    <span>redraw bbox \u2014 drag corners to resize, drag inside to move</span>
    <button id="bbox-edit-save" type="button" style="background:#22c55e;color:#fff;border:0;border-radius:4px;padding:3px 10px;cursor:pointer;">save (Enter)</button>
    <button id="bbox-edit-cancel" type="button" style="background:#52525b;color:#fff;border:0;border-radius:4px;padding:3px 10px;cursor:pointer;">cancel (Esc)</button>
  `;
    if (infoBar && infoBar.parentNode) {
      infoBar.parentNode.insertBefore(toolbar, infoBar);
    } else {
      $("lightbox").appendChild(toolbar);
    }
    void img.getBoundingClientRect();
    const editBox = document.createElement("div");
    editBox.className = "face-box";
    editBox.style.borderColor = "#22c55e";
    editBox.style.background = "rgba(34,197,94,0.18)";
    editBox.style.borderWidth = "3px";
    editBox.style.cursor = "move";
    editBox.style.zIndex = "50";
    const handlePositions = [
      { key: "nw", x: 0, y: 0, cursor: "nwse-resize" },
      { key: "ne", x: 1, y: 0, cursor: "nesw-resize" },
      { key: "sw", x: 0, y: 1, cursor: "nesw-resize" },
      { key: "se", x: 1, y: 1, cursor: "nwse-resize" }
    ];
    for (const h of handlePositions) {
      const dot = document.createElement("div");
      dot.className = "bbox-handle";
      dot.dataset.handle = h.key;
      dot.style.position = "absolute";
      dot.style.width = "14px";
      dot.style.height = "14px";
      dot.style.background = "#22c55e";
      dot.style.border = "2px solid #fff";
      dot.style.borderRadius = "50%";
      dot.style.boxSizing = "border-box";
      dot.style.left = h.x * 100 + "%";
      dot.style.top = h.y * 100 + "%";
      dot.style.transform = "translate(-50%, -50%)";
      dot.style.cursor = h.cursor;
      dot.style.zIndex = "51";
      editBox.appendChild(dot);
    }
    layer.appendChild(editBox);
    bboxEditState = {
      faceId: face.id,
      bbox: face.bbox.slice(),
      naturalW: img.naturalWidth,
      naturalH: img.naturalHeight,
      sx: 1,
      sy: 1,
      editBox,
      toolbar,
      infoBar,
      previousInfoDisplay,
      drag: null
    };
    _relayoutEditBox();
    requestAnimationFrame(_relayoutEditBox);
    requestAnimationFrame(() => requestAnimationFrame(_relayoutEditBox));
    editBox.addEventListener("pointerdown", onEditPointerDown);
    for (const dot of editBox.querySelectorAll(".bbox-handle")) {
      dot.addEventListener("pointerdown", onEditPointerDown);
    }
    $("bbox-edit-save").onclick = () => commitBboxRedraw().catch((e) => alert("save failed: " + e.message));
    $("bbox-edit-cancel").onclick = () => exitBboxRedrawMode(true);
    document.addEventListener("keydown", onBboxEditKey, true);
  }
  function drawEditBox() {
    if (!bboxEditState) return;
    const { bbox, sx, sy, editBox } = bboxEditState;
    const [x, y, w, h] = bbox;
    editBox.style.left = x * sx + "px";
    editBox.style.top = y * sy + "px";
    editBox.style.width = w * sx + "px";
    editBox.style.height = h * sy + "px";
  }
  function _relayoutEditBox() {
    if (!bboxEditState) return;
    const img = $("lightbox-img");
    const layer = $("face-layer");
    if (!img || !img.naturalWidth) return;
    const sx = img.clientWidth / img.naturalWidth;
    const sy = img.clientHeight / img.naturalHeight;
    layer.style.left = img.offsetLeft + "px";
    layer.style.top = img.offsetTop + "px";
    layer.style.width = img.clientWidth + "px";
    layer.style.height = img.clientHeight + "px";
    bboxEditState.sx = sx;
    bboxEditState.sy = sy;
    drawEditBox();
  }
  function onEditPointerDown(e) {
    if (!bboxEditState) return;
    e.preventDefault();
    e.stopPropagation();
    const handle = e.target.dataset && e.target.dataset.handle;
    bboxEditState.drag = {
      mode: handle ? `resize-${handle}` : "move",
      startX: e.clientX,
      startY: e.clientY,
      startBbox: bboxEditState.bbox.slice()
    };
    if (e.target.setPointerCapture) {
      try {
        e.target.setPointerCapture(e.pointerId);
      } catch (_) {
      }
    }
    document.addEventListener("pointermove", onEditPointerMove);
    document.addEventListener("pointerup", onEditPointerUp, { once: true });
  }
  function onEditPointerMove(e) {
    if (!bboxEditState || !bboxEditState.drag) return;
    const { drag, sx, sy, naturalW, naturalH } = bboxEditState;
    const dxPx = e.clientX - drag.startX;
    const dyPx = e.clientY - drag.startY;
    const dx = dxPx / sx;
    const dy = dyPx / sy;
    let [x, y, w, h] = drag.startBbox;
    if (drag.mode === "move") {
      x += dx;
      y += dy;
    } else if (drag.mode === "resize-nw") {
      x += dx;
      y += dy;
      w -= dx;
      h -= dy;
    } else if (drag.mode === "resize-ne") {
      y += dy;
      w += dx;
      h -= dy;
    } else if (drag.mode === "resize-sw") {
      x += dx;
      w -= dx;
      h += dy;
    } else if (drag.mode === "resize-se") {
      w += dx;
      h += dy;
    }
    bboxEditState.bbox = _bboxClamp([x, y, w, h], naturalW, naturalH);
    drawEditBox();
  }
  function onEditPointerUp() {
    if (!bboxEditState) return;
    bboxEditState.drag = null;
    document.removeEventListener("pointermove", onEditPointerMove);
  }
  function onBboxEditKey(e) {
    if (!bboxEditState) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      exitBboxRedrawMode(true);
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      commitBboxRedraw().catch((err) => alert("save failed: " + err.message));
    }
  }
  async function commitBboxRedraw() {
    if (!bboxEditState) return;
    const { faceId, bbox, toolbar } = bboxEditState;
    let savedToolbarHTML = null;
    let saveBtn = null;
    let cancelBtn = null;
    if (toolbar) {
      savedToolbarHTML = toolbar.innerHTML;
      saveBtn = toolbar.querySelector("#bbox-edit-save");
      cancelBtn = toolbar.querySelector("#bbox-edit-cancel");
      if (saveBtn) saveBtn.disabled = true;
      if (cancelBtn) cancelBtn.disabled = true;
      toolbar.innerHTML = `
      <span style="display:inline-block;width:14px;height:14px;border:2px solid #fff;border-top-color:transparent;border-radius:50%;animation:bbox-spin 0.8s linear infinite;"></span>
      <span>submitted \u2014 refining face position (this can take a few seconds)\u2026</span>
    `;
      if (!document.getElementById("bbox-spin-keyframes")) {
        const style = document.createElement("style");
        style.id = "bbox-spin-keyframes";
        style.textContent = "@keyframes bbox-spin { to { transform: rotate(360deg); } }";
        document.head.appendChild(style);
      }
    }
    if (bboxEditState.editBox) {
      bboxEditState.editBox.style.pointerEvents = "none";
      bboxEditState.editBox.style.opacity = "0.7";
    }
    let result;
    try {
      result = await api(`/api/faces/${faceId}/redraw-bbox`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bbox })
      });
    } catch (e) {
      console.warn("redraw-bbox failed", { faceId, bbox, error: String(e) });
      if (toolbar && savedToolbarHTML !== null) {
        toolbar.innerHTML = savedToolbarHTML;
        if (bboxEditState && bboxEditState.editBox) {
          bboxEditState.editBox.style.pointerEvents = "";
          bboxEditState.editBox.style.opacity = "";
        }
        const sBtn = toolbar.querySelector("#bbox-edit-save");
        const cBtn = toolbar.querySelector("#bbox-edit-cancel");
        if (sBtn) sBtn.onclick = () => commitBboxRedraw().catch((err) => alert("save failed: " + err.message));
        if (cBtn) cBtn.onclick = () => exitBboxRedrawMode(true);
      }
      throw e;
    }
    const idx = (state.lightboxFaces || []).findIndex((f) => f.id === faceId);
    if (idx >= 0) {
      state.lightboxFaces[idx] = {
        ...state.lightboxFaces[idx],
        bbox: result.bbox,
        det_score: result.det_score,
        // Server forced verified=1 on redraw — pull it through so the
        // overlay drops the dashed "suspect" border immediately.
        verified: result.verified ?? state.lightboxFaces[idx].verified
      };
    }
    exitBboxRedrawMode(false);
    state.facesVisible = true;
    renderFaceOverlays();
  }
  function exitBboxRedrawMode(restoreOverlays) {
    if (!bboxEditState) return;
    if (bboxEditState.toolbar && bboxEditState.toolbar.parentNode) {
      bboxEditState.toolbar.parentNode.removeChild(bboxEditState.toolbar);
    }
    if (bboxEditState.infoBar) {
      bboxEditState.infoBar.style.display = bboxEditState.previousInfoDisplay || "";
    }
    document.removeEventListener("keydown", onBboxEditKey, true);
    document.removeEventListener("pointermove", onEditPointerMove);
    document.removeEventListener("pointerup", onEditPointerUp);
    bboxEditState = null;
    if (restoreOverlays) {
      state.facesVisible = true;
      renderFaceOverlays();
    }
  }
  function toggleFaceOverlays() {
    state.facesVisible = !state.facesVisible;
    const btn = document.getElementById("info-toggle-faces");
    if (btn) btn.style.opacity = state.facesVisible ? "1" : "0.5";
    renderFaceOverlays();
  }
  function toggleTagsCloud() {
    state.tagsVisible = !state.tagsVisible;
    const tagsDiv = document.getElementById("info-tags");
    if (tagsDiv) tagsDiv.style.display = state.tagsVisible ? "flex" : "none";
    const btn = document.getElementById("info-toggle-tags");
    if (btn) btn.style.opacity = state.tagsVisible ? "1" : "0.5";
  }
  async function onFaceClicked(face, clickX, clickY) {
    openFaceNameForm(face, clickX, clickY);
  }
  function openFaceNameForm(face, x, y) {
    pendingFace = face;
    const form = $("face-name-form");
    form.style.left = Math.min(window.innerWidth - 540, x) + "px";
    form.style.top = Math.min(window.innerHeight - 60, y) + "px";
    form.style.display = "flex";
    $("face-name-input").value = face.label || "";
    $("face-name-input").placeholder = face.named ? "rename this cluster\u2026" : "name this person\u2026";
    $("face-view-person").style.display = face.named && face.cluster_id != null ? "inline-block" : "none";
    if (face.named)
      $("face-view-person").innerHTML = `go to \u{1F464} ${escape(face.label)} <span class="key">G</span>`;
    $("face-wrong").style.display = face.cluster_id != null ? "inline-block" : "none";
    const verifyBtn = $("face-verify");
    if (face.named) {
      verifyBtn.style.display = "inline-block";
      const label = face.user_verified ? "\u2713 validated" : "validate";
      verifyBtn.innerHTML = `${label} <span class="key">V</span>`;
      verifyBtn.disabled = !!face.user_verified;
    } else {
      verifyBtn.style.display = "none";
    }
    const dropBtn = $("face-drop-dups");
    if (face.named && face.label) {
      const sameName = (state.lightboxFaces || []).filter((f) => f.named && f.label === face.label);
      if (sameName.length > 1) {
        dropBtn.style.display = "inline-block";
        dropBtn.innerHTML = `drop ${sameName.length - 1} dup of ${escape(face.label)} <span class="key">X</span>`;
      } else {
        dropBtn.style.display = "none";
      }
    } else {
      dropBtn.style.display = "none";
    }
    $("face-name-input").focus();
    $("face-name-input").select();
    const suggBox = $("face-suggestions");
    suggBox.innerHTML = "";
    suggBox.style.display = "none";
    if (!face.named) {
      const reqFaceId = face.id;
      api(`/api/faces/${face.id}/suggest?k=3`).then((items) => {
        if (!pendingFace || pendingFace.id !== reqFaceId) return;
        if (!Array.isArray(items) || items.length === 0) return;
        const SUGGEST_MIN_SIM = 0.5;
        const usable = items.filter((it) => Number(it.sim) >= SUGGEST_MIN_SIM);
        if (!usable.length) return;
        const SUGGEST_MIN_MARGIN = 0.05;
        const top = usable[0];
        const ambiguous = usable.length >= 2 && Number(top.sim) - Number(usable[1].sim) < SUGGEST_MIN_MARGIN;
        const chips = ambiguous ? usable : usable;
        for (const it of chips) {
          const chip = document.createElement("span");
          chip.className = "chip" + (ambiguous && it !== top ? " alt" : "");
          chip.title = ambiguous ? `attach to ${it.name} (${it.n_samples} samples) \u2014 ambiguous: top-2 within ${SUGGEST_MIN_MARGIN}` : `attach to ${it.name} (${it.n_samples} samples)`;
          const nm = document.createElement("span");
          nm.textContent = it.name;
          const sim = document.createElement("span");
          sim.className = "sim";
          sim.textContent = "\xB7 " + Number(it.sim).toFixed(2);
          chip.appendChild(nm);
          chip.appendChild(sim);
          chip.addEventListener("click", () => attachFaceToSuggestion(it.name));
          suggBox.appendChild(chip);
        }
        suggBox.style.display = "flex";
      }).catch(() => {
      });
    }
  }
  async function attachFaceToSuggestion(name) {
    if (!pendingFace) return;
    try {
      await api(`/api/faces/${pendingFace.id}/name`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name })
      });
    } catch (e) {
      alert("attach failed: " + e.message);
      return;
    }
    closeFaceNameForm();
    showCurrentLightbox();
  }
  function closeFaceNameForm() {
    $("face-name-form").style.display = "none";
    const sugg = document.getElementById("face-suggestions");
    if (sugg) {
      sugg.innerHTML = "";
      sugg.style.display = "none";
    }
    pendingFace = null;
  }
  function openImageCategoryForm(imageId, currentValue, onChanged) {
    const existing = document.getElementById("image-category-form");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    const form = document.createElement("div");
    form.id = "image-category-form";
    Object.assign(form.style, {
      position: "fixed",
      zIndex: "200",
      background: "#222",
      color: "#fff",
      padding: "8px",
      borderRadius: "4px",
      boxShadow: "0 6px 20px rgba(0,0,0,0.5)",
      minWidth: "320px",
      display: "flex",
      flexDirection: "column",
      gap: "6px"
    });
    form.style.left = "50%";
    form.style.top = "50%";
    form.style.transform = "translate(-50%, -50%)";
    const datalistId = `image-cat-list-${Math.random().toString(36).slice(2, 8)}`;
    form.innerHTML = `
    <div>\u{1F4C1} manual category for this photo (overrides rules)</div>
    <div style="display:flex; gap:6px;">
      <input id="image-cat-input" list="${datalistId}" type="text" placeholder="category name\u2026"
             style="flex:1; padding:4px 6px; background:#111; color:#fff; border:1px solid #555; border-radius:3px; font-size:13px;"
             value="${escape(currentValue || "")}">
      <datalist id="${datalistId}"></datalist>
      <button id="image-cat-save" type="button"
              style="padding:4px 10px; background:#22c55e; color:#fff; border:0; border-radius:3px; cursor:pointer; font-size:12px;">save</button>
    </div>
    <div style="display:flex; gap:6px; justify-content:space-between;">
      <button id="image-cat-clear" type="button" title="drop the override (rules will apply)"
              style="padding:4px 10px; background:#52525b; color:#fff; border:0; border-radius:3px; cursor:pointer; font-size:12px;">clear override</button>
      <button id="image-cat-cancel" type="button"
              style="padding:4px 10px; background:#52525b; color:#fff; border:0; border-radius:3px; cursor:pointer; font-size:12px;">close (Esc)</button>
    </div>
  `;
    document.body.appendChild(form);
    const inp = $("image-cat-input");
    let listLoaded = false;
    inp.addEventListener("focus", async () => {
      if (listLoaded) return;
      listLoaded = true;
      try {
        const cats = await api("/api/categories");
        const dl = document.getElementById(datalistId);
        if (dl) for (const c of cats) {
          const opt = document.createElement("option");
          opt.value = c.name;
          dl.appendChild(opt);
        }
      } catch (_) {
      }
    });
    inp.focus();
    inp.select();
    const close = () => {
      if (form.parentNode) form.parentNode.removeChild(form);
    };
    const submit = async (categoryOrNull) => {
      try {
        const result = await api(`/api/images/${imageId}/category`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ category: categoryOrNull })
        });
        onChanged(result.category);
        close();
      } catch (e) {
        alert("failed: " + e.message);
      }
    };
    $("image-cat-save").onclick = () => {
      const v = inp.value.trim();
      submit(v || null);
    };
    $("image-cat-clear").onclick = () => submit(null);
    $("image-cat-cancel").onclick = close;
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit(inp.value.trim() || null);
      } else if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    });
  }
  function faceScreenAnchor(face) {
    const img = $("lightbox-img");
    if (!img || !img.naturalWidth || !face.bbox || face.bbox.length !== 4) {
      return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    }
    const [x, y, w, h] = face.bbox;
    const sx = img.clientWidth / img.naturalWidth;
    const sy = img.clientHeight / img.naturalHeight;
    const r = img.getBoundingClientRect();
    return { x: r.left + (x + w / 2) * sx, y: r.top + (y + h / 2) * sy };
  }
  async function saveFaceName() {
    if (!pendingFace) return;
    const name = $("face-name-input").value.trim();
    if (!name) {
      closeFaceNameForm();
      return;
    }
    const inRealCluster = pendingFace.cluster_id != null && pendingFace.cluster_no !== -1;
    const url = inRealCluster ? `/api/people/${pendingFace.cluster_id}/name` : `/api/faces/${pendingFace.id}/name`;
    const faceId = pendingFace.id;
    try {
      await api(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name })
      });
      if (inRealCluster) {
        try {
          await api(`/api/faces/${faceId}/verify`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}"
          });
        } catch (e) {
        }
      }
    } catch (e) {
      alert("save failed: " + e.message);
    }
    closeFaceNameForm();
    showCurrentLightbox();
  }
  function wireLightboxFormHandlers(viewPersonRef) {
    $("face-name-save").onclick = saveFaceName;
    $("face-name-cancel").onclick = closeFaceNameForm;
    $("face-view-person").onclick = () => {
      if (pendingFace?.cluster_id != null) {
        viewPersonRef(pendingFace.cluster_id, pendingFace.named ? pendingFace.label : null);
      }
      closeFaceNameForm();
    };
    $("face-wrong").onclick = async () => {
      if (!pendingFace) return;
      try {
        await api(`/api/faces/${pendingFace.id}/unassign`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}"
        });
      } catch (e) {
        alert("failed: " + e.message);
        return;
      }
      closeFaceNameForm();
      showCurrentLightbox();
    };
    $("face-delete").onclick = async () => {
      if (!pendingFace) return;
      if (!confirm("Delete this face permanently? (use for false positives or non-faces)")) return;
      try {
        await api(`/api/faces/${pendingFace.id}`, { method: "DELETE" });
      } catch (e) {
        alert("failed: " + e.message);
        return;
      }
      closeFaceNameForm();
      showCurrentLightbox();
    };
    $("face-redraw").onclick = () => {
      if (!pendingFace) return;
      const target = pendingFace;
      closeFaceNameForm();
      enterBboxRedrawMode(target);
    };
    $("face-verify").onclick = async () => {
      if (!pendingFace) return;
      const verifiedId = pendingFace.id;
      try {
        await api(`/api/faces/${pendingFace.id}/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}"
        });
      } catch (e) {
        alert("verify failed: " + e.message);
        return;
      }
      const nextFace = (state.lightboxFaces || []).find(
        (f) => f.id !== verifiedId && f.named && !f.user_verified
      );
      closeFaceNameForm();
      await showCurrentLightbox();
      if (nextFace) {
        const fresh = (state.lightboxFaces || []).find((f) => f.id === nextFace.id) || nextFace;
        const { x, y } = faceScreenAnchor(fresh);
        openFaceNameForm(fresh, x, y);
      }
    };
    $("face-drop-dups").onclick = async () => {
      if (!pendingFace || !pendingFace.label) return;
      const id = state.viewIds[state.viewIndex];
      const sameName = (state.lightboxFaces || []).filter((f) => f.named && f.label === pendingFace.label);
      if (sameName.length <= 1) {
        closeFaceNameForm();
        return;
      }
      if (!confirm(`Drop ${sameName.length - 1} other face${sameName.length - 1 === 1 ? "" : "s"} labelled "${pendingFace.label}" on this photo? Keeps the one you have selected.`)) return;
      try {
        await api(`/api/images/${id}/faces/dups-of/${encodeURIComponent(pendingFace.label)}?keep_face_id=${pendingFace.id}`, { method: "DELETE" });
      } catch (e) {
        alert("drop dups failed: " + e.message);
        return;
      }
      closeFaceNameForm();
      showCurrentLightbox();
    };
    $("face-name-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") saveFaceName();
      else if (e.key === "Escape") closeFaceNameForm();
    });
  }
  async function deleteAllFacesOnImage(imageId) {
    if (!confirm("Drop every detected face from this photo? Useful for crowd shots where individual recognition is unhelpful.")) return;
    try {
      await api(`/api/images/${imageId}/faces`, { method: "DELETE" });
    } catch (e) {
      alert("failed: " + e.message);
      return;
    }
    showCurrentLightbox();
  }
  async function deleteUnidentifiedFacesOnImage(imageId) {
    if (!confirm('Drop unidentified faces (still showing as "person N" or no name) from this photo? Named faces stay.')) return;
    try {
      await api(`/api/images/${imageId}/faces/unidentified`, { method: "DELETE" });
    } catch (e) {
      alert("failed: " + e.message);
      return;
    }
    showCurrentLightbox();
  }
  async function redetectFaces(imageId) {
    $("lightbox-info").innerHTML = "<div>re-detecting faces\u2026</div>";
    try {
      await api(`/api/images/${imageId}/redetect-faces`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
    } catch (e) {
      alert("failed: " + e.message);
      return;
    }
    showCurrentLightbox();
  }
  function bindLightboxRefs(refs) {
    if (refs.writeHash) writeHashRef = refs.writeHash;
    if (refs.toggleTag) toggleTagRef = refs.toggleTag;
  }
  function isFaceFormOpen() {
    return $("face-name-form")?.style.display !== "none";
  }
  var lightboxToken, _faceObserver, bboxEditState, pendingFace, writeHashRef, toggleTagRef;
  var init_lightbox = __esm({
    "static/src/lightbox.js"() {
      init_state();
      init_api();
      lightboxToken = 0;
      _faceObserver = null;
      window.addEventListener("resize", () => {
        renderFaceOverlays();
        _relayoutEditBox();
      });
      bboxEditState = null;
      pendingFace = null;
      writeHashRef = () => {
      };
      toggleTagRef = () => {
      };
    }
  });

  // static/src/workspace.js
  var workspace_exports = {};
  __export(workspace_exports, {
    bindWorkspaceRefs: () => bindWorkspaceRefs,
    runSearch: () => runSearch,
    showCategoryDetail: () => showCategoryDetail,
    showCluster: () => showCluster,
    showFacesGrid: () => showFacesGrid,
    showPersonByName: () => showPersonByName,
    showPersonInWorkspace: () => showPersonInWorkspace,
    showTriageInWorkspace: () => showTriageInWorkspace,
    showUnidentifiedInWorkspace: () => showUnidentifiedInWorkspace,
    viewPerson: () => viewPerson
  });
  async function showCluster(id) {
    const ws = $("workspace");
    ws.innerHTML = '<div class="empty">loading\u2026</div>';
    const c = await api(`/api/clusters/${id}?limit=120`);
    ws.innerHTML = "";
    ws.appendChild(html(`<h2>${c.label_user ? escape(c.label_user) : `cluster #${c.cluster_no}`} <button id="cluster-edit-toggle" class="pen-btn" title="edit label">\u270F\uFE0F</button></h2>`));
    if (c.label_auto) ws.appendChild(html(`<div class="auto">auto: ${escape(c.label_auto)} \xB7 size ${c.size}</div>`));
    const renameDiv = html(`<div class="rename" id="cluster-rename" style="display:none;">
    <input id="rename-input" type="text" placeholder="user label (blank to clear)" value="${escape(c.label_user || "")}">
    <button id="rename-btn">save</button>
  </div>`);
    ws.appendChild(renameDiv);
    $("cluster-edit-toggle").onclick = () => {
      const r = $("cluster-rename");
      r.style.display = r.style.display === "none" ? "flex" : "none";
      if (r.style.display === "flex") $("rename-input").focus();
    };
    $("rename-btn").onclick = async () => {
      const v = $("rename-input").value.trim();
      await api(`/api/clusters/${id}/rename`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label_user: v || null })
      });
      await loadClusters();
      await showCluster(id);
    };
    if (c.top_tags?.length) {
      const tagDiv = html('<div class="tags"></div>');
      c.top_tags.forEach((t) => {
        const el = html(`<span class="tag ${state.activeTags.has(t.name) ? "active" : ""}" data-tag="${escape(t.name)}">${escape(t.name)} <span class="count">${t.count}</span></span>`);
        el.onclick = () => toggleTag(t.name);
        tagDiv.appendChild(el);
      });
      ws.appendChild(tagDiv);
    }
    const grid = html('<div class="grid"></div>');
    if (!c.members.length) grid.appendChild(html('<div class="empty">empty cluster</div>'));
    c.members.forEach((m) => grid.appendChild(makeTile(m.image_id, m.path)));
    ws.appendChild(grid);
    state.viewIds = c.members.map((m) => m.image_id);
  }
  async function runSearch() {
    const ws = $("workspace");
    ws.innerHTML = '<div class="empty">searching\u2026</div>';
    const tags = Array.from(state.activeTags);
    const persons = Array.from(state.activePersons);
    const minScore = parseFloat($("min-score").value || "0");
    const params = new URLSearchParams();
    tags.forEach((t) => params.append("tag", t));
    persons.forEach((p) => params.append("person", p));
    params.set("min_score", String(minScore));
    params.set("limit", "200");
    if (state.runId != null) params.set("run_id", String(state.runId));
    const results = await api(`/api/search?${params.toString()}`);
    ws.innerHTML = "";
    const titleParts = [
      ...persons.map((p) => `\u{1F464} ${escape(p)}`),
      ...tags.map(escape)
    ];
    ws.appendChild(html(`<h2>${titleParts.join(" + ")}</h2>`));
    ws.appendChild(html(`<div class="auto">${results.length} matches${tags.length ? ` (score \u2265 ${minScore.toFixed(2)})` : ""}</div>`));
    if (!results.length) {
      ws.appendChild(html('<div class="empty">no matches</div>'));
      return;
    }
    const groups = /* @__PURE__ */ new Map();
    results.forEach((r) => {
      const key = r.cluster_id ?? "none";
      if (!groups.has(key)) groups.set(key, { cluster: r, items: [] });
      groups.get(key).items.push(r);
    });
    const flatIds = [];
    for (const { cluster, items } of groups.values()) {
      const lbl = cluster.label_user || cluster.label_auto || `cluster #${cluster.cluster_no ?? "?"}`;
      ws.appendChild(html(`<details open><summary><b>${escape(lbl)}</b> \xB7 ${items.length}</summary></details>`));
      const det = ws.lastElementChild;
      const grid = html('<div class="grid" style="margin-top:8px;"></div>');
      items.forEach((r) => {
        grid.appendChild(makeTile(r.id, r.path, r.score));
        flatIds.push(r.id);
      });
      det.appendChild(grid);
    }
    state.viewIds = flatIds;
  }
  async function viewPerson(clusterId, name) {
    state.view = "faces";
    document.querySelectorAll(".view-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === "faces");
    });
    if ($("cluster-pane-title").textContent !== "people") await showFacesPanel();
    if (name) {
      await showPersonByName(name);
    } else if (clusterId != null) {
      await showPersonInWorkspace(clusterId);
    } else {
      return;
    }
    if (!state.viewIds.length) return;
    state.viewIndex = 0;
    await showCurrentLightbox();
    writeHashRef2();
  }
  async function showUnidentifiedInWorkspace() {
    const ws = $("workspace");
    ws.innerHTML = '<div class="empty">loading\u2026</div>';
    let summary = { unidentified: 0 };
    try {
      summary = await api("/api/faces/unidentified/summary");
    } catch (e) {
    }
    const items = await api("/api/faces/unidentified/images?limit=2000");
    ws.innerHTML = "";
    ws.appendChild(html(`<h2>Noise / orphan faces \u2014 qualify</h2>`));
    ws.appendChild(html(`<div class="auto">${summary.unidentified} faces in the noise cluster or with no cluster at all. Open a photo, click a face and name it (or mark it as not-a-face).</div>`));
    const actions = html('<div style="margin:8px 0 14px; display:flex; gap:8px; flex-wrap:wrap;"></div>');
    const reclusterBtn = document.createElement("button");
    reclusterBtn.textContent = "preview re-cluster (dry-run)";
    reclusterBtn.style.background = "#2c5fa3";
    reclusterBtn.style.color = "#fff";
    reclusterBtn.style.padding = "6px 14px";
    reclusterBtn.style.border = "0";
    reclusterBtn.style.borderRadius = "4px";
    reclusterBtn.style.cursor = "pointer";
    reclusterBtn.addEventListener("click", () => previewOrphanRecluster(true));
    actions.appendChild(reclusterBtn);
    const dropAll = document.createElement("button");
    dropAll.textContent = `drop all ${summary.unidentified} unidentified`;
    dropAll.style.background = "#dc2626";
    dropAll.style.color = "#fff";
    dropAll.style.padding = "6px 14px";
    dropAll.style.border = "0";
    dropAll.style.borderRadius = "4px";
    dropAll.style.cursor = "pointer";
    dropAll.disabled = !summary.unidentified;
    dropAll.addEventListener("click", async () => {
      if (!confirm(`Drop ALL ${summary.unidentified} unidentified faces across the entire library? Named faces stay.`)) return;
      try {
        await api("/api/faces/unidentified?yes=true", { method: "DELETE" });
      } catch (e) {
        alert("failed: " + e.message);
        return;
      }
      showFacesPanel();
    });
    actions.appendChild(dropAll);
    ws.appendChild(actions);
    ws.appendChild(html('<div id="orphan-recluster-out"></div>'));
    if (!items.length) {
      ws.appendChild(html('<div class="empty">no faces detected yet</div>'));
      state.viewIds = [];
      return;
    }
    const grid = html('<div class="grid"></div>');
    items.forEach((it) => {
      const tile = makeTile(it.id, it.path, null);
      const meta = tile.querySelector(".meta");
      meta.innerHTML = `<b>${it.face_count}</b> \xB7 ${meta.textContent}`;
      grid.appendChild(tile);
    });
    ws.appendChild(grid);
    state.viewIds = items.map((it) => it.id);
  }
  async function showTriageInWorkspace() {
    const ws = $("workspace");
    ws.innerHTML = '<div class="empty">loading\u2026</div>';
    const items = await api("/api/faces/triage?limit=2000");
    ws.innerHTML = "";
    ws.appendChild(html(`<h2>Triage queue</h2>`));
    ws.appendChild(html(`<div class="auto">${items.length} photos \xB7 validate or fix the \u26A0 duplicates \xB7 open one then walk with \u2190/\u2192</div>`));
    if (!items.length) {
      ws.appendChild(html('<div class="empty">nothing to triage \u2014 every named face is verified and no duplicate names are left.</div>'));
      state.viewIds = [];
      return;
    }
    const grid = html('<div class="grid"></div>');
    items.forEach((it) => {
      const tile = makeTile(it.id, it.path, null);
      const meta = tile.querySelector(".meta");
      const badges = [];
      if (it.n_unverified > 0) {
        badges.push(`<span style="color:#f59e0b;" title="${it.n_unverified} unverified named face${it.n_unverified === 1 ? "" : "s"}">\u26A0 ${it.n_unverified}</span>`);
      }
      if (it.n_dups > 0) {
        badges.push(`<span style="color:#dc2626;" title="${it.n_dups} duplicate-name group${it.n_dups === 1 ? "" : "s"}">\u26A0\u26A0 ${it.n_dups}</span>`);
      }
      const hover = `score ${it.score} \xB7 ${it.n_unverified} unverified \xB7 ${it.n_dups} dups`;
      meta.innerHTML = `${badges.join(" ")} \xB7 ${meta.textContent}`;
      meta.title = hover;
      grid.appendChild(tile);
    });
    ws.appendChild(grid);
    state.viewIds = items.map((it) => it.id);
  }
  async function showFacesGrid() {
    const ws = $("workspace");
    ws.innerHTML = '<div class="empty">loading\u2026</div>';
    const items = await api("/api/faces/images?limit=500");
    ws.innerHTML = "";
    ws.appendChild(html(`<h2>Photos with detected faces</h2>`));
    ws.appendChild(html(`<div class="auto">${items.length} photos \xB7 sorted by face count</div>`));
    if (!items.length) {
      ws.appendChild(html('<div class="empty">no faces detected yet</div>'));
      state.viewIds = [];
      return;
    }
    const grid = html('<div class="grid"></div>');
    items.forEach((it) => {
      const tile = makeTile(it.id, it.path, null);
      const meta = tile.querySelector(".meta");
      meta.innerHTML = `<b>${it.face_count}</b> \xB7 ${meta.textContent}`;
      grid.appendChild(tile);
    });
    ws.appendChild(grid);
    state.viewIds = items.map((it) => it.id);
  }
  async function previewOrphanRecluster(dryRun) {
    const out = document.getElementById("orphan-recluster-out");
    if (!out) return;
    out.innerHTML = '<div class="empty">running\u2026</div>';
    let result;
    try {
      result = await api(`/api/faces/recluster-orphan?dry_run=${dryRun}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
    } catch (e) {
      out.innerHTML = "";
      out.appendChild(html(`<div class="empty">failed: ${escape(e.message)}</div>`));
      return;
    }
    out.innerHTML = "";
    if (result.error) {
      out.appendChild(html(`<div class="empty">${escape(result.error)}</div>`));
      return;
    }
    const verb = dryRun ? "would create" : "created";
    const header = html(`<h3 style="margin:18px 0 4px; font-size:14px;">
    re-cluster of ${result.n_orphan} orphan faces \u2014 ${verb} ${result.n_clusters} cluster(s)
    <span style="color:var(--muted);font-weight:400;">
      \xB7 ${result.n_noise} still noise \xB7 ${result.named_via_identity} matched a known identity
    </span>
  </h3>`);
    out.appendChild(header);
    if (!result.clusters.length) {
      out.appendChild(html('<div class="empty">no clusters formed at these settings</div>'));
    } else {
      const table = html('<table style="border-collapse:collapse; font-size:12px; width:100%; max-width:720px;"></table>');
      table.appendChild(html(`<thead><tr>
      <th style="text-align:left;padding:4px 8px;border-bottom:1px solid var(--border);"></th>
      <th style="text-align:left;padding:4px 8px;border-bottom:1px solid var(--border);">cluster</th>
      <th style="text-align:left;padding:4px 8px;border-bottom:1px solid var(--border);">size</th>
      <th style="text-align:left;padding:4px 8px;border-bottom:1px solid var(--border);">matched identity</th>
    </tr></thead>`));
      const tbody = html("<tbody></tbody>");
      for (const c of result.clusters) {
        const samples = Array.isArray(c.sample_face_ids) ? c.sample_face_ids : [];
        const expandable = samples.length > 0;
        const tr = html(`<tr class="recluster-row" data-cluster="${c.cluster_no}">
        <td style="padding:4px 8px;border-bottom:1px solid #f0f0f0; width:24px;">
          ${expandable ? '<button class="recluster-toggle" type="button" style="background:none;border:0;cursor:pointer;font-family:inherit;font-size:12px;padding:0;color:var(--muted);">\u25B8</button>' : ""}
        </td>
        <td style="padding:4px 8px;border-bottom:1px solid #f0f0f0;">#${c.cluster_no}</td>
        <td style="padding:4px 8px;border-bottom:1px solid #f0f0f0;">${c.size}</td>
        <td style="padding:4px 8px;border-bottom:1px solid #f0f0f0;">${c.label_user ? `<b>${escape(c.label_user)}</b>` : '<span style="color:var(--muted);">(new)</span>'}</td>
      </tr>`);
        tbody.appendChild(tr);
        if (expandable) {
          const expander = html(`<tr class="recluster-expander" style="display:none;">
          <td></td>
          <td colspan="3" style="padding:6px 8px;border-bottom:1px solid #f0f0f0;">
            <div class="recluster-thumbs" style="display:flex;gap:6px;flex-wrap:wrap;"></div>
          </td>
        </tr>`);
          tbody.appendChild(expander);
          const btn = tr.querySelector(".recluster-toggle");
          btn.addEventListener("click", () => {
            const open = expander.style.display !== "none";
            expander.style.display = open ? "none" : "";
            btn.textContent = open ? "\u25B8" : "\u25BE";
            if (!open) {
              const strip = expander.querySelector(".recluster-thumbs");
              if (!strip.dataset.loaded) {
                for (const fid of samples) {
                  const img = document.createElement("img");
                  img.loading = "lazy";
                  img.src = `/face-thumb/${fid}`;
                  img.alt = `face ${fid}`;
                  img.title = `face ${fid}`;
                  img.style.width = "52px";
                  img.style.height = "52px";
                  img.style.objectFit = "cover";
                  img.style.borderRadius = "3px";
                  img.style.border = "1px solid var(--border)";
                  strip.appendChild(img);
                }
                strip.dataset.loaded = "1";
              }
            }
          });
        }
      }
      table.appendChild(tbody);
      out.appendChild(table);
    }
    if (dryRun && result.n_clusters > 0) {
      const persistBtn = document.createElement("button");
      persistBtn.textContent = "persist this re-cluster (writes a new face_run)";
      persistBtn.style.background = "#16a34a";
      persistBtn.style.color = "#fff";
      persistBtn.style.padding = "6px 14px";
      persistBtn.style.border = "0";
      persistBtn.style.borderRadius = "4px";
      persistBtn.style.cursor = "pointer";
      persistBtn.style.marginTop = "12px";
      persistBtn.addEventListener("click", async () => {
        if (!confirm("Persist this orphan re-cluster as a new face_run? Named clusters stay untouched; orphan faces get the new cluster assignments.")) return;
        await previewOrphanRecluster(false);
        showFacesPanel();
      });
      out.appendChild(persistBtn);
    }
  }
  async function showPersonInWorkspace(clusterId) {
    state.selectedFaceCluster = clusterId;
    state.selectedPersonName = null;
    writeHashRef2();
    const ws = $("workspace");
    ws.innerHTML = '<div class="empty">loading\u2026</div>';
    const data = await api(`/api/people/${clusterId}?limit=500`);
    const seen = /* @__PURE__ */ new Set();
    const ids = [];
    for (const m of data.members) if (!seen.has(m.image_id)) {
      seen.add(m.image_id);
      ids.push(m.image_id);
    }
    ws.innerHTML = "";
    const titleText = data.label_user || data.label_auto || `person ${data.cluster_no}`;
    ws.appendChild(html(`<h2>${escape(titleText)} <button id="person-edit-toggle" class="pen-btn" title="edit name">\u270F\uFE0F</button></h2>`));
    const editDiv = html(`<div id="person-edit" style="display:none; margin:6px 0 12px; padding:8px; background:#fff7ed; border-radius:4px;">
    <div class="rename">
      <input id="person-rename-input" type="text" placeholder="rename this cluster\u2026" value="${escape(data.label_user || "")}">
      <button id="person-rename-save">save</button>
      <button id="person-rename-clear" title="unname this cluster">clear</button>
    </div>
  </div>`);
    ws.appendChild(editDiv);
    $("person-edit-toggle").onclick = () => {
      const r = $("person-edit");
      r.style.display = r.style.display === "none" ? "block" : "none";
      if (r.style.display === "block") $("person-rename-input").focus();
    };
    $("person-rename-save").onclick = () => savePersonRename(clusterId, $("person-rename-input").value.trim());
    $("person-rename-clear").onclick = () => savePersonRename(clusterId, "");
    $("person-rename-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        savePersonRename(clusterId, e.target.value.trim());
      }
    });
    ws.appendChild(html(`<div class="auto">${ids.length} photos \xB7 ${data.size} faces in cluster ${data.cluster_no}</div>`));
    const grid = html('<div class="grid"></div>');
    ids.forEach((id) => grid.appendChild(makeTile(id, `image-${id}`, null)));
    ws.appendChild(grid);
    state.viewIds = ids;
  }
  async function showPersonByName(name) {
    state.selectedPersonName = name;
    state.selectedFaceCluster = null;
    writeHashRef2();
    const ws = $("workspace");
    ws.innerHTML = '<div class="empty">loading\u2026</div>';
    const data = await api(`/api/people/by-name/${encodeURIComponent(name)}?limit=500`);
    ws.innerHTML = "";
    const cBadge = data.n_clusters > 1 ? ` <span style="font-size:12px;color:var(--muted);">(${data.n_clusters} clusters)</span>` : "";
    ws.appendChild(html(`<h2>\u{1F464} ${escape(name)} <button id="person-edit-toggle" class="pen-btn" title="edit">\u270F\uFE0F</button> <button id="person-fringe-toggle" class="pen-btn" title="show 9 most-uncertain faces">fringe</button>${cBadge}</h2>`));
    ws.appendChild(html(`<div class="auto">${data.n_photos} photos${data.n_clusters > 1 ? ` across ${data.n_clusters} clusters` : ""}</div>`));
    const fringeRow = html('<div id="person-fringe" class="fringe-row" style="display:none;"></div>');
    ws.appendChild(fringeRow);
    let fringeLoaded = false;
    $("person-fringe-toggle").addEventListener("click", async () => {
      const row = $("person-fringe");
      const showing = row.style.display !== "none";
      if (showing) {
        row.style.display = "none";
        return;
      }
      row.style.display = "flex";
      if (fringeLoaded) return;
      row.innerHTML = '<div class="empty">loading\u2026</div>';
      try {
        const faces = await api(`/api/people/by-name/${encodeURIComponent(name)}/edge?limit=9`);
        row.innerHTML = "";
        if (!faces.length) {
          row.appendChild(html('<div class="empty">no faces</div>'));
        } else {
          for (const f of faces) {
            const kind = f.distance_kind === "cosine_dist" ? "cos" : f.distance_kind === "euclidean_umap" ? "umap" : "";
            const cell = html(`<div class="fringe-cell">
            <img loading="lazy" src="/face-thumb/${f.face_id}" alt="">
            <div class="fringe-meta">d=${Number(f.distance).toFixed(2)}${kind ? " (" + kind + ")" : ""}</div>
          </div>`);
            cell.addEventListener("click", () => openLightbox(f.image_id));
            row.appendChild(cell);
          }
        }
        fringeLoaded = true;
      } catch (e) {
        row.innerHTML = `<div class="empty">failed: ${escape(e.message)}</div>`;
      }
    });
    const editBlock = html(`<div id="person-edit" style="display:none; margin:8px 0 12px; padding:8px; background:#fff7ed; border-radius:4px;">
    <div class="rename" style="margin-bottom:6px;">
      <input id="group-rename-input" type="text" placeholder="rename all clusters of '${escape(name)}' to\u2026" style="flex:1;">
      <button id="group-rename-save">rename all</button>
      <button id="group-clear" title="unname every cluster of this person">clear</button>
    </div>
    <div class="rename" style="margin-bottom:6px;">
      <input id="group-merge-input" type="text" list="group-merge-names" placeholder="merge '${escape(name)}' into\u2026" style="flex:1;">
      <datalist id="group-merge-names"></datalist>
      <button id="group-merge-save" title="blend centroids, re-label clusters, drop the duplicate identity">merge</button>
    </div>
    ${data.n_clusters > 1 ? `<div style="margin-top:4px;">
      <button id="group-split">split into ${data.n_clusters} (${escape(name)} 1, ${escape(name)} 2\u2026)</button>
    </div>` : ""}
  </div>`);
    ws.appendChild(editBlock);
    $("person-edit-toggle").onclick = () => {
      const r = $("person-edit");
      r.style.display = r.style.display === "none" ? "block" : "none";
      if (r.style.display === "block") {
        $("group-rename-input").focus();
        populateMergeDatalist(name).catch(() => {
        });
      }
    };
    $("group-rename-save").onclick = () => groupRename(name, $("group-rename-input").value.trim());
    $("group-clear").onclick = () => {
      if (confirm(`Clear name "${name}" from all its clusters?`)) groupRename(name, "");
    };
    $("group-rename-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        groupRename(name, e.target.value.trim());
      }
    });
    $("group-merge-save").onclick = () => groupMerge(name, $("group-merge-input").value.trim());
    $("group-merge-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        groupMerge(name, e.target.value.trim());
      }
    });
    if ($("group-split")) $("group-split").onclick = () => groupSplit(name);
    const allIds = [];
    for (const grp of data.groups) {
      const seen = /* @__PURE__ */ new Set();
      const ids = [];
      for (const m of grp.members) {
        if (!seen.has(m.image_id)) {
          seen.add(m.image_id);
          ids.push(m.image_id);
          allIds.push(m.image_id);
        }
      }
      const header = html(`<h3 style="margin:18px 0 4px; font-size:14px;">
      cluster #${grp.cluster_no} <span style="color:var(--muted);font-weight:400;">\xB7 ${ids.length} photos \xB7 ${grp.size} faces</span>
    </h3>`);
      ws.appendChild(header);
      const grid = html('<div class="grid"></div>');
      ids.forEach((id) => grid.appendChild(makeTile(id, `image-${id}`, null)));
      ws.appendChild(grid);
    }
    state.viewIds = allIds;
  }
  async function savePersonRename(clusterId, name) {
    try {
      await api(`/api/people/${clusterId}/name`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name || null })
      });
    } catch (e) {
      alert("rename failed: " + e.message);
      return;
    }
    await showFacesPanel();
    await showPersonInWorkspace(clusterId);
  }
  async function groupRename(oldName, newName) {
    if (!newName) {
      alert("new name required");
      return;
    }
    try {
      await api(`/api/people/by-name/${encodeURIComponent(oldName)}/rename`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName })
      });
    } catch (e) {
      alert("rename failed: " + e.message);
      return;
    }
    await showFacesPanel();
  }
  async function groupSplit(name) {
    if (!confirm(`Split clusters of "${name}" into "${name} 1", "${name} 2", \u2026?`)) return;
    try {
      await api(`/api/people/by-name/${encodeURIComponent(name)}/split`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
    } catch (e) {
      alert("split failed: " + e.message);
      return;
    }
    await showFacesPanel();
  }
  async function populateMergeDatalist(currentName) {
    const dl = document.getElementById("group-merge-names");
    if (!dl) return;
    dl.innerHTML = "";
    const rows = await api("/api/people/names?limit=500");
    for (const p of rows) {
      if (!p.name || p.name === currentName) continue;
      const opt = document.createElement("option");
      opt.value = p.name;
      dl.appendChild(opt);
    }
  }
  async function groupMerge(loser, survivor) {
    if (!survivor) {
      alert("survivor name required");
      return;
    }
    if (survivor === loser) {
      alert("survivor and loser must differ");
      return;
    }
    if (!confirm(`Merge "${loser}" into "${survivor}"? Centroids are blended and the "${loser}" identity is dropped.`)) return;
    let result;
    try {
      result = await api("/api/face-identities/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ survivor, loser })
      });
    } catch (e) {
      alert("merge failed: " + e.message);
      return;
    }
    alert(`merged: re-labelled ${result.renamed_clusters} cluster(s) \u2192 ${survivor}`);
    await showFacesPanel();
    await showPersonByName(survivor);
  }
  async function showCategoryDetail(name) {
    const ws = $("workspace");
    ws.innerHTML = '<div class="empty">loading\u2026</div>';
    let data;
    try {
      data = await api(`/api/categories/${encodeURIComponent(name)}`);
    } catch (e) {
      ws.innerHTML = `<div class="empty">failed: ${escape(e.message)}</div>`;
      return;
    }
    ws.innerHTML = "";
    ws.appendChild(html(`<h2>\u{1F4C1} ${escape(data.name)} <button id="category-delete" class="pen-btn" title="delete this category">\u{1F5D1}\uFE0F</button></h2>`));
    ws.appendChild(html(`<div class="auto">XMP sidecars get <code>${escape(data.name)}|&lt;subject&gt;</code> as a hierarchical keyword.</div>`));
    $("category-delete").addEventListener("click", async () => {
      if (!confirm(`Delete category "${name}" and all ${data.tag_rules.length + data.cluster_rules.length} rule(s)?`)) return;
      try {
        await api(`/api/categories/${encodeURIComponent(name)}`, { method: "DELETE" });
      } catch (e) {
        alert("delete failed: " + e.message);
        return;
      }
      const m = await Promise.resolve().then(() => (init_sidebar(), sidebar_exports));
      await m.showCategoriesPanel();
      ws.innerHTML = '<div class="empty">category deleted</div>';
    });
    ws.appendChild(html('<h3 style="margin:18px 0 6px; font-size:14px;">tag rules</h3>'));
    const tagWrap = html('<div style="display:flex;flex-direction:column;gap:4px;max-width:520px;"></div>');
    for (const r of data.tag_rules) {
      const row = html(`<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 8px;border:1px solid var(--border);border-radius:4px;">
      <span><code>${escape(r.tag)}</code></span>
      <button type="button" class="pen-btn" title="unmap" style="font-size:14px;">\xD7</button>
    </div>`);
      row.querySelector("button").addEventListener("click", async () => {
        try {
          await api(`/api/categories/rules/tag/${encodeURIComponent(r.tag)}`, { method: "DELETE" });
        } catch (e) {
          alert("unmap failed: " + e.message);
          return;
        }
        showCategoryDetail(name);
      });
      tagWrap.appendChild(row);
    }
    if (!data.tag_rules.length) tagWrap.appendChild(html('<div class="empty">no tag rules yet</div>'));
    ws.appendChild(tagWrap);
    const tagDatalistId = `category-tag-bind-${Math.random().toString(36).slice(2, 8)}`;
    const tagAdd = html(`<div style="display:flex;gap:6px;margin-top:6px;max-width:520px;">
    <input id="category-tag-bind-input" type="text" list="${tagDatalistId}" placeholder="bind tag\u2026"
           style="flex:1;padding:4px 7px;border:1px solid var(--border);border-radius:4px;font-size:12px;">
    <datalist id="${tagDatalistId}"></datalist>
    <button id="category-tag-bind-add" type="button"
            style="padding:4px 10px;border:1px solid var(--border);border-radius:4px;background:#fff;cursor:pointer;font-size:12px;">bind</button>
  </div>`);
    ws.appendChild(tagAdd);
    let tagsLoaded = false;
    $("category-tag-bind-input").addEventListener("focus", async () => {
      if (tagsLoaded) return;
      tagsLoaded = true;
      try {
        const tags = await api("/api/tags?limit=500");
        const dl = document.getElementById(tagDatalistId);
        if (dl) for (const t of tags) {
          const opt = document.createElement("option");
          opt.value = t.name;
          dl.appendChild(opt);
        }
      } catch (e) {
      }
    });
    const submitTagBind = async () => {
      const tag = $("category-tag-bind-input").value.trim();
      if (!tag) return;
      try {
        await api(`/api/categories/${encodeURIComponent(name)}/rules/tag`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tag })
        });
      } catch (e) {
        alert("bind failed: " + e.message);
        return;
      }
      showCategoryDetail(name);
    };
    $("category-tag-bind-add").onclick = submitTagBind;
    $("category-tag-bind-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitTagBind();
      }
    });
    ws.appendChild(html('<h3 style="margin:18px 0 6px; font-size:14px;">face-cluster rules</h3>'));
    const clWrap = html('<div style="display:flex;flex-direction:column;gap:4px;max-width:520px;"></div>');
    for (const r of data.cluster_rules) {
      const lbl = r.label_user ? `<b>${escape(r.label_user)}</b>` : `<span style="color:var(--muted);">cluster #${r.cluster_no}</span>`;
      const row = html(`<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 8px;border:1px solid var(--border);border-radius:4px;">
      <span>${lbl} <span style="color:var(--muted);font-size:11px;">id ${r.cluster_id}</span></span>
      <button type="button" class="pen-btn" title="unmap" style="font-size:14px;">\xD7</button>
    </div>`);
      row.querySelector("button").addEventListener("click", async () => {
        try {
          await api(`/api/categories/rules/cluster/${r.cluster_id}`, { method: "DELETE" });
        } catch (e) {
          alert("unmap failed: " + e.message);
          return;
        }
        showCategoryDetail(name);
      });
      clWrap.appendChild(row);
    }
    if (!data.cluster_rules.length) clWrap.appendChild(html('<div class="empty">no cluster rules yet</div>'));
    ws.appendChild(clWrap);
    const clAdd = html(`<div style="display:flex;gap:6px;margin-top:6px;max-width:520px;">
    <input id="category-cluster-bind-input" type="number" min="1" placeholder="bind face-cluster id\u2026"
           style="flex:1;padding:4px 7px;border:1px solid var(--border);border-radius:4px;font-size:12px;">
    <button id="category-cluster-bind-add" type="button"
            style="padding:4px 10px;border:1px solid var(--border);border-radius:4px;background:#fff;cursor:pointer;font-size:12px;">bind</button>
  </div>`);
    ws.appendChild(clAdd);
    const submitClusterBind = async () => {
      const raw = $("category-cluster-bind-input").value.trim();
      const cluster_id = parseInt(raw, 10);
      if (!cluster_id || cluster_id <= 0) {
        alert("cluster id must be a positive integer");
        return;
      }
      try {
        await api(`/api/categories/${encodeURIComponent(name)}/rules/cluster`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cluster_id })
        });
      } catch (e) {
        alert("bind failed: " + e.message);
        return;
      }
      showCategoryDetail(name);
    };
    $("category-cluster-bind-add").onclick = submitClusterBind;
    $("category-cluster-bind-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitClusterBind();
      }
    });
  }
  function bindWorkspaceRefs(refs) {
    if (refs.writeHash) writeHashRef2 = refs.writeHash;
  }
  var writeHashRef2;
  var init_workspace = __esm({
    "static/src/workspace.js"() {
      init_state();
      init_api();
      init_lightbox();
      init_sidebar();
      writeHashRef2 = () => {
      };
    }
  });

  // static/src/sidebar.js
  var sidebar_exports = {};
  __export(sidebar_exports, {
    bindSidebarRefs: () => bindSidebarRefs,
    loadClusters: () => loadClusters,
    loadFacesSummary: () => loadFacesSummary,
    loadTopTags: () => loadTopTags,
    renderActiveFilters: () => renderActiveFilters,
    renderClusters: () => renderClusters,
    selectCluster: () => selectCluster,
    showCategoriesPanel: () => showCategoriesPanel,
    showFacesPanel: () => showFacesPanel,
    switchView: () => switchView,
    togglePerson: () => togglePerson,
    toggleTag: () => toggleTag,
    wireSidebarHandlers: () => wireSidebarHandlers
  });
  async function loadClusters() {
    state.clusters = await api(`/api/runs/${state.runId}/clusters`);
    renderClusters();
  }
  function renderClusters() {
    const root = $("cluster-list");
    root.innerHTML = "";
    state.clusters.forEach((c) => {
      const isNoise = c.cluster_no === -1;
      const userLabel = c.label_user ? `<span class="user-label">${escape(c.label_user)}</span>` : "";
      const autoLabel = c.label_auto ? `<span class="auto-label">${escape(c.label_auto)}</span>` : "";
      const row = html(`<div class="cluster-row ${isNoise ? "noise" : ""}" data-id="${c.id}">
      <div class="label">${userLabel}${userLabel && autoLabel ? "<br>" : ""}${autoLabel}</div>
      <div class="size">${c.size}</div>
    </div>`);
      row.onclick = () => selectCluster(c.id);
      root.appendChild(row);
    });
  }
  async function loadTopTags() {
    const tags = await api("/api/tags?limit=30");
    const root = $("top-tags");
    root.innerHTML = "";
    tags.forEach((t) => {
      const el = html(`<span class="tag" data-tag="${escape(t.name)}">${escape(t.name)} <span class="count">${t.count}</span></span>`);
      el.onclick = () => toggleTag(t.name);
      root.appendChild(el);
    });
  }
  async function loadFacesSummary() {
    try {
      const s = await api("/api/faces/summary");
      if (s.images > 0) $("faces-count").textContent = `(${s.images} photos / ${s.faces} faces)`;
      else $("faces-count").textContent = "(none yet)";
    } catch (e) {
    }
  }
  function selectCluster(id) {
    state.selectedCluster = id;
    document.querySelectorAll(".cluster-row").forEach((r) => r.classList.toggle("selected", Number(r.dataset.id) === id));
    showCluster(id);
    writeHashRef3();
  }
  function renderActiveFilters() {
    const root = $("active-tags");
    if (state.activeTags.size === 0 && state.activePersons.size === 0) {
      root.innerHTML = '<span style="color:var(--muted);">none</span>';
      return;
    }
    root.innerHTML = "";
    state.activePersons.forEach((p) => {
      const el = html(`<span class="tag active person">\u{1F464} ${escape(p)} <span class="x">\xD7</span></span>`);
      el.querySelector(".x").onclick = (e) => {
        e.stopPropagation();
        togglePerson(p);
      };
      root.appendChild(el);
    });
    state.activeTags.forEach((t) => {
      const el = html(`<span class="tag active">${escape(t)} <span class="x">\xD7</span></span>`);
      el.querySelector(".x").onclick = (e) => {
        e.stopPropagation();
        toggleTag(t);
      };
      root.appendChild(el);
    });
  }
  async function toggleTag(name) {
    if (state.activeTags.has(name)) state.activeTags.delete(name);
    else state.activeTags.add(name);
    renderActiveFilters();
    if (state.activeTags.size + state.activePersons.size > 0) await runSearch();
    else if (state.selectedCluster) await showCluster(state.selectedCluster);
    writeHashRef3();
  }
  async function togglePerson(name) {
    if (state.activePersons.has(name)) state.activePersons.delete(name);
    else state.activePersons.add(name);
    renderActiveFilters();
    if (state.activeTags.size + state.activePersons.size > 0) await runSearch();
    else if (state.selectedCluster) await showCluster(state.selectedCluster);
  }
  async function refreshTagDropdown() {
    const q = $("tag-input").value.trim();
    const tagUrl = q.length ? `/api/tags?prefix=${encodeURIComponent(q)}&limit=15` : `/api/tags?limit=15`;
    const personUrl = q.length ? `/api/people/names?prefix=${encodeURIComponent(q)}&limit=8` : `/api/people/names?limit=8`;
    const [tags, people] = await Promise.all([
      api(tagUrl).catch(() => []),
      api(personUrl).catch(() => [])
    ]);
    const items = [
      ...people.map((p) => ({ kind: "person", name: p.name, count: p.count, n_clusters: p.n_clusters })),
      ...tags.map((t) => ({ kind: "tag", name: t.name, count: t.count }))
    ];
    tagDropState.items = items;
    tagDropState.active = items.length ? 0 : -1;
    renderTagDropdown();
  }
  function renderTagDropdown() {
    const drop = $("tag-drop");
    if (!tagDropState.items.length) {
      drop.innerHTML = '<div class="empty">no matches</div>';
      drop.classList.add("show");
      return;
    }
    drop.innerHTML = tagDropState.items.map((t, i) => {
      const cls = ["row"];
      if (t.kind === "person") cls.push("person");
      if (i === tagDropState.active) cls.push("active");
      const inFilter = t.kind === "person" ? state.activePersons.has(t.name) : state.activeTags.has(t.name);
      if (inFilter) cls.push("in-filter");
      const icon = t.kind === "person" ? "\u{1F464}" : "#";
      const clusterBadge = t.kind === "person" && t.n_clusters > 1 ? ` <span class="count" style="background:#fde6c4;color:#92400e;padding:1px 5px;border-radius:6px;">\xD7${t.n_clusters}</span>` : "";
      return `<div class="${cls.join(" ")}" data-kind="${t.kind}" data-name="${escape(t.name)}">
      <span><span class="kind">${icon}</span>${escape(t.name)}${clusterBadge}</span><span class="count">${t.count}</span>
    </div>`;
    }).join("");
    drop.classList.add("show");
    drop.querySelectorAll(".row").forEach((row, i) => {
      row.onmousedown = (e) => {
        e.preventDefault();
        const it = tagDropState.items[i];
        if (it.kind === "person") pickPerson(it.name);
        else pickTag(it.name);
      };
      row.onmouseenter = () => {
        tagDropState.active = i;
        updateActiveRow();
      };
    });
  }
  function updateActiveRow() {
    document.querySelectorAll("#tag-drop .row").forEach((r, i) => {
      r.classList.toggle("active", i === tagDropState.active);
    });
  }
  function pickTag(name) {
    toggleTag(name);
    $("tag-input").value = "";
    refreshTagDropdown();
  }
  async function pickPerson(name) {
    await togglePerson(name);
    $("tag-input").value = "";
    refreshTagDropdown();
  }
  function hideTagDropdown() {
    $("tag-drop").classList.remove("show");
  }
  function switchView(view) {
    state.view = view;
    document.querySelectorAll(".view-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === view);
    });
    if (view === "clusters") {
      $("cluster-pane-title").textContent = "clusters";
      $("cluster-list").innerHTML = "";
      if (state.clusters.length) renderClusters();
      else loadClusters();
    } else if (view === "faces") {
      showFacesPanel();
    } else if (view === "categories") {
      showCategoriesPanel();
    }
    writeHashRef3();
  }
  async function showCategoriesPanel() {
    $("cluster-pane-title").textContent = "categories";
    const root = $("cluster-list");
    root.innerHTML = '<div class="empty" style="padding:12px;">loading\u2026</div>';
    let cats = [];
    try {
      cats = await api("/api/categories");
    } catch (e) {
      root.innerHTML = `<div class="empty" style="padding:12px;">failed: ${escape(e.message)}</div>`;
      return;
    }
    const countSpan = document.getElementById("categories-count");
    if (countSpan) countSpan.textContent = cats.length ? `(${cats.length})` : "";
    root.innerHTML = "";
    const addRow = html(`<div style="padding:6px 10px; display:flex; gap:6px; align-items:center; border-bottom:1px solid var(--border);">
    <input id="new-category-input" type="text" placeholder="new category\u2026" autocomplete="off"
           style="flex:1; padding:4px 7px; border:1px solid var(--border); border-radius:4px; font-size:12px;">
    <button id="new-category-add" type="button"
            style="padding:4px 10px; border:1px solid var(--border); border-radius:4px; background:#fff; cursor:pointer; font-size:12px;">add</button>
  </div>`);
    root.appendChild(addRow);
    const submitNewCategory = async () => {
      const inp = $("new-category-input");
      const name = inp.value.trim();
      if (!name) return;
      try {
        await api("/api/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name })
        });
      } catch (e) {
        alert("add failed: " + e.message);
        return;
      }
      inp.value = "";
      showCategoriesPanel();
    };
    $("new-category-add").onclick = submitNewCategory;
    $("new-category-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitNewCategory();
      }
    });
    if (!cats.length) {
      root.appendChild(html('<div class="empty" style="padding:12px;">no categories yet \u2014 add one above</div>'));
      return;
    }
    for (const c of cats) {
      const row = html(`<div class="cluster-row" data-name="${escape(c.name)}" style="cursor:pointer;">
      <span class="lbl"><b>${escape(c.name)}</b></span>
      <span style="color:var(--muted); font-size:11px;">
        ${c.n_tag_rules} tag${c.n_tag_rules === 1 ? "" : "s"} \xB7 ${c.n_cluster_rules} cluster${c.n_cluster_rules === 1 ? "" : "s"}
      </span>
    </div>`);
      row.addEventListener("click", async () => {
        document.querySelectorAll(".cluster-row").forEach((r) => r.classList.remove("selected"));
        row.classList.add("selected");
        const m = await Promise.resolve().then(() => (init_workspace(), workspace_exports));
        m.showCategoryDetail(c.name);
      });
      root.appendChild(row);
    }
  }
  async function showFacesPanel() {
    $("cluster-pane-title").textContent = "people";
    const root = $("cluster-list");
    root.innerHTML = '<div class="empty" style="padding:12px;">loading\u2026</div>';
    let named = [];
    let unnamed = [];
    try {
      [named, unnamed] = await Promise.all([
        api("/api/people/names?limit=500"),
        api("/api/people?only_unnamed=true").catch(() => [])
      ]);
    } catch (e) {
    }
    root.innerHTML = "";
    let unidentCount = 0;
    try {
      const sm = await api("/api/faces/unidentified/summary");
      unidentCount = sm.unidentified || 0;
    } catch (e) {
    }
    let triageCount = 0;
    try {
      const tr = await api("/api/faces/triage?limit=2000");
      triageCount = tr.length;
    } catch (e) {
    }
    const addPinnedRow = (label, count, onclick) => {
      const row = html(`<div class="cluster-row">
      <div class="label"><span class="auto-label" style="font-style:italic;">${escape(label)}</span></div>
      <div class="size">${count}</div>
    </div>`);
      row.addEventListener("click", onclick);
      root.appendChild(row);
    };
    if (!named.length && !unnamed.length) {
      if (unidentCount > 0) {
        addPinnedRow("noise / orphan (qualify)", unidentCount, () => showUnidentifiedInWorkspace());
      }
      if (triageCount > 0) {
        addPinnedRow("triage queue", triageCount, () => showTriageInWorkspace());
      }
      root.appendChild(html(`<div class="empty" style="padding:12px;font-size:12px;">
      no face clusters yet. run <code>phototag faces cluster</code> after detection.
    </div>`));
    } else {
      addPinnedRow("noise / orphan (qualify)", unidentCount, () => showUnidentifiedInWorkspace());
      addPinnedRow("triage queue", triageCount, () => showTriageInWorkspace());
      named.forEach((p) => {
        const cBadge = p.n_clusters > 1 ? ` <span class="count" style="opacity:0.7;">\xD7${p.n_clusters}</span>` : "";
        const row = html(`<div class="cluster-row" data-name="${escape(p.name)}">
        <div class="label"><span class="user-label">${escape(p.name)}</span>${cBadge}</div>
        <div class="size">${p.count}</div>
      </div>`);
        row.onclick = () => showPersonByName(p.name);
        root.appendChild(row);
      });
      unnamed.forEach((p) => {
        const row = html(`<div class="cluster-row" data-id="${p.cluster_id}" style="padding-left:18px;">
        <div class="label"><span class="auto-label">${escape(p.auto || `person ${p.cluster_no}`)}</span></div>
        <div class="size">${p.size}</div>
      </div>`);
        row.onclick = () => showPersonInWorkspace(p.cluster_id);
        root.appendChild(row);
      });
    }
    await showFacesGrid();
  }
  function wireSidebarHandlers() {
    $("run-select").addEventListener("change", async (e) => {
      state.runId = Number(e.target.value);
      state.selectedCluster = null;
      await loadClusters();
      await loadTopTags();
      writeHashRef3();
    });
    $("min-score").addEventListener("change", () => {
      if (state.activeTags.size > 0) runSearch();
      writeHashRef3();
    });
    $("clear-filters").addEventListener("click", () => {
      state.activeTags.clear();
      state.activePersons.clear();
      renderActiveFilters();
      $("workspace").innerHTML = '<div class="empty">filters cleared</div>';
      writeHashRef3();
    });
    $("tag-input").addEventListener("focus", () => refreshTagDropdown());
    $("tag-input").addEventListener("blur", () => setTimeout(hideTagDropdown, 120));
    $("tag-input").addEventListener("input", () => {
      clearTimeout(tagDebounce);
      tagDebounce = setTimeout(refreshTagDropdown, 120);
    });
    $("tag-input").addEventListener("keydown", (e) => {
      if (!$("tag-drop").classList.contains("show")) return;
      const max = tagDropState.items.length;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        tagDropState.active = (tagDropState.active + 1) % max;
        updateActiveRow();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        tagDropState.active = (tagDropState.active - 1 + max) % max;
        updateActiveRow();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (tagDropState.active >= 0) {
          const it = tagDropState.items[tagDropState.active];
          if (it.kind === "person") pickPerson(it.name);
          else pickTag(it.name);
        } else if (e.target.value.trim()) pickTag(e.target.value.trim());
      } else if (e.key === "Escape") {
        e.target.value = "";
        hideTagDropdown();
        e.target.blur();
      }
    });
    document.querySelectorAll(".view-btn").forEach((b) => {
      b.onclick = () => switchView(b.dataset.view);
    });
    document.querySelectorAll("aside .section h3.collapsible").forEach((h) => {
      const targetId = h.dataset.target;
      const body = document.getElementById(targetId);
      if (!body) return;
      const key = `phototag.section.${targetId}.open`;
      const setState = (open) => {
        h.classList.toggle("open", open);
        body.style.display = open ? "" : "none";
        try {
          localStorage.setItem(key, open ? "1" : "0");
        } catch (e) {
        }
      };
      let initial = false;
      try {
        initial = localStorage.getItem(key) === "1";
      } catch (e) {
      }
      setState(initial);
      h.addEventListener("click", () => setState(!h.classList.contains("open")));
    });
    setupClusterFilter();
  }
  function setupClusterFilter() {
    const input = document.getElementById("cluster-filter");
    if (!input) return;
    const snapshot = (row) => {
      if (row.dataset.origHtml === void 0) row.dataset.origHtml = row.innerHTML;
    };
    const restore = (row) => {
      if (row.dataset.origHtml !== void 0) row.innerHTML = row.dataset.origHtml;
    };
    const highlight = (root, tokens) => {
      if (!tokens.length) return;
      const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      const re = new RegExp(`(${escaped.join("|")})`, "gi");
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: (n2) => n2.parentNode && n2.parentNode.nodeName === "B" ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
      });
      const targets = [];
      let n;
      while (n = walker.nextNode()) targets.push(n);
      for (const node of targets) {
        const text = node.nodeValue;
        if (!re.test(text)) {
          re.lastIndex = 0;
          continue;
        }
        re.lastIndex = 0;
        const frag = document.createDocumentFragment();
        let last = 0;
        let m;
        while (m = re.exec(text)) {
          if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
          const b = document.createElement("b");
          b.textContent = m[0];
          frag.appendChild(b);
          last = m.index + m[0].length;
        }
        if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
        node.parentNode.replaceChild(frag, node);
      }
    };
    const clearBtn = document.getElementById("cluster-filter-clear");
    const apply = () => {
      const tokens = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      if (clearBtn) clearBtn.style.display = input.value ? "" : "none";
      document.querySelectorAll("#cluster-list .cluster-row").forEach((row) => {
        snapshot(row);
        restore(row);
        if (!tokens.length) {
          row.classList.remove("hidden");
          return;
        }
        const text = (row.textContent || "").toLowerCase();
        const allMatch = tokens.every((t) => text.includes(t));
        row.classList.toggle("hidden", !allMatch);
        if (allMatch) highlight(row, tokens);
      });
    };
    input.addEventListener("input", apply);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        input.value = "";
        apply();
        input.blur();
      }
    });
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        input.value = "";
        apply();
        input.focus();
      });
    }
    const list = document.getElementById("cluster-list");
    if (list) {
      let pending = false;
      const schedule = () => {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => {
          pending = false;
          apply();
        });
      };
      new MutationObserver(schedule).observe(list, { childList: true });
    }
  }
  function bindSidebarRefs(refs) {
    if (refs.writeHash) writeHashRef3 = refs.writeHash;
  }
  var tagDropState, tagDebounce, writeHashRef3;
  var init_sidebar = __esm({
    "static/src/sidebar.js"() {
      init_state();
      init_api();
      init_workspace();
      tagDropState = { items: [], active: -1 };
      tagDebounce = null;
      writeHashRef3 = () => {
      };
    }
  });

  // static/src/main.js
  init_sidebar();
  init_lightbox();
  init_workspace();

  // static/src/keyboard.js
  init_state();
  init_api();
  init_lightbox();
  function toggleHelp() {
    const o = $("help-overlay");
    o.style.display = o.style.display === "none" ? "flex" : "none";
  }
  function wireKeyboardHandlers() {
    document.addEventListener("keydown", (e) => {
      const t = e.target;
      const tag = t && t.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || t && t.isContentEditable;
      const helpOpen = $("help-overlay").style.display !== "none";
      if (helpOpen && e.key === "Escape") {
        e.preventDefault();
        toggleHelp();
        return;
      }
      if (!typing && (e.key === "?" || e.shiftKey && e.key === "/")) {
        e.preventDefault();
        toggleHelp();
        return;
      }
    });
    document.addEventListener("keydown", (e) => {
      const lightboxOpen = $("lightbox").classList.contains("show");
      const formOpen = $("face-name-form").style.display !== "none";
      if (!lightboxOpen && !formOpen) return;
      if (formOpen && document.activeElement === $("face-name-input")) return;
      if (e.key === "Escape") {
        if (formOpen) {
          e.preventDefault();
          closeFaceNameForm();
        } else closeLightbox();
        return;
      }
      if (formOpen) {
        const click = (id) => {
          const btn = $(id);
          if (btn && btn.style.display !== "none" && !btn.disabled) {
            e.preventDefault();
            btn.click();
          }
        };
        if (e.key === "w" || e.key === "W") {
          click("face-wrong");
          return;
        }
        if (e.key === "d" || e.key === "D") {
          click("face-delete");
          return;
        }
        if (e.key === "g" || e.key === "G") {
          click("face-view-person");
          return;
        }
        if (e.key === "v" || e.key === "V") {
          click("face-verify");
          return;
        }
        if (e.key === "x" || e.key === "X") {
          click("face-drop-dups");
          return;
        }
        if (e.key === "b" || e.key === "B") {
          click("face-redraw");
          return;
        }
        return;
      }
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFaceOverlays();
      } else if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        toggleTagsCloud();
      } else if (e.key === "ArrowLeft" || e.key === "PageUp" || e.key === "k") {
        e.preventDefault();
        navLightbox(-1);
      } else if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === "j" || e.key === " ") {
        e.preventDefault();
        navLightbox(1);
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        jumpToNextUnidentified();
      }
    });
  }
  async function jumpToNextUnidentified() {
    if (!state.viewIds.length) return;
    let candidates = [];
    try {
      const data = await api("/api/faces/unidentified/images?limit=2000");
      candidates = data.map((it) => it.id);
    } catch (e) {
      return;
    }
    if (!candidates.length) return;
    const candSet = new Set(candidates);
    const viewIds = state.viewIds;
    const start = state.viewIndex;
    for (let off = 1; off <= viewIds.length; off++) {
      const i = (start + off) % viewIds.length;
      if (candSet.has(viewIds[i])) {
        state.viewIndex = i;
        showCurrentLightbox();
        writeHashRef4();
        return;
      }
    }
    if (candidates.length) {
      state.viewIds = candidates;
      state.viewIndex = 0;
      showCurrentLightbox();
      writeHashRef4();
    }
  }
  var writeHashRef4 = () => {
  };
  function bindKeyboardRefs(refs) {
    if (refs.writeHash) writeHashRef4 = refs.writeHash;
  }

  // static/src/runs.js
  init_state();
  init_api();
  init_sidebar();
  init_workspace();
  async function loadRuns() {
    state.runs = await api("/api/runs");
    const sel = $("run-select");
    sel.innerHTML = "";
    state.runs.forEach((r) => {
      const opt = document.createElement("option");
      opt.value = r.id;
      opt.textContent = `run ${r.id} \u2014 ${r.n_clusters}c \xB7 ${r.n_noise}n \xB7 ${r.total_images}img`;
      sel.appendChild(opt);
    });
    if (!state.runs.length) return;
    const hashState = parseHash();
    state.runId = hashState.run && state.runs.some((r) => r.id === hashState.run) ? hashState.run : state.runs[0].id;
    sel.value = state.runId;
    await loadClusters();
    await loadTopTags();
    await loadFacesSummary();
    await applyHashState(hashState);
  }
  function parseHash() {
    const raw = (location.hash || "").replace(/^#/, "");
    const p = new URLSearchParams(raw);
    return {
      view: p.get("view"),
      run: p.has("run") ? Number(p.get("run")) : null,
      cluster: p.has("cluster") ? Number(p.get("cluster")) : null,
      face: p.has("face") ? Number(p.get("face")) : null,
      who: p.get("who"),
      tags: p.getAll("tag"),
      persons: p.getAll("person"),
      minScore: p.has("score") ? parseFloat(p.get("score")) : null,
      image: p.has("image") ? Number(p.get("image")) : null
    };
  }
  var hashWriteSuspended = false;
  function writeHash() {
    if (hashWriteSuspended) return;
    const p = new URLSearchParams();
    if (state.runId != null) p.set("run", String(state.runId));
    if (state.view && state.view !== "clusters") p.set("view", state.view);
    if (state.activeTags.size > 0 || state.activePersons.size > 0) {
      state.activePersons.forEach((n) => p.append("person", n));
      state.activeTags.forEach((t) => p.append("tag", t));
      const ms = parseFloat($("min-score").value || "0");
      if (ms > 0 && state.activeTags.size > 0) p.set("score", ms.toFixed(2));
    } else if (state.view === "faces" && state.selectedPersonName != null) {
      p.set("who", state.selectedPersonName);
    } else if (state.view === "faces" && state.selectedFaceCluster != null) {
      p.set("face", String(state.selectedFaceCluster));
    } else if (state.selectedCluster != null) {
      p.set("cluster", String(state.selectedCluster));
    }
    if (state.lightboxOpen && state.viewIds.length) {
      p.set("image", String(state.viewIds[state.viewIndex]));
    }
    const next = "#" + p.toString();
    if (location.hash !== next) history.replaceState(null, "", next || location.pathname);
  }
  async function applyHashState(h) {
    hashWriteSuspended = true;
    try {
      if (h.minScore != null && !Number.isNaN(h.minScore)) $("min-score").value = String(h.minScore);
      if (h.view === "faces") {
        state.view = "faces";
        document.querySelectorAll(".view-btn").forEach((b) => {
          b.classList.toggle("active", b.dataset.view === "faces");
        });
        await showFacesPanel();
      }
      const hasFilter = h.tags && h.tags.length || h.persons && h.persons.length;
      if (hasFilter) {
        state.activeTags = new Set(h.tags || []);
        state.activePersons = new Set(h.persons || []);
        renderActiveFilters();
        await runSearch();
      } else if (h.who) {
        state.view = "faces";
        document.querySelectorAll(".view-btn").forEach((b) => {
          b.classList.toggle("active", b.dataset.view === "faces");
        });
        if ($("cluster-pane-title").textContent !== "people") await showFacesPanel();
        await showPersonByName(h.who);
      } else if (h.face != null) {
        state.view = "faces";
        document.querySelectorAll(".view-btn").forEach((b) => {
          b.classList.toggle("active", b.dataset.view === "faces");
        });
        if ($("cluster-pane-title").textContent !== "people") await showFacesPanel();
        await showPersonInWorkspace(h.face);
      } else if (h.cluster != null) {
        const exists = state.clusters.some((c) => c.id === h.cluster);
        if (exists) selectCluster(h.cluster);
      }
      if (h.image != null && state.viewIds.includes(h.image)) {
        state.viewIndex = state.viewIds.indexOf(h.image);
        state.lightboxOpen = true;
        $("lightbox").classList.add("show");
        Promise.resolve().then(() => (init_lightbox(), lightbox_exports)).then((m) => m.showCurrentLightbox());
      }
    } finally {
      hashWriteSuspended = false;
    }
  }
  function wireHashChange() {
    window.addEventListener("hashchange", async () => {
      const h = parseHash();
      if (h.run != null && h.run !== state.runId && state.runs.some((r) => r.id === h.run)) {
        state.runId = h.run;
        $("run-select").value = h.run;
        await loadClusters();
        await loadTopTags();
      }
      state.activeTags.clear();
      state.activePersons.clear();
      state.selectedCluster = null;
      document.querySelectorAll(".cluster-row").forEach((r) => r.classList.remove("selected"));
      renderActiveFilters();
      await applyHashState(h);
    });
  }

  // static/src/main.js
  init_sidebar();
  bindSidebarRefs({ writeHash });
  bindWorkspaceRefs({ writeHash });
  bindLightboxRefs({ writeHash, toggleTag });
  bindKeyboardRefs({ writeHash });
  wireSidebarHandlers();
  wireLightboxFormHandlers(viewPerson);
  wireKeyboardHandlers();
  wireHashChange();
  window.toggleHelp = toggleHelp;
  window.closeLightbox = closeLightbox;
  window.navLightbox = navLightbox;
  renderActiveFilters();
  loadRuns();
})();
