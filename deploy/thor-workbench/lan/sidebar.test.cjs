const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

function render(localStorage) {
  const sidebar = vm.runInNewContext("(" + fs.readFileSync(__dirname + "/sidebar.js", "utf8") + ")", { localStorage });
  return sidebar({ useState: init => [init(), () => {}] }, (_, props) => props);
}

test("history never displaces a terminal and hiding it preserves the source rows", () => {
  let value;
  const storage = { getItem: () => value, setItem: (_, next) => { value = next; } };
  const history = { historySession: {}, title: "<command-name>/clear</command-name>" };
  const terminal = { id: "shell" };
  const claude = { id: "live", cli_session_id: "active" };
  const rows = [history, { historySession: {}, title: "notes" }, terminal, claude];
  const initial = render(storage);
  assert.equal(initial.toggle["aria-pressed"], false);
  const hidden = initial.projectRows(rows, false, 1);
  assert.deepEqual([...hidden.visible], [terminal, claude]);
  assert.equal(hidden.more, false);
  initial.toggle.onClick();
  const shown = render(storage);
  const preview = shown.projectRows(rows, false, 1);
  assert.equal(preview.more, true);
  assert.equal(preview.visible[0].title, "/clear");
  assert.equal(preview.visible[0].historySession, history.historySession);
  assert.equal(history.title, "<command-name>/clear</command-name>");
  assert.deepEqual([...preview.visible.slice(1)], [terminal, claude]);
  assert.equal(shown.projectRows(rows, true, 1).visible.length, 4);
  shown.toggle.onClick();
  assert.equal(render(storage).toggle["aria-pressed"], false);
});

test("unavailable storage leaves the toggle usable", () => {
  const denied = () => { throw Error("disabled"); };
  const sidebar = render({ getItem: denied, setItem: denied });
  assert.equal(sidebar.toggle["aria-pressed"], false);
  sidebar.toggle.onClick();
});

test("folder navigation moves focus only, leaving menu and terminal keys alone", () => {
  const { navigateProjects } = render({ getItem: () => null });
  let focused = 0;
  const folders = [0, 1, 2].map(id => ({
    matches: selector => selector === ".project-disclosure",
    focus: () => { focused = id; },
  }));
  function press(key, extra) {
    let handled = false;
    navigateProjects({ key, target: folders[focused], currentTarget: { querySelectorAll: () => folders },
      preventDefault: () => { handled = true; }, ...extra });
    return handled;
  }
  assert.equal(press("ArrowDown"), true);
  assert.equal(focused, 1);
  press("End");
  press("ArrowDown");
  assert.equal(focused, 2);
  press("ArrowUp");
  assert.equal(focused, 1);
  press("Home");
  assert.equal(focused, 0);
  assert.equal(press("Enter"), false);
  assert.equal(press("ArrowDown", { ctrlKey: true }), false);
  assert.equal(press("ArrowDown", { target: { matches: () => false } }), false);
  assert.equal(focused, 0);
});
