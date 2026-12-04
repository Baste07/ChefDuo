export const DASHBOARD_LOADING_FLAG = "chefduo-admin-dashboard-loading";

function parseTime(value) {
  const match = String(value ?? "").trim().match(/^(-?(?:\d+\.?\d*|\.\d+))(ms|s)$/i);
  if (!match) return 0;
  const amount = Number(match[1]);
  return Math.max(0, amount * (match[2].toLowerCase() === "s" ? 1000 : 1));
}

function opacityTransitionDurationMs(style) {
  if (!style) return 0;
  const properties = String(style.transitionProperty ?? "").split(",").map(value => value.trim());
  const durations = String(style.transitionDuration ?? "").split(",").map(parseTime);
  const delays = String(style.transitionDelay ?? "").split(",").map(parseTime);
  let maximum = 0;

  for (let index = 0; index < properties.length; index += 1) {
    if (properties[index] !== "opacity" && properties[index] !== "all") continue;
    const duration = durations[index % Math.max(durations.length, 1)] ?? 0;
    const delay = delays[index % Math.max(delays.length, 1)] ?? 0;
    maximum = Math.max(maximum, duration + delay);
  }
  return maximum;
}

export function createDashboardLoadingScreen({
  documentRef = globalThis.document,
  storageRef,
  prefersReducedMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  imageURL = "/assets/login-ingredients/chili.webp",
  getComputedStyleRef = node => documentRef?.defaultView?.getComputedStyle?.(node) ?? globalThis.getComputedStyle?.(node),
  setTimeoutRef = (callback, delay) => globalThis.setTimeout(callback, delay),
  clearTimeoutRef = timer => globalThis.clearTimeout(timer)
} = {}) {
  let screen = null;
  let exitCleanup = null;

  const storage = () => {
    try { return storageRef ?? globalThis.sessionStorage; }
    catch { return null; }
  };

  const clearPending = () => {
    try { storage()?.removeItem(DASHBOARD_LOADING_FLAG); }
    catch { /* Storage can be unavailable in restricted browser contexts. */ }
  };

  const clearExit = () => {
    if (!exitCleanup) return;
    const exit = exitCleanup;
    exitCleanup = null;
    exit.screen.removeEventListener("transitionend", exit.onTransition);
    exit.screen.removeEventListener("transitioncancel", exit.onTransition);
    if (exit.timer !== null) clearTimeoutRef(exit.timer);
  };

  const removeScreen = () => {
    clearExit();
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
    clearExit();
    node.style.pointerEvents = "";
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
    if (exitCleanup?.screen === screen) return;
    if (prefersReducedMotion()) {
      removeScreen();
      return;
    }
    const current = screen;
    current.style.pointerEvents = "none";
    current.classList.add("is-leaving");
    const exit = { screen: current, onTransition: null, timer: null };
    const onTransition = event => {
      if (exitCleanup !== exit || screen !== current || event.target !== current || event.propertyName !== "opacity") return;
      removeScreen();
    };
    exit.onTransition = onTransition;
    exitCleanup = exit;
    current.addEventListener("transitionend", onTransition);
    current.addEventListener("transitioncancel", onTransition);

    let duration = 0;
    try { duration = opacityTransitionDurationMs(getComputedStyleRef(current)); }
    catch { /* If computed styles are unavailable, remove the overlay immediately. */ }
    if (duration <= 0) {
      removeScreen();
      return;
    }
    // This is only a cleanup fallback for a missing/cancelled browser event; readiness is event-driven.
    exit.timer = setTimeoutRef(() => {
      if (exitCleanup === exit && screen === current) removeScreen();
    }, duration + 80);
  };

  const dismiss = () => {
    clearPending();
    removeScreen();
  };

  const isVisible = () => Boolean(screen?.isConnected);

  return { begin, resume, show, complete, dismiss, clearPending, isVisible };
}
