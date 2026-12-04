const REVEAL_DURATION = 360;
const SECTION_STAGGER = 55;
const CARD_STAGGER = 50;
const PANEL_STAGGER = 50;
const EASING = "cubic-bezier(.22,1,.36,1)";

function motionIsReduced() {
  try { return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false; }
  catch { return false; }
}

function animateIn(element, delay) {
  if (typeof element?.animate !== "function") return false;
  const wasInert = Boolean(element.inert);
  element.inert = true;
  const animation = element.animate([
    { opacity: 0, transform: "translateY(8px)" },
    { opacity: 1, transform: "translateY(0)" }
  ], { duration: REVEAL_DURATION, delay, easing: EASING, fill: "both" });
  animation.addEventListener?.("finish", () => {
    animation.cancel();
    element.inert = wasInert;
  }, { once: true });
  return true;
}

/** Reveal the already-rendered initial Overview without changing layout or gating readiness. */
export function revealDashboardContent(overview, { reducedMotion = motionIsReduced() } = {}) {
  if (reducedMotion || !overview?.children) return false;
  const sections = [...overview.children];
  const headingIndex = sections.findIndex(section => section.classList?.contains("heading"));
  if (headingIndex > 0) sections.unshift(sections.splice(headingIndex, 1)[0]);

  let animated = false;
  sections.forEach((section, index) => {
    const delay = index * SECTION_STAGGER;
    if (section.classList?.contains("metrics")) {
      [...section.children].forEach((card, cardIndex) => {
        animated = animateIn(card, delay + cardIndex * CARD_STAGGER) || animated;
      });
    } else if (section.classList?.contains("two")) {
      [...section.children].forEach((panel, panelIndex) => {
        animated = animateIn(panel, delay + panelIndex * PANEL_STAGGER) || animated;
      });
    } else {
      animated = animateIn(section, delay) || animated;
    }
  });
  return animated;
}
