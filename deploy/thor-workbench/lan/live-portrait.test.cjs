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

test("eyelids follow local lighting without carrying hair or iris pixels onto skin", () => {
  const rgba = new Uint8ClampedArray(96 * 96 * 4);
  const offset = (x, y) => 4 * (96 * y + x);
  for (let y = 0; y < 96; y++) {
    for (let x = 0; x < 96; x++) {
      const eye = y >= 30 && y < 62;
      rgba.set(eye || x === 48 ? [20, 15, 36, 255] : [165 + x, 115 + y, 128, 255], offset(x, y));
    }
  }
  const ink = context.cageShadeLid(rgba, "#daa080", false);
  assert.equal(ink, "rgb(25 17 34)");
  assert.ok(rgba[offset(30, 48)] < rgba[offset(66, 48)] - 15);
  assert.ok(rgba[offset(48, 35) + 1] < rgba[offset(48, 60) + 1]);
  assert.ok(rgba[offset(48, 48)] > 200);
  assert.equal(rgba[offset(48, 48) + 3], 255);
  assert.equal(rgba[offset(48, 6) + 3], 0);
  assert.equal(rgba[offset(90, 48) + 3], 0);
  assert.ok(rgba[offset(84, 48) + 3] > 0 && rgba[offset(84, 48) + 3] < 255);
});

test("a blink keeps the cheek clear and respects dark hair at the temple", () => {
  const pixel = (x, y) => 4 * (96 * y + x);
  const tile = new Uint8ClampedArray(96 * 96 * 4);
  for (let y = 0; y < 96; y++) {
    for (let x = 0; x < 96; x++) {
      tile.set(x < 16 ? [30, 14, 20, 255] : [220, 160, 128, 255], pixel(x, y));
    }
  }
  context.cageShadeLid(tile, "#dca080", false);
  const opacity = (x, y) => tile[pixel(x, y) + 3];
  assert.ok(opacity(14, 47) < 65);
  assert.equal(opacity(48, 47), 255);
  assert.equal(opacity(48, 75), 0);
  assert.equal(opacity(22, 22), 0);
  assert.equal(opacity(18, 70), 0);
});

test("upper lid follows the painted lash height and ignores isolated dark strands", () => {
  const tile = new Uint8ClampedArray(96 * 96 * 4);
  const height = row => {
    tile.fill(255);
    for (let x = 30; x <= 65; x++) {
      tile.set([36, 27, 40, 255], (row * 96 + x) * 4);
    }
    for (let y = 20; y < 60; y++) tile.set([0, 0, 0, 255], (y * 96 + 44) * 4);
    return context.cageLashHeight(tile);
  };
  assert.equal(height(34), -40);
  assert.equal(height(38), -24);
  assert.equal(height(30), -56);
  assert.equal(height(44), -21);
});

test("the whole lid layer fades once, including the shared two-eye canvas", () => {
  const calls = [];
  const ctx = {
    canvas: { width: 740, height: 480 },
    save() { calls.push("save"); },
    resetTransform() { calls.push("reset"); },
    fillRect(...args) { calls.push([this.globalCompositeOperation, this.globalAlpha, ...args]); },
    restore() { calls.push("restore"); },
  };
  context.cageFadeLids(ctx, .07);
  assert.deepEqual(calls, ["save", "reset", ["destination-in", .5, 0, 0, 740, 480], "restore"]);
  calls.length = 0;
  for (const value of [.14, .5, 1]) context.cageFadeLids(ctx, value);
  assert.equal(calls.length, 0);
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
