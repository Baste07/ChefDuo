import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { createDashboardLoadingScreen, DASHBOARD_LOADING_FLAG } from "../admin/dashboard-loading.js";

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.attributes = {};
    this.listeners = new Map();
    this.className = "";
    this.classNames = new Set();
    this.classList = {
      add: (...names) => names.forEach(name => this.classNames.add(name)),
      remove: (...names) => names.forEach(name => this.classNames.delete(name)),
      contains: name => this.classNames.has(name)
    };
  }
  append(...nodes) { for (const node of nodes) { node.parentElement = this; this.children.push(node); } }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(name, callback) { this.listeners.set(name, callback); }
  dispatch(name, event) { this.listeners.get(name)?.(event); }
  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter(child => child !== this);
    this.parentElement = null;
  }
  get isConnected() { return Boolean(this.parentElement); }
}

function fixture({ reducedMotion = false } = {}) {
  const documentRef = {
    createElement: name => new FakeElement(name),
    body: new FakeElement("body"),
    querySelector: selector => selector === ".dashboard-loading" ? documentRef.body.children.find(child => child.className === "dashboard-loading") ?? null : null
  };
  const values = new Map();
  const storageRef = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
  const loader = createDashboardLoadingScreen({ documentRef, storageRef, prefersReducedMotion: () => reducedMotion });
  return { loader, documentRef, values, storageRef };
}

test("begin records a one-use redirect marker and builds the existing chili plus three dots", () => {
  const { loader, documentRef, values } = fixture();
  loader.begin();
  assert.equal(values.get(DASHBOARD_LOADING_FLAG), "1");
  assert.equal(documentRef.body.children.length, 1);
  const [screen] = documentRef.body.children;
  const scene = screen.children[0];
  assert.equal(screen.attributes.role, "status");
  assert.equal(screen.attributes["aria-live"], "polite");
  assert.equal(scene.children[0].src, "/assets/login-ingredients/chili.webp");
  assert.equal(scene.children.filter(child => child.className.includes("dashboard-loading__dot")).length, 3);
  loader.begin();
  assert.equal(documentRef.body.children.length, 1);
});

test("resume consumes the marker and continues the same loading screen after navigation", () => {
  const { loader, documentRef, values } = fixture();
  values.set(DASHBOARD_LOADING_FLAG, "1");
  assert.equal(loader.resume(), true);
  assert.equal(values.has(DASHBOARD_LOADING_FLAG), false);
  assert.equal(documentRef.body.children.length, 1);
  assert.equal(loader.resume(), false);
});

test("early dashboard bootstrap reveals the chili only for a successful-login handoff and the app adopts it", async () => {
  const bootstrap = await readFile(new URL("../admin/dashboard-loading-bootstrap.js", import.meta.url), "utf8");
  const { loader, documentRef, values, storageRef } = fixture();
  values.set(DASHBOARD_LOADING_FLAG, "1");
  runInNewContext(bootstrap, { document: documentRef, sessionStorage: storageRef });
  assert.equal(documentRef.body.children.length, 1);
  const earlyScreen = documentRef.body.children[0];
  assert.equal(earlyScreen.className, "dashboard-loading");
  assert.equal(earlyScreen.children[0].children[0].src, "/assets/login-ingredients/chili.webp");
  assert.equal(loader.resume(), true);
  assert.equal(documentRef.body.children.length, 1);
  assert.equal(documentRef.body.children[0], earlyScreen);
});

test("early dashboard bootstrap leaves ordinary and failed-login page loads clear", async () => {
  const bootstrap = await readFile(new URL("../admin/dashboard-loading-bootstrap.js", import.meta.url), "utf8");
  const { documentRef, storageRef } = fixture();
  runInNewContext(bootstrap, { document: documentRef, sessionStorage: storageRef });
  assert.equal(documentRef.body.children.length, 0);
});

test("completion fades only when the dashboard signals readiness", () => {
  const { loader, documentRef } = fixture();
  loader.show();
  const [screen] = documentRef.body.children;
  assert.equal(loader.isVisible(), true);
  loader.complete();
  assert.equal(loader.isVisible(), true);
  assert.equal(screen.classList.contains("is-leaving"), true);
  assert.equal(documentRef.body.children.length, 1);
  screen.dispatch("transitionend", { target: screen, propertyName: "opacity" });
  assert.equal(documentRef.body.children.length, 0);
  assert.equal(loader.isVisible(), false);
});

test("reduced motion removes the screen without a fade transition", () => {
  const { loader, documentRef } = fixture({ reducedMotion: true });
  loader.show();
  loader.complete();
  assert.equal(documentRef.body.children.length, 0);
});

test("dismiss clears a pending marker and removes the screen immediately on auth failure", () => {
  const { loader, documentRef, values } = fixture();
  loader.begin();
  loader.dismiss();
  assert.equal(values.has(DASHBOARD_LOADING_FLAG), false);
  assert.equal(documentRef.body.children.length, 0);
});

test("login starts the loader only after authorization and the dashboard waits for its async status check", async () => {
  const source = await readFile(new URL("../admin/app.js", import.meta.url), "utf8");
  const login = source.slice(source.indexOf("async function login()"), source.indexOf("async function", source.indexOf("async function login()") + 1));
  assert.ok(login.indexOf("user = await authorize(client)") < login.indexOf("dashboardLoading.begin()"));
  assert.ok(login.indexOf("dashboardLoading.begin()") < login.indexOf("location.href = href(\"\")"));

  const dashboard = source.slice(source.indexOf("async function dashboard(main)"), source.indexOf("function categoryOf", source.indexOf("async function dashboard(main)")));
  assert.ok(dashboard.indexOf("main.append(publicationStatusView.element)") < dashboard.indexOf("await publicationStatusView.ready"));
  assert.match(source, /if\(currentRoute===""\)\{if\(revealOverview\)revealDashboardContent\(stage\);dashboardLoading\.complete\(\);\}/);

  const rootHtml = await readFile(new URL("../admin/index.html", import.meta.url), "utf8");
  assert.doesNotMatch(rootHtml, /Opening Menu Studio/);
  assert.ok(rootHtml.indexOf("dashboard-loading-bootstrap.js") < rootHtml.indexOf("../assets/app.js"));
  const buildWrapper = await readFile(new URL("../tools/build-admin.mjs", import.meta.url), "utf8");
  assert.match(buildWrapper, /cp\('admin\/dashboard-loading-bootstrap\.js',dir\+'\/assets\/dashboard-loading-bootstrap\.js'\)/);
});
