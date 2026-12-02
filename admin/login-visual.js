// Login-only presentation enhancement. Authentication handlers remain in app.js.
const svgNs = "http://www.w3.org/2000/svg";

function makeSvg(name, attrs = {}) {
  const node = document.createElementNS(svgNs, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function makeBackground() {
  const layer = document.createElement("div");
  layer.className = "login-background login-background--premium";
  layer.setAttribute("aria-hidden", "true");

  const ambient = document.createElement("span");
  ambient.className = "login-ambient";
  layer.append(ambient);

  for (const corner of ["nw", "se"]) {
    const flow = makeSvg("svg", {
      viewBox: "0 0 420 380", fill: "none", "aria-hidden": "true",
      focusable: "false", class: `login-flow login-flow--${corner}`
    });
    for (const d of [
      "M-65 28C105-15 95 145 225 165S420 245 465 340",
      "M-78 60C85 18 75 177 207 198S402 274 452 372",
      "M-92 93C62 52 54 210 190 231S384 309 438 405"
    ]) flow.append(makeSvg("path", { d, stroke: "currentColor", "stroke-width": "1.15", "stroke-linecap": "round" }));
    layer.append(flow);
  }

  for (const name of ["chili", "garlic", "hat", "cheese", "herb", "spice"]) {
    const holder = document.createElement("span");
    holder.className = `login-decoration login-decoration--${name}`;
    holder.dataset.decoration = name;
    const image = document.createElement("img");
    image.alt = "";
    image.draggable = false;
    image.loading = "lazy";
    image.decoding = "async";
    image.fetchPriority = "low";
    image.width = name === "garlic" ? 640 : 640;
    image.height = name === "garlic" ? 585 : 427;
    image.sizes = "(max-width:520px)168px,(max-width:800px)246px,324px";
    image.src = `/assets/login-ingredients/${name}.webp`;
    image.srcset = `/assets/login-ingredients/${name}-small.webp 256w, /assets/login-ingredients/${name}.webp 640w`;
    holder.append(image);
    layer.append(holder);
  }
  return layer;
}

function makeMotionControl(wrap) {
  const control = document.createElement("button");
  control.type = "button";
  control.className = "login-motion-control";
  const symbol = makeSvg("svg", {
    viewBox: "0 0 20 20", width: "16", height: "16", "aria-hidden": "true",
    focusable: "false", fill: "none", stroke: "currentColor", "stroke-width": "1.5",
    "stroke-linecap": "round", "stroke-linejoin": "round"
  });
  const label = document.createElement("span");
  control.append(symbol, label);
  const render = () => {
    const paused = wrap.dataset.motionPaused === "true";
    label.textContent = paused ? "Resume animation" : "Pause animation";
    control.setAttribute("aria-label", label.textContent);
    symbol.replaceChildren(makeSvg("path", { d: paused ? "M7 4.5L15 10L7 15.5Z" : "M7 4.5V15.5M13 4.5V15.5" }));
  };
  control.addEventListener("click", () => {
    wrap.dataset.motionPaused = String(wrap.dataset.motionPaused !== "true");
    render();
  });
  render();
  return control;
}

function enhanceLogin(wrap) {
  if (wrap.dataset.loginEnhanced === "true") return;
  const card = wrap.querySelector(".login");
  const form = card?.querySelector("form");
  if (!card || !form) return;

  wrap.dataset.loginEnhanced = "true";
  wrap.classList.add("login-wrap--warm");
  wrap.id = "content";
  wrap.tabIndex = -1;
  card.classList.add("login--warm");

  const legacyBrand = card.querySelector(":scope > .brand");
  if (legacyBrand) legacyBrand.hidden = true;
  const logo = document.createElement("img");
  logo.className = "login-logo";
  logo.src = "/assets/chefduo-logo.jpg";
  logo.alt = "ChefDuo";
  logo.width = 82;
  logo.height = 87;
  logo.decoding = "async";
  card.prepend(logo);

  const eyebrow = card.querySelector(":scope > .eyebrow");
  if (eyebrow) { eyebrow.classList.add("login-eyebrow"); eyebrow.textContent = "MENU STUDIO"; }
  const title = card.querySelector(":scope > h1");
  if (title) { title.id = "login-title"; title.textContent = "Welcome back"; card.setAttribute("aria-labelledby", title.id); }
  const intro = card.querySelector(":scope > p");
  if (intro) { intro.classList.add("login-intro"); intro.textContent = "Sign in to manage your menu."; }

  const labels = [...form.querySelectorAll(":scope > label")];
  const emailLabel = labels[0];
  const passwordLabel = labels[1];
  const emailInput = emailLabel?.querySelector("input");
  const passwordInput = passwordLabel?.querySelector("input");
  if (!emailLabel || !passwordLabel || !emailInput || !passwordInput) {
    delete wrap.dataset.loginEnhanced;
    return;
  }
  emailInput.id = "login-email";
  emailInput.autocomplete = "username";
  emailInput.maxLength = 254;
  emailInput.inputMode = "email";
  emailLabel.htmlFor = emailInput.id;
  passwordInput.id = "login-password";
  passwordInput.autocomplete = "current-password";
  passwordLabel.htmlFor = passwordInput.id;

  const buttons = [...form.querySelectorAll("button")];
  const submit = buttons.find(button => button.type === "submit");
  const reveal = buttons.find(button => button !== submit);
  const forgot = [...card.querySelectorAll(":scope > button")].find(button => /forgot your password/i.test(button.textContent));
  const message = [...card.children].find(node => node.getAttribute?.("role") === "alert");
  if (!submit || !reveal || !forgot) {
    delete wrap.dataset.loginEnhanced;
    return;
  }

  form.classList.add("login-form");
  const emailGroup = document.createElement("div");
  emailGroup.className = "login-field";
  const emailWrap = document.createElement("div");
  emailWrap.className = "login-input-wrap";
  emailWrap.append(emailInput);
  emailGroup.append(emailLabel, emailWrap);

  const passwordGroup = document.createElement("div");
  passwordGroup.className = "login-field";
  const passwordWrap = document.createElement("div");
  passwordWrap.className = "login-password-wrap";
  passwordLabel.remove();
  passwordWrap.append(passwordInput);
  reveal.type = "button";
  reveal.className = "login-password-toggle";
  reveal.setAttribute("aria-controls", passwordInput.id);
  const eye = pressed => {
    const icon = makeSvg("svg", { viewBox: "0 0 24 24", width: "20", height: "20", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false" });
    const paths = pressed ? ["m3 3 18 18", "M10.6 10.6a2 2 0 0 0 2.8 2.8", "M9.9 5.2A11.2 11.2 0 0 1 12 5c6.3 0 10 7 10 7a15.5 15.5 0 0 1-3.1 4.1", "M6.2 6.2A16.7 16.7 0 0 0 2 12s3.7 7 10 7c1.2 0 2.3-.2 3.3-.6"] : ["M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7S2 12 2 12Z", "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"];
    for (const d of paths) icon.append(makeSvg("path", { d }));
    return icon;
  };
  const syncToggle = () => {
    const shown = reveal.getAttribute("aria-pressed") === "true";
    reveal.setAttribute("aria-label", shown ? "Hide password" : "Show password");
    reveal.replaceChildren(eye(shown));
  };
  reveal.setAttribute("aria-pressed", "false");
  reveal.addEventListener("click", syncToggle);
  syncToggle();
  passwordWrap.append(reveal);
  passwordGroup.append(passwordLabel, passwordWrap);

  submit.classList.add("primary", "login-submit");
  forgot.classList.add("login-forgot");
  if (message) message.classList.add("login-message");
  form.replaceChildren(emailGroup, passwordGroup, forgot, submit);
  if (message) form.append(message);

  const footer = document.createElement("div");
  footer.className = "login-footer";
  for (const link of [...card.querySelectorAll(":scope > a")]) {
    if (/back to public website/i.test(link.textContent)) {
      link.classList.add("login-back");
      const arrow = document.createElement("span");
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "←";
      link.prepend(arrow);
    }
    footer.append(link);
  }
  if (footer.childElementCount) card.append(footer);
  if (eyebrow && title && intro) {
    card.insertBefore(eyebrow, form);
    card.insertBefore(title, form);
    card.insertBefore(intro, form);
  }
  wrap.insertBefore(makeBackground(), card);
  wrap.append(makeMotionControl(wrap));
}

const app = document.querySelector("#app");
if (app) {
  const observer = new MutationObserver(() => {
    const wrap = app.querySelector("main.login-wrap");
    if (wrap) { enhanceLogin(wrap); if (wrap.dataset.loginEnhanced === "true") observer.disconnect(); }
  });
  observer.observe(app, { childList: true, subtree: true });
  const wrap = app.querySelector("main.login-wrap");
  if (wrap) enhanceLogin(wrap);
}
