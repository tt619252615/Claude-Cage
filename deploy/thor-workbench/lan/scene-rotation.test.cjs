const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const source = ["live-portrait.js", "scene-gallery.js", "scene-rotation.js"]
  .map(file => fs.readFileSync(__dirname + "/" + file, "utf8")).join("\n");
const scenes = [...require("./herdr-presets.json"), ...require("./scene-library.json")];
const options = { enabled: true, minutes: 5, scope: "role" };

function setup() {
  const store = new Map();
  const window = new EventTarget();
  const document = Object.assign(new EventTarget(), {
    hidden: false, hasFocus: () => !document.hidden, querySelector: () => null,
  });
  let tick, now = 0;
  const context = {
    window, document, performance: { now: () => now },
    localStorage: { getItem: k => store.get(k), setItem: (k,v) => store.set(k,v) },
    setInterval(fn) { tick = fn; }, clearInterval() { tick = undefined; },
  };
  vm.runInNewContext(source, context);
  return {
    ...context, store, clock(ms) { now += ms; tick?.(); },
    mount(user = "a", id = "herdr-gpt") {
      const session = context.createSceneRotation(scenes, user);
      session.detach = session.attach(id, () => {});
      return session;
    },
  };
}

test("rotation stays in the requested character and exhausts each pool without repeats", () => {
  for (const [scope, start, size] of [["role", "herdr-gpt", 20], ["role", "herdr-orchid", 24], ["all", "herdr-gpt", 124]]) {
    const session = setup().mount("a", start);
    session.configure({ ...options, scope });
    const seen = new Set([session.current]);
    for (let i = 1; i < size; i++) {
      session.advance(300000);
      if (scope === "role") {
        const character = id => scenes.find(scene => scene.id === id).companion;
        assert.equal(character(session.current), character(start));
      }
      assert.ok(!seen.has(session.current));
      seen.add(session.current);
    }
    const last = session.current;
    session.advance(300000);
    assert.notEqual(session.current, last);
  }
});

test("progress resumes for the same user, manual changes reset it, and disabling restores the saved theme", () => {
  const env = setup();
  const first = env.mount();
  assert.equal(first.config.enabled, false);
  first.configure(options);
  first.advance(280000);
  first.detach();
  const second = env.mount();
  assert.equal(env.mount("b").config.enabled, false);
  second.advance(20000);
  assert.notEqual(second.current, "herdr-gpt");
  second.configure(options, "herdr-snow");
  second.advance(300000);
  assert.equal(scenes.find(x => x.id === second.current).companion, undefined);
  second.configure({ ...options, enabled: false });
  second.advance(300000);
  assert.equal(second.current, "herdr-snow");
  second.detach();
  assert.equal(env.mount("a", "herdr-snow").config.enabled, false);
});

test("reading terminal output without input counts for the whole interval", () => {
  const env = setup();
  const session = env.mount();
  session.configure(options);
  const stop = env.trackSceneTime(session);
  for (let i = 0; i < 299; i++) env.clock(1000);
  assert.equal(session.current, "herdr-gpt");
  assert.equal(session.remainingSeconds, 1);
  env.clock(1000);
  assert.notEqual(session.current, "herdr-gpt");
  assert.equal(session.remainingSeconds, 300);
  stop();
  session.detach();
});

test("blur, background, gallery and suspended intervals pause the countdown", () => {
  const env = setup();
  const session = env.mount();
  session.configure(options);
  const stop = env.trackSceneTime(session);
  const seconds = count => { for (let i = 0; i < count; i++) env.clock(1000); };
  seconds(180);
  env.document.hasFocus = () => false;
  env.window.dispatchEvent(new Event("blur"));
  seconds(600);
  env.document.hasFocus = () => true;
  env.window.dispatchEvent(new Event("focus"));
  env.document.hidden = true;
  env.document.dispatchEvent(new Event("visibilitychange"));
  seconds(600);
  env.document.hidden = false;
  env.document.dispatchEvent(new Event("visibilitychange"));
  env.clock(600000);
  env.document.querySelector = () => ({});
  seconds(65);
  env.document.querySelector = () => null;
  seconds(119);
  assert.equal(session.current, "herdr-gpt");
  seconds(1);
  assert.notEqual(session.current, "herdr-gpt");
  stop();
  env.clock(5000);
  assert.equal(session.remainingSeconds, 300);
  session.detach();
});

test("storage sync applies another tab's preference, corrupt data is ignored", () => {
  const env = setup(), a = env.mount(), b = env.mount();
  a.configure(options);
  const key = [...env.store.keys()][0];
  const sync = () => env.window.dispatchEvent(Object.assign(new Event("storage"), { key }));
  sync();
  assert.equal(b.config.enabled, true);
  env.store.set(key, "bad data");
  sync();
  assert.equal(b.config.enabled, false);
});

test("shuffle and rotation prefer a new style and tone while alternatives remain", () => {
  const { pickContrastingScene } = setup();
  for (const scene of scenes) {
    const pool = scenes.filter(item => item.companion === scene.companion && item !== scene);
    const next = pickContrastingScene(pool, scene);
    assert.notEqual(next.artStyle, scene.artStyle);
    assert.notEqual(next.tone, scene.tone);
  }
  assert.equal(pickContrastingScene([scenes[0]], scenes[1]), scenes[0]);
});

test("motion and exclusions survive reload without restarting the countdown", () => {
  const env = setup();
  const a = env.mount();
  a.configure(options);
  a.advance(299000);
  const skipped = scenes.filter(item => item.companion === "GPT" && item.id !== "herdr-gpt-fern").map(item => item.id);
  a.configure({ ...a.config, skipped, motion: "off" });
  a.detach();
  const b = env.mount();
  assert.equal(b.config.motion, "off");
  assert.equal(b.config.skipped.length, 19);
  b.advance(1000);
  assert.equal(b.current, "herdr-gpt-fern");
  b.advance(300000);
  assert.equal(b.current, "herdr-gpt-fern");
  b.configure({ ...b.config, skipped: [] });
  b.advance(300000);
  assert.notEqual(b.current, "herdr-gpt-fern");
  assert.equal(env.mount("b").config.motion, "soft");
});

test("gesture choices follow the user across rotation, reload and tabs, even with motion off", () => {
  const env = setup(), a = env.mount(), tab = env.mount();
  a.configure(options);
  a.advance(299000);
  a.configure({ ...a.config, disabledActions: ["rest", "nod"], motion: "off" });
  a.advance(1000);
  assert.notEqual(a.current, "herdr-gpt");
  const key = [...env.store.keys()][0];
  env.window.dispatchEvent(Object.assign(new Event("storage"), { key }));
  assert.equal(tab.config.disabledActions.join(), "rest,nod");
  assert.equal(env.mount().config.disabledActions.join(), "rest,nod");
  assert.equal(env.mount("b").config.disabledActions.length, 0);
  for (const [value, expected] of [[undefined, ""], ["rest", ""], [["rest", "invalid", "rest"], "rest"]]) {
    env.store.set(key, JSON.stringify({ ...options, disabledActions: value }));
    assert.equal(env.mount().config.disabledActions.join(), expected);
  }
});
