import {privateImage,privatePreview} from './private-images.js';
import { imageURL, safeImage } from "./data.js";
const tracked = /* @__PURE__ */ new Map();
const renewAfter = 4e4;
let observer, timer;
function visible(img) {
  const r = (img.hidden ? img.parentElement : img)?.getBoundingClientRect();
  if (!r || !r.width || !r.height) return false;
  return r.bottom >= -200 && r.top <= window.innerHeight + 200 && r.right >= 0 && r.left <= window.innerWidth;
}
async function renew(entry, force = false) {
  if (!entry || !tracked.has(entry.img) || entry.failed || entry.busy || !entry.img.isConnected || document.hidden || !visible(entry.img)) return;
  if (!force && Date.now() - entry.signedAt < renewAfter) return;
  entry.busy = true;
  try {
    const url = privateImage(entry.row.image_url) ? await privatePreview(entry.client,entry.row.image_url) : await imageURL(entry.client, entry.row);
    if (!url) {
      showFailure(entry);
      return;
    }
    if (tracked.get(entry.img) !== entry) return;
    entry.signedAt = Date.now();
    if(entry.blobURL)URL.revokeObjectURL(entry.blobURL);entry.blobURL=url.startsWith('blob:')?url:null;
    entry.img.src = url;
  } catch {
    showFailure(entry);
  } finally {
    entry.busy = false;
  }
}
function sweep() {
  for (const [img, entry] of tracked) {
    if (!img.isConnected) {
      if(entry.blobURL)URL.revokeObjectURL(entry.blobURL);
      observer?.unobserve(img);
      tracked.delete(img);
      continue;
    }
    renew(entry).catch(() => {
    });
  }
  if (!tracked.size && timer) {
    clearInterval(timer);
    timer = void 0;
  }
}
function bindImage(img, client, row) {
  if (!row.image_path && !privateImage(row.image_url)) {
    const src = safeImage(row.image_url);
    if (src) img.src = src;
    return;
  }
  const entry = { img, client, row, signedAt: -Infinity, busy: false, retry: false, recoveries: 0 };
  tracked.set(img, entry);
  img.addEventListener("local-photo-selected", () => {
    if(entry.blobURL)URL.revokeObjectURL(entry.blobURL);
    tracked.delete(img);
    observer?.unobserve(img);
  });
  if (!observer) observer = new IntersectionObserver((entries) => {
    for (const item of entries) if (item.isIntersecting) renew(tracked.get(item.target)).catch(() => {
    });
  }, { rootMargin: "200px" });
  observer.observe(img);
  img.addEventListener("load", () => {
    img.hidden = false;img.alt=entry.row.name||"Menu image";
    entry.retry = false;
    entry.recoveries = 0;
    entry.retryButton?.remove();
    entry.retryButton = null;
    const fallback = img.nextElementSibling;
    if (fallback?.className.includes("fallback")) fallback.style.display = "none";
  });
  img.addEventListener("error", () => {
    if (!entry.retry) {
      entry.retry = true;
      entry.failed = false;
      renew(entry, true).catch(() => {
      });
    } else showFailure(entry);
  });
  if (!timer) timer = setInterval(sweep, 1e4);
  queueMicrotask(() => renew(entry).catch(() => {
  }));
}
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    recoverVisible();
    sweep();
  }
});
function showFailure(entry) {
  entry.failed = true;
  entry.failedAt = Date.now();
  entry.img.alt = (entry.row.name || "Menu image") + " \u2014 unavailable";
  if (entry.retryButton || !entry.img.isConnected) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "image-retry";
  button.textContent = "Retry image";
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    entry.failed = false;
    entry.retry = false;
    entry.recoveries = 0;
    renew(entry, true).catch(() => {
    });
  });
  const media=entry.img.parentElement;
  const actions=entry.img.closest('.product')?.querySelector('.row-actions');
  if(actions)actions.append(button);
  else {
    let container=media;
    if(media?.tagName==='A'){
      if(media.parentElement.dataset.imageRetryWrapper)container=media.parentElement;
      else{container=document.createElement('div');container.dataset.imageRetryWrapper='true';media.replaceWith(container);container.append(media);}
      container.append(button);
    }else entry.img.insertAdjacentElement('afterend',button);
    if(media?.matches('.product-media,.category-card')){container.style.position='relative';Object.assign(button.style,{position:'absolute',left:'12px',top:'12px',zIndex:'4',minHeight:'44px',background:'white',padding:'10px',borderRadius:'8px',border:'1px solid #aaa'});}
  }
  entry.retryButton=button;
}
function recoverVisible() {
  for (const entry of tracked.values()) if (entry.failed && visible(entry.img) && Date.now() - entry.failedAt >= 5e3 && entry.recoveries < 2) {
    entry.recoveries++;
    entry.failed = false;
    renew(entry, true).catch(() => {
    });
  }
}
if (typeof window !== "undefined") window.addEventListener("online", recoverVisible);
function openImagePreview({ client, row, src, title = "Photo preview" }) {
  if (!document?.body) return;
  const dialog = document.createElement("dialog");
  dialog.className = "image-lightbox";
  dialog.setAttribute("aria-label", title);
  dialog.setAttribute("aria-modal", "true");
  const frame = document.createElement("div");
  frame.className = "image-lightbox-frame";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "image-lightbox-close";
  close.setAttribute("aria-label", "Close photo preview");
  close.textContent = "\u00d7";
  const status = document.createElement("p");
  status.className = "image-lightbox-status";
  status.setAttribute("role", "status");
  status.textContent = "Loading photo\u2026";
  const image = document.createElement("img");
  image.alt = title;
  image.hidden = true;
  const fallback = document.createElement("p");
  fallback.className = "image-lightbox-fallback";
  fallback.textContent = "This photo could not be loaded.";
  fallback.hidden = true;
  frame.append(close, status, image, fallback);
  dialog.append(frame);
  document.body.append(dialog);
  const cleanup = () => dialog.remove();
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", cleanup);
  dialog.addEventListener("cancel", () => dialog.close());
  dialog.addEventListener("keydown", (event) => { if (event.key === "Escape") dialog.close(); });
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  dialog.showModal();
  close.focus();
  const load = async () => {
    status.hidden = false;
    fallback.hidden = true;
    image.hidden = true;
    try {
      let next = src;
      const local = typeof next === "string" && (next.startsWith("blob:") || next.startsWith("data:"));
      if (!local && row && privateImage(row.image_url) && client) next = await privatePreview(client, row.image_url);
      if (!next) throw new Error("Missing photo");
      image.onload = () => { status.hidden = true; fallback.hidden = true; image.hidden = false; };
      image.onerror = () => { status.hidden = true; image.hidden = true; fallback.hidden = false; };
      image.src = next;
    } catch {
      status.hidden = true;
      image.hidden = true;
      fallback.hidden = false;
    }
  };
  load();
}
function bindImagePreview(img, client, row, title) {
  if (!img || img.dataset.previewBound === "true") return;
  img.dataset.previewBound = "true";
  img.classList.add("image-viewer-trigger");
  img.tabIndex = 0;
  img.setAttribute("role", "button");
  img.setAttribute("aria-label", `View ${title || row?.name || "photo"} in full`);
  const open = () => openImagePreview({ client, row, src: img.currentSrc || img.src, title: title || row?.name || "Photo preview" });
  img.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    open();
  });
  img.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
  });
}
export {
  bindImage,
  bindImagePreview,
  openImagePreview
};
