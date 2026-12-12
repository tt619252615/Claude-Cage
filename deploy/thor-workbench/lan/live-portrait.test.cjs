const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(__dirname + "/live-portrait.js", "utf8");
const context = {};
vm.runInNewContext(source + "\nthis.poses = cagePortraitPoses", context);

test("only the two layered scenes create a portrait and off stays static", () => {
  const catalog = [...require("./herdr-presets.json"), ...require("./scene-library.json")];
  const live = catalog.filter(item => context.poses[item.id]);
  assert.deepEqual(live.map(item => item.id), ["herdr-window", "herdr-night"]);
  for (const { id } of catalog) {
    assert.equal(context.cageLivePortrait(null, id, "off"), undefined);
    if (!context.poses[id]) assert.equal(context.cageLivePortrait(null, id, "soft"), undefined);
  }
});

test("gaze is centered at rest, bounded and scaled for both face angles", () => {
  for (const pose of Object.values(context.poses)) {
    const gaze = (x, y, full = true) => context.cageGaze(pose, x, y, full);
    assert.equal(gaze(0, 0).x, 0);
    assert.equal(gaze(0, 0).y, 0);
    assert.ok(gaze(-1, 0).x < 0 && gaze(1, 0).x > 0);
    assert.ok(gaze(0, -1).y < 0 && gaze(0, 1).y > 0);
    assert.ok(gaze(.5, 0, false).x < gaze(.5, 0).x);
    for (const x of [-100, -.6, .1, 100]) {
      for (const y of [-100, -.4, .2, 100]) {
        const target = gaze(x, y);
        assert.ok(Math.abs(target.x) <= 1 && Math.abs(target.y) <= 1);
      }
    }
    for (const [, x, y, r] of pose.eyes) {
      assert.ok(x - 2*r > 380 && x + 2*r < 620);
      assert.ok(y - r > 250 && y + r < 410);
    }
  }
});
