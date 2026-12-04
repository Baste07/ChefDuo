import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { revealDashboardContent } from "../admin/dashboard-reveal.js";

class FakeItem {
  constructor(className = "") {
    this.classList = { contains: name => className.split(/\s+/).includes(name) };
    this.children = [];
    this.animations = [];
  }
  animate(keyframes, options) {
    const animation = { keyframes, options, cancelCalled: false, cancel() { this.cancelCalled = true; }, addEventListener(name, callback) { if (name === "finish") this.onfinish = callback; } };
    this.animations.push(animation);
    return animation;
  }
}

function makeOverview() {
  const heading = new FakeItem("heading");
  const reminder = new FakeItem("staging-reminder");
  const metrics = new FakeItem("metrics");
  metrics.children = Array.from({ length: 4 }, () => new FakeItem("metric"));
  const updates = new FakeItem("menu-updates");
  const panels = new FakeItem("two");
  panels.children = [new FakeItem("panel"), new FakeItem("panel")];
  return { overview: { children: [heading, reminder, metrics, updates, panels] }, heading, reminder, metrics, updates, panels };
}

test("dashboard reveal starts with heading and staggers ready sections and cards", () => {
  const { overview, heading, reminder, metrics, updates, panels } = makeOverview();
  assert.equal(revealDashboardContent(overview, { reducedMotion: false }), true);
  assert.equal(heading.animations[0].options.delay, 0);
  assert.equal(reminder.animations[0].options.delay, 55);
  assert.deepEqual(metrics.children.map(card => card.animations[0].options.delay), [110, 160, 210, 260]);
  assert.equal(updates.animations[0].options.delay, 165);
  assert.deepEqual(panels.children.map(panel => panel.animations[0].options.delay), [220, 270]);
  for (const item of [heading, reminder, ...metrics.children, updates, ...panels.children]) {
    const [from, to] = item.animations[0].keyframes;
    assert.equal(item.animations[0].options.duration, 360);
    assert.equal(from.opacity, 0);
    assert.equal(from.transform, "translateY(8px)");
    assert.equal(to.opacity, 1);
    assert.equal(to.transform, "translateY(0)");
    assert.equal(item.inert, true);
    item.animations[0].onfinish();
    assert.equal(item.animations[0].cancelCalled, true);
    assert.equal(item.inert, false);
  }
});

test("reduced motion skips dashboard movement and stagger", () => {
  const { overview, heading, metrics, panels } = makeOverview();
  assert.equal(revealDashboardContent(overview, { reducedMotion: true }), false);
  assert.equal(heading.animations.length, 0);
  assert.ok(metrics.children.every(card => card.animations.length === 0));
  assert.ok(panels.children.every(panel => panel.animations.length === 0));
});

test("dashboard reveal does not run until the existing Overview readiness gate completes", async () => {
  const source = await readFile(new URL("../admin/app.js", import.meta.url), "utf8");
  const ready = source.indexOf("await publicationStatusView.ready");
  const finalize = source.indexOf("const revealOverview=currentRoute===\"\"&&dashboardLoading.isVisible()");
  const mounted = source.indexOf("main.replaceChildren(stage)", finalize);
  const reveal = source.indexOf("revealDashboardContent(stage)", mounted);
  const complete = source.indexOf("dashboardLoading.complete()", reveal);
  assert.ok(ready >= 0 && ready < finalize);
  assert.ok(finalize < mounted && mounted < reveal && reveal < complete);
  assert.match(source.slice(finalize, complete), /if\(revealOverview\)revealDashboardContent\(stage\)/);
});
