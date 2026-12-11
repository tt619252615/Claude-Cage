const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function setup() {
  const state = new WeakMap();
  class NativeSocket extends EventTarget {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;

    constructor(url, protocols) {
      super();
      state.set(this, { url, protocols, sent: [], listeners: [] });
    }
    get url() { return state.get(this).url; }
    get readyState() { return NativeSocket.OPEN; }
    get protocol() { return "binary"; }
    get binaryType() { return state.get(this).binaryType || "blob"; }
    set binaryType(value) { state.get(this).binaryType = value; }
    get onerror() { return null; }
    get onmessage() { return null; }
    get onopen() { return null; }
    send(data) { state.get(this).sent.push(data); }
    close() {}
    addEventListener(name, listener) {
      state.get(this).listeners.push(name);
      super.addEventListener(name, listener);
    }
  }

  const textarea = {};
  let terminalQueries = 0;
  const context = {
    window: { WebSocket: NativeSocket },
    document: {
      readyState: "loading",
      addEventListener() {},
      querySelectorAll() { terminalQueries++; return [textarea]; },
    },
    URL, WeakMap, ArrayBuffer, TextDecoder,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "translation-panel.js"), "utf8"), context);
  return { Socket: context.window.WebSocket, NativeSocket, state, queries: () => terminalQueries };
}

test("noVNC can inspect every required member on a native socket", () => {
  const { Socket, NativeSocket, state } = setup();
  const socket = new Socket("wss://cage.invalid/api/vnc", ["binary"]);
  // This is the raw-channel contract used by Cage's bundled noVNC Websock.attach.
  const members = [...Object.keys(socket), ...Object.getOwnPropertyNames(Object.getPrototypeOf(socket))];
  for (const name of ["send", "close", "binaryType", "onerror", "onmessage", "onopen", "protocol", "readyState"]) {
    assert.ok(members.includes(name), `Raw channel missing property: ${name}`);
  }
  assert.equal(Object.getPrototypeOf(socket), NativeSocket.prototype);
  assert.ok(socket instanceof Socket && socket instanceof NativeSocket);
  assert.deepEqual(state.get(socket).protocols, ["binary"]);
  for (const name of ["CONNECTING", "OPEN", "CLOSING", "CLOSED"]) assert.equal(Socket[name], NativeSocket[name]);
});

test("browser and audio sockets get no terminal observers", () => {
  const { Socket, state, queries } = setup();
  for (const url of ["/api/vnc", "/api/claude-desktop/vnc", "/api/audio"]) {
    const socket = new Socket("wss://cage.invalid" + url);
    assert.deepEqual(state.get(socket).listeners, []);
    assert.deepEqual(state.get(socket).sent, []);
  }
  assert.equal(queries(), 0);
});

test("terminal mode tracking still works without sending terminal input", () => {
  const { Socket, state, queries } = setup();
  const socket = new Socket("wss://cage.invalid/api/terminals/test/stream");
  assert.deepEqual(state.get(socket).listeners, ["message", "close"]);
  assert.equal(queries(), 1);
  for (const text of ["\x1b[?20", "04h", "\x1b[?2004l"]) {
    const event = new Event("message");
    Object.defineProperty(event, "data", { value: new TextEncoder().encode(text).buffer });
    socket.dispatchEvent(event);
  }
  assert.deepEqual(state.get(socket).sent, []);
  class ChildSocket extends Socket {}
  const child = new ChildSocket("wss://cage.invalid/api/vnc");
  assert.ok(child instanceof ChildSocket && child instanceof Socket);
});
