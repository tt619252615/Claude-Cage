const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function replay(text, fixedHerdr) {
  const writes = [];
  const resizes = [];
  const redraws = [];
  let onResize;
  let visible = false;
  let replayFinished = false;
  let restoreSize;
  const socket = new EventTarget();
  socket.readyState = 1;
  socket.send = message => resizes.push(JSON.parse(message).cols);
  const terminal = {
    cols: 100, rows: 32, buffer: { active: { type: "alternate" } },
    write(data, callback) { writes.push(data); callback?.(); },
  };
  const host = { get clientWidth() { return visible ? 800 : 0; }, clientHeight: 400 };
  const window = new EventTarget();
  const document = new EventTarget();
  document.visibilityState = "visible";
  const context = {
    TextDecoder, Uint8Array, WebSocket: { OPEN: 1 }, document, window,
    fetch: async (url, { method }) => { redraws.push([url, method]); },
    setTimeout: callback => { restoreSize = callback; },
    ResizeObserver: class {
      constructor(callback) { onResize = callback; }
      observe() {}
      disconnect() {}
    },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "terminal-history.js"), "utf8"), context);
  context.restoreCageTerminalHistory(terminal, new TextEncoder().encode(text).buffer,
    () => { replayFinished = true; }, host, socket, () => visible, fixedHerdr);
  assert.equal(replayFinished, true);
  const finishResize = () => {
    const callback = restoreSize;
    restoreSize = undefined;
    callback?.();
  };
  return {
    writes, resizes, redraws,
    resize(show) { visible = show; onResize?.(); finishResize(); },
    focus() { window.dispatchEvent(new Event("focus")); finishResize(); },
    close() { socket.readyState = 3; socket.dispatchEvent(new Event("close")); },
  };
}

const herdrFrame = "\x1b[?2026hspaces agents\x1b[?2026l";
const capped = text => text.padStart(512 * 1024, "x");

test("capped Herdr history restores alternate screen and redraws when visible", () => {
  const { writes, resizes, resize } = replay(capped(herdrFrame));
  assert.equal(writes[0], "\x1b[?1049h");
  resize(false);
  assert.deepEqual(resizes, []);
  resize(true);
  assert.deepEqual(resizes, [99, 100]);
});

test("complete Herdr history retains its own alternate-screen entry", () => {
  const { writes, resizes, resize } = replay("\x1b[?1049h" + herdrFrame);
  assert.equal(writes.length, 1);
  resize(true);
  assert.deepEqual(resizes, [99, 100]);
});

test("regular history and history that exits Herdr replay as-is", () => {
  for (const text of [capped("ordinary shell output"), capped(herdrFrame + "\x1b[?1049l")]) {
    const { writes, resizes, resize } = replay(text);
    assert.equal(writes.length, 1);
    resize(true);
    assert.deepEqual(resizes, []);
  }
});

test("returning to a Herdr view clears stale cells before redrawing again", () => {
  const { writes, resizes, resize, focus, close } = replay(capped(herdrFrame));
  resize(true);
  resize(false);
  focus();
  assert.deepEqual(resizes, [99, 100]);
  resize(true);
  focus();
  assert.deepEqual(resizes, [99, 100, 99, 100, 99, 100]);
  assert.equal(writes.filter(data => data === "\x1b[2J").length, 3);
  close();
  focus();
  assert.equal(resizes.length, 6);
});

test("fixed Herdr session can redraw after history loses all of its identifying text", () => {
  const { writes, resizes, redraws, resize } = replay(capped("partial frame"), "terminal");
  assert.ok(writes[0].startsWith("\x1b[?1049h"));
  resize(false);
  assert.deepEqual(redraws, []);
  resize(true);
  assert.deepEqual(redraws, [["/cage-lan/herdr-redraw/terminal", "POST"]]);
  assert.deepEqual(resizes, []);
});
