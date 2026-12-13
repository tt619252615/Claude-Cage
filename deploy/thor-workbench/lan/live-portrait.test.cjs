const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const source = ["scene-rigs.js", "scene-expressions.js", "live-portrait.js"]
  .map(file => fs.readFileSync(__dirname + "/" + file, "utf8")).join("\n");
const context = {};
vm.runInNewContext(source + "\nthis.poses = cagePortraitPoses; this.rigs = cageSceneRigs; this.expressions = cageExpressions", context);

test("every illustration has exactly one motion style and off stays static", () => {
  const catalog = [...require("./herdr-presets.json"), ...require("./scene-library.json")];
  const live = catalog.filter(item => context.poses[item.id]);
  assert.deepEqual(live.map(item => item.id), ["herdr-window", "herdr-night", "herdr-orchid", "herdr-zeppelin", "herdr-nocturne", "herdr-snowhare"]);
  for (const { id } of catalog) {
    assert.equal(context.cageLivePortrait(null, id, "off"), undefined);
    assert.notEqual(!!context.poses[id], !!context.expressions[id], id);
  }
  assert.equal(Object.keys(context.expressions).length, 118);
  assert.equal(context.cageLivePortrait(null, "codex", "soft"), undefined);
});

test("illustrated eyes and accessories stay within their original painting", () => {
  for (const [id, [pin, ...eyes]] of Object.entries(context.expressions)) {
    assert.ok(eyes.length === 1 || eyes.length === 2, id);
    for (const [x, y] of [pin, ...eyes]) {
      assert.ok(x > 0 && x < 1672 && y > 0 && y < 941, id);
    }
    for (const [, , radius, skin] of eyes) {
      assert.ok(radius > 6 && radius < 50, id);
      assert.match(skin, /^#[0-9a-f]{6}$/);
    }
    if (eyes.length === 2) assert.ok(eyes[1][0] > eyes[0][0], id);
  }
});

test("every moving silhouette contains all visible eyes on the right half of the artboard", () => {
  assert.deepEqual(Object.keys(context.rigs).sort(), Object.keys(context.expressions).sort());
  for (const [id, [cx, eyeLine, size, points]] of Object.entries(context.rigs)) {
    assert.ok(cx >= 836 && cx <= 1672 && eyeLine > 0 && eyeLine < 941 && size > 0, id);
    assert.ok(points.length >= 6 && points.length % 2 === 0, id);
    for (const [x, y] of context.expressions[id].slice(1)) {
      let inside = false;
      for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const a = points[j], b = points[j + 1], c = points[i], d = points[i + 1];
        assert.ok(a >= 836 && a <= 1672 && b >= 0 && b <= 941, id);
        if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) inside = !inside;
      }
      assert.ok(inside, id);
    }
  }
});

test("gaze is centered at rest, bounded and scaled for every face angle", () => {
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
    assert.equal(pose.lids.length, pose.eyes.length);
    for (const [x, y] of pose.lids) {
      assert.ok(x - 64 >= 340 && x + 64 <= 710);
      assert.ok(y - 52 >= 200 && y + 52 <= 440);
    }
    for (const [, x, y, r] of pose.eyes) {
      assert.ok(x - 2*r > 340 && x + 2*r < 710);
      assert.ok(y - r > 200 && y + r < 440);
    }
  }
});

test("eyelids close smoothly, briefly meet and open more slowly", () => {
  const progress = context.cageBlinkProgress;
  assert.equal(progress(-1), 0);
  assert.equal(progress(0), 0);
  assert.equal(progress(105), 1);
  assert.equal(progress(133), 1);
  assert.equal(progress(320), 0);
  assert.equal(progress(500), 0);
  assert.ok(progress(50) > 1 - progress(183));
  for (let ms = 1; ms <= 320; ms++) {
    const step = progress(ms) - progress(ms - 1);
    assert.ok(ms <= 105 ? step >= 0 : step <= 0);
    assert.ok(Math.abs(step) < .016);
  }
});

test("every gesture has a distinct choreography and returns to neutral", () => {
  const poses = new Set();
  const { cageGesture } = context;
  const neutral = cageGesture("", 0);
  for (const name of ["listen", "read", "sky", "rest", "nod"]) {
    const frames = [];
    for (let ms = 0; ms <= 3200; ms += 10) {
      const pose = cageGesture(name, ms);
      for (const value of Object.values(pose)) assert.ok(Math.abs(value) <= 1, name);
      frames.push(pose);
    }
    for (const key of Object.keys(neutral)) {
      assert.equal(Math.abs(frames[0][key]), 0);
      assert.equal(Math.abs(frames.at(-1)[key]), 0);
    }
    assert.ok(frames.some(f => Math.abs(f.dip) > .25 && Math.abs(f.lean) > .1), name);
    poses.add(JSON.stringify(frames));
  }
  assert.equal(poses.size, 5);
  const firstLook = cageGesture("listen", 120);
  assert.ok(firstLook.x < -.4 && Math.abs(firstLook.roll) === 0);
  assert.ok(cageGesture("read", 320).x < 0 && cageGesture("read", 1150).x > 0);
  assert.ok(cageGesture("read", 1470).x < 0);
  assert.ok(cageGesture("sky", 1400).dip < 0);
});

test("rest closes after the downward glance and opens as the chin rises", () => {
  const closed = context.cageRestProgress;
  const rest = ms => context.cageGesture("rest", ms);
  assert.ok(rest(150).y > 0);
  assert.equal(closed(150), 0);
  assert.ok(closed(270) > .45 && closed(270) < .55);
  for (let ms = 390; ms <= 2070; ms += 10) assert.equal(closed(ms), 1);
  assert.ok(rest(2070).dip < rest(1400).dip);
  assert.equal(rest(2070).y, 0);
  assert.ok(closed(2200) > 0 && closed(2200) < 1);
  assert.equal(closed(2360), 0);
  assert.ok(rest(2360).dip > 0);
  assert.equal(rest(3150).dip, 0);
});
