export const DASHBOARD_LOADING_FLAG = "chefduo-admin-dashboard-loading";

export function createDashboardLoadingScreen({
  documentRef = globalThis.document,
  storageRef,
  prefersReducedMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  imageURL = "/assets/login-ingredients/chili.webp"
} = {}) {
  let screen = null;

  const storage = () => {
    try { return storageRef ?? globalThis.sessionStorage; }
    catch { return null; }
  };

  const clearPending = () => {
    try { storage()?.removeItem(DASHBOARD_LOADING_FLAG); }
    catch { /* Storage can be unavailable in restricted browser contexts. */ }
  };

  const removeScreen = () => {
    screen?.remove();
    screen = null;
  };

  const ensureScreen = () => {
    if (screen?.isConnected) return screen;
    if (!documentRef?.body) return null;
    screen = documentRef.querySelector?.(".dashboard-loading") ?? null;
    if (screen) return screen;

    screen = documentRef.createElement("div");
    screen.className = "dashboard-loading";
    screen.setAttribute("role", "status");
    screen.setAttribute("aria-live", "polite");

    const announcement = documentRef.createElement("span");
    announcement.className = "dashboard-loading__announcement";
    announcement.textContent = "Preparing your ChefDuo dashboard";

    const scene = documentRef.createElement("span");
    scene.className = "dashboard-loading__scene";
    scene.setAttribute("aria-hidden", "true");

    const chili = documentRef.createElement("img");
    chili.className = "dashboard-loading__chili";
    chili.src = imageURL;
    chili.alt = "";
    chili.width = 48;
    chili.height = 48;
    chili.draggable = false;
    scene.append(chili);

    for (let index = 0; index < 3; index += 1) {
      const dot = documentRef.createElement("span");
      dot.className = `dashboard-loading__dot dashboard-loading__dot--${index + 1}`;
      scene.append(dot);
    }

    screen.append(scene, announcement);
    documentRef.body.append(screen);
    return screen;
  };

  const show = () => {
    const node = ensureScreen();
    if (!node) return false;
    node.classList.remove("is-leaving");
    return true;
  };

  const begin = () => {
    try { storage()?.setItem(DASHBOARD_LOADING_FLAG, "1"); }
    catch { /* The current page can still show the loader if sessionStorage is blocked. */ }
    show();
  };

  const resume = () => {
    let pending = false;
    try {
      const current = storage();
      pending = current?.getItem(DASHBOARD_LOADING_FLAG) === "1";
      if (pending) current.removeItem(DASHBOARD_LOADING_FLAG);
    } catch { /* Continue normal session validation if sessionStorage is unavailable. */ }
    if (pending) show();
    return pending;
  };

  const complete = () => {
    clearPending();
    if (!screen) return;
    if (prefersReducedMotion()) {
      removeScreen();
      return;
    }
    const current = screen;
    current.classList.add("is-leaving");
    current.addEventListener("transitionend", event => {
      if (event.target === current && event.propertyName === "opacity") removeScreen();
    }, { once: true });
  };

  const dismiss = () => {
    clearPending();
    removeScreen();
  };

  const isVisible = () => Boolean(screen?.isConnected);

  return { begin, resume, show, complete, dismiss, clearPending, isVisible };
}
