const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const script = "(" + fs.readFileSync(__dirname + "/terminal-font.js", "utf8") + ")";
const night = { preset: "herdr-night", fonts: { ui: "My UI", code: "" } };

function provider(load) {
  const font = vm.runInNewContext(script, { document: { fonts: { load } } });
  let ready = false, cleanup;
  const react = {
    useState: () => [ready, value => { ready = value; }],
    useMemo: render => render(),
    useEffect: effect => { cleanup = effect(); },
  };
  return theme => {
    cleanup?.();
    return font(react, theme);
  };
}

test("wait for the font, preserve saved preferences and honor explicit code fonts", async () => {
  let loads = 0;
  const render = provider(async () => { loads++; return [{}]; });
  const custom = { ...night, fonts: { code: "Menlo" } };
  const plain = { ...night, preset: "codex" };
  assert.equal(render(plain), plain);
  assert.equal(render(custom), custom);
  assert.equal(loads, 0);
  assert.equal(render(night), night);
  await Promise.resolve();
  const resolved = render(night);
  assert.match(resolved.fonts.code, /Cage Cascadia Mono/);
  assert.equal(resolved.fonts.ui, "My UI");
  assert.equal(night.fonts.code, "");
  assert.equal(render(custom), custom);
  assert.equal(render(plain), plain);
  assert.equal(loads, 1);
});

test("a failed or stale load does not replace the system font", async () => {
  for (const load of [async () => [], async () => { throw Error("offline"); }]) {
    const render = provider(load);
    render(night);
    await Promise.resolve();
    assert.equal(render(night), night);
  }
  const render = provider(async () => [{}]);
  render(night);
  render({ ...night, preset: "codex" });
  await Promise.resolve();
  assert.equal(render(night), night);
});
