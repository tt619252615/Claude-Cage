"use strict";
const $ = (id) => document.getElementById(id);
const keyButtons = [...document.querySelectorAll("[data-key]")];
const labels = { working: "运行中", idle: "空闲", done: "已完成", blocked: "等待操作", unknown: "终端" };
let selected = "",
  view = "raw",
  target = "",
  screen = "";
let panes = [],
  shell = false,
  shellReady = false,
  online = false,
  pending = false,
  translating = false;
let generation = 0,
  timer,
  reader,
  translation,
  lastOutput,
  lastList;
const drafts = new Map();
let size = 13;
let stateVersion = "",
  idlePolls = 0;

async function post(path, body, signal) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Herdr-Mobile": "1" },
    body: JSON.stringify(body),
    signal,
  });
  if (response.status === 401 || response.status === 423) {
    const locked = response.status === 423;
    login(
      locked
        ? "请在电脑上解锁 Cage, 再点连接工作台."
        : "在宿主机运行下方命令, 60 秒内用 Safari 打开生成的一次性链接.",
    );
    throw new Error("需要重新连接 Cage.");
  }
  const data = await response.json().catch(() => null);
  if (data?.error) throw new Error(data.error);
  if (!response.ok || !data) throw new Error("连接暂不可用, 请核对终端后重试.");
  return data;
}
function login(message) {
  stop();
  $("gallery").close();
  $("reason").textContent = message;
  $("choose").setAttribute("aria-expanded", "false");
  $("login").hidden = false;
  $("terminal").textContent = "";
  $("messages").replaceChildren();
  $("panes").replaceChildren();
  lastList = lastOutput = null;
  showPicker(false);
}
async function connect(link) {
  $("connect").disabled = true;
  try {
    if (link) {
      const token = link.includes("#") ? link.split("#").pop() : link;
      await post("/api/session", { token });
    }
    $("login").hidden = true;
    refresh();
  } catch (e) {
    login(e.message + " 请用 cage-phone 生成新链接.");
  } finally {
    $("connect").disabled = false;
  }
}
$("connect").onclick = () => {
  const link = $("ticket").value.trim();
  $("ticket").value = "";
  connect(link);
};

function notify(message = "") {
  $("notice").hidden = !message;
  $("notice").textContent = message;
}
function controls() {
  const locked = !online || !target || pending || translating || !$("picker").hidden;
  const hasText = !!($("preview").hidden ? $("draft") : $("english")).value.trim();
  $("translate").disabled = locked || !$("draft").value.trim();
  $("send").disabled = $("fill").disabled = locked || !hasText || (shell && !shellReady);
  $("send").hidden = $("translate").hidden = shell;
  $("interrupt").hidden = !shell;
  $("fill").textContent = shell ? "填入命令" : "仅填入";
  $("draft").placeholder = shell ? "填入单行命令, 核对后按 Enter" : "输入中文, 翻译后可编辑英文";
  $("send").textContent = $("preview").hidden ? "发送" : "发送英文";
  $("draft").readOnly = pending || translating || !target;
  $("composer").hidden = !target;
  $("keys").hidden = !target || view !== "raw";
  $("english").readOnly = pending;
  $("chat").disabled = pending || shell;
  $("choose").disabled = $("raw").disabled = $("close").disabled = pending;
  $("newTerminal").disabled = $("newClaude").disabled = $("newShell").disabled = pending || !online;
  for (const button of $("panes").querySelectorAll("button")) button.disabled = pending;
  $("discard").disabled = pending;
  for (const button of keyButtons)
    button.disabled = locked || view !== "raw" || (shell && !shellReady && button.id !== "interrupt");
}
function saveDraft() {
  if (!target) return;
  if (!$("draft").value && $("preview").hidden) drafts.delete(target);
  else
    drafts.set(target, {
      source: $("draft").value,
      english: $("english").value,
      preview: !$("preview").hidden,
    });
}
function changeTarget(next) {
  if (target === next) return;
  saveDraft();
  translation?.abort();
  target = next;
  const saved = drafts.get(target);
  $("draft").value = saved?.source || "";
  $("preview").hidden = !saved?.preview;
  $("english").value = saved?.english || "";
  notify();
}
function resetOutput() {
  lastOutput = null;
  $("terminal").textContent = "";
  $("messages").replaceChildren();
  $("output").scrollLeft = 0;
  $("bottom").hidden = true;
}
function showPicker(shown) {
  if (!shown) {
    $("createPanel").hidden = $("createStatus").hidden = true;
    $("newTerminal").setAttribute("aria-expanded", "false");
  }
  $("picker").hidden = !shown;
  $("choose").setAttribute("aria-expanded", String(shown));
  controls();
}
$("choose").onclick = () => showPicker(true);
$("close").onclick = () => showPicker(false);
$("newTerminal").onclick = () => {
  const panel = $("createPanel");
  panel.hidden = !panel.hidden;
  $("newTerminal").setAttribute("aria-expanded", String(!panel.hidden));
  $("createStatus").hidden = true;
};
async function createTerminal(kind) {
  if (pending || !online) return;
  pending = true;
  stop();
  const status = $("createStatus");
  status.hidden = false;
  status.textContent = "正在新建终端...";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const id = panes.some((p) => p.id === selected) ? selected : "";
    const data = await post("/api/input", { action: "create", kind, id }, controller.signal);
    if (!data.id) throw new Error("未确认新终端, 请检查窗格列表.");
    pending = false;
    choose(data.id);
    if (data.warning) notify(data.warning);
  } catch (e) {
    pending = false;
    status.textContent =
      e.name === "AbortError" || e instanceof TypeError
        ? "未确认创建结果, 请先检查列表. 不会自动重发."
        : e.message;
    refresh();
  } finally {
    clearTimeout(timeout);
  }
}
$("newClaude").onclick = () => createTerminal("claude");
$("newShell").onclick = () => createTerminal("shell");
function choose(id) {
  stop();
  changeTarget("");
  selected = id;
  shell = shellReady = false;
  screen = "";
  resetOutput();
  showPicker(false);
  setView("raw");
}
function renderList() {
  const list = JSON.stringify([selected, panes]);
  if (list === lastList) return;
  lastList = list;
  const buttons = panes.map((p) => {
    const button = document.createElement("button");
    button.className = "pane" + (selected === p.id ? " selected" : "");
    const span = document.createElement("span");
    const title = document.createElement("b");
    title.textContent = p.project;
    const sub = document.createElement("small");
    sub.textContent = p.pane + " / " + p.title;
    span.append(title, sub);
    const state = document.createElement("i");
    state.dataset.state = p.status;
    state.textContent = p.agent === "claude" ? labels[p.status] || "Claude" : "Shell";
    button.append(span, state);
    button.onclick = () => choose(p.id);
    return button;
  });
  $("panes").replaceChildren(...buttons);
  if (!buttons.length) $("panes").textContent = "暂无窗格, 可新建终端.";
}
const output = $("output");
function nearBottom() {
  return output.scrollHeight - output.clientHeight - output.scrollTop < 50;
}
function scrollDown() {
  output.scrollTop = output.scrollHeight;
  $("bottom").hidden = true;
}
$("bottom").onclick = scrollDown;
output.onscroll = () => {
  $("bottom").hidden = nearBottom();
};
function renderTerminal(text) {
  // Keep the raw text intact for selection and the original-width view.
  const parts = text.split(/(^[ \t]*[─━═]{8,}[ \t]*$|[ \t]{8,})/gm);
  $("terminal").replaceChildren(
    ...parts.map((part, index) => {
      if (index % 2 === 0) return part;
      const span = document.createElement("span");
      span.className = part.trim() ? "rule" : "gap";
      span.textContent = part;
      return span;
    }),
  );
}
function renderOutput(data) {
  const content = view === "raw" ? data.text : JSON.stringify(data.messages || []);
  if (lastOutput === content) return;
  const follow = lastOutput == null || nearBottom();
  lastOutput = content;
  if (view === "raw") {
    renderTerminal(data.text || "等待终端输出...");
  } else {
    const items = (data.messages || []).map((message) => {
      const item = document.createElement("article");
      item.className = message.role;
      const label = document.createElement("small");
      label.textContent = message.role === "user" ? "你" : "Claude";
      item.append(label, message.text);
      return item;
    });
    $("messages").replaceChildren(...items);
    if (!items.length) $("messages").textContent = "没有可显示的近期对话, 请切换到终端查看.";
  }
  if (follow) scrollDown();
}
function stop() {
  stateVersion = "";
  idlePolls = 0;
  generation++;
  clearTimeout(timer);
  reader?.abort();
  online = false;
  controls();
}
async function refresh() {
  clearTimeout(timer);
  if (document.hidden || !$("login").hidden || pending) return;
  const version = ++generation;
  reader = new AbortController();
  const timeout = setTimeout(() => reader.abort(), 12000);
  try {
    const data = await post("/api/state", { id: selected, view, version: stateVersion }, reader.signal);
    if (version !== generation) return;
    phoneThemes.sync();
    if (data.unchanged) {
      idlePolls++;
      return;
    }
    idlePolls = 0;
    stateVersion = data.version || "";
    panes = data.panes.sort((a, b) => Number(b.agent === "claude") - Number(a.agent === "claude"));
    renderList();
    const p = panes.find((p) => p.id === selected);
    online = true;
    $("createLocation").textContent =
      "在 " + (p?.project || "Cage 主目录") + " 后台新建, 保留电脑当前标签页.";
    if (!p) {
      if (!selected && panes.length) {
        choose(panes[0].id);
        return;
      }
      changeTarget("");
      resetOutput();
      $("status").textContent = selected ? "窗格已关闭" : "没有窗格";
      $("title").textContent = "Herdr";
      $("subtitle").textContent = "选择窗格";
      showPicker(true);
      return;
    }
    shell = !!data.shell;
    shellReady = !!data.shellReady;
    if (target && data.target !== target) resetOutput();
    changeTarget(data.target);
    screen = data.screen;
    $("title").textContent = p.project;
    $("subtitle").textContent = p.pane + " / " + p.title;
    $("status").dataset.state = p.status;
    $("status").textContent = shell
      ? shellReady
        ? "Shell / 就绪"
        : "Shell / 运行中"
      : target
        ? "Claude / " + (labels[p.status] || "在线")
        : "只读 / 未识别到 Claude";
    if (view === "chat" && (shell || p.status === "blocked")) {
      setView("raw");
      return;
    }
    renderOutput(data);
  } catch (e) {
    if (version !== generation) return;
    stateVersion = "";
    online = false;
    $("status").textContent = "连接中断, 正在重连...";
  } finally {
    clearTimeout(timeout);
    if (version === generation) {
      controls();
      timer = setTimeout(refresh, !online ? 3200 : idlePolls >= 3 ? 5000 : view === "raw" ? 1500 : 3500);
    }
  }
}
function setView(mode) {
  stop();
  view = mode;
  $("raw").setAttribute("aria-pressed", String(mode === "raw"));
  $("chat").setAttribute("aria-pressed", String(mode === "chat"));
  $("terminal").hidden = $("wrap").hidden = mode !== "raw";
  $("messages").hidden = mode !== "chat";
  resetOutput();
  refresh();
}
$("raw").onclick = () => setView("raw");
$("chat").onclick = () => setView("chat");
$("wrap").onclick = () => {
  const follow = nearBottom();
  $("wrap").setAttribute("aria-pressed", String($("terminal").classList.toggle("wrap")));
  output.scrollLeft = 0;
  if (follow) scrollDown();
};
function zoom(step) {
  const follow = nearBottom();
  size = Math.max(10, Math.min(23, size + step));
  output.style.setProperty("--size", size + "px");
  if (follow) scrollDown();
}
$("zoomIn").onclick = () => zoom(1);
$("zoomOut").onclick = () => zoom(-1);

$("draft").oninput = $("discard").onclick = () => {
  $("preview").hidden = true;
  $("english").value = "";
  notify();
  controls();
};
$("english").oninput = controls;
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("english").value);
    notify("已复制英文.");
  } catch {
    $("english").select();
    notify("请长按选中的英文复制.");
  }
};
$("translate").onclick = async () => {
  const forTarget = target;
  const controller = (translation = new AbortController());
  const timeout = setTimeout(() => controller.abort(), 96000);
  translating = true;
  notify("正在本机翻译...");
  controls();
  try {
    const data = await post(
      "/cage-lan/translate",
      { text: $("draft").value, target: "en" },
      controller.signal,
    );
    if (target !== forTarget || controller.signal.aborted) return;
    if (!data.translation) throw new Error("翻译未完成, 已保留草稿.");
    $("english").value = data.translation;
    $("preview").hidden = false;
    notify();
    $("english").scrollIntoView({ block: "nearest" });
  } catch (e) {
    if (target === forTarget) notify(controller.signal.aborted ? "翻译已取消或超时, 已保留草稿." : e.message);
  } finally {
    clearTimeout(timeout);
    translating = false;
    controls();
  }
};
async function input(action, key = "") {
  if (pending || !online || !target || translating) return;
  const text = action === "key" ? "" : ($("preview").hidden ? $("draft") : $("english")).value;
  pending = true;
  stop();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  notify("正在提交...");
  try {
    const data = await post(
      "/api/input",
      { id: selected, target, screen, action, text, key },
      controller.signal,
    );
    if (!data.ok) throw new Error("操作未确认.");
    if (text) {
      $("draft").value = $("english").value = "";
      $("preview").hidden = true;
      saveDraft();
    }
    notify(
      shell && action === "fill"
        ? "已填入, 核对后按 Enter 执行."
        : action === "fill"
          ? "已填入, 检查终端后按 Enter 发送."
          : action === "send"
            ? "已发送到 Claude."
            : "",
    );
    if (action === "fill" && view !== "raw") setView("raw");
  } catch (e) {
    notify(
      e.name === "AbortError" || e instanceof TypeError ? "结果未确认, 请检查终端. 不会自动重发." : e.message,
    );
  } finally {
    clearTimeout(timeout);
    pending = false;
    controls();
    refresh();
  }
}
$("fill").onclick = () => input("fill");
$("send").onclick = () => input("send");
for (const button of keyButtons) button.onclick = () => input("key", button.dataset.key);

function fit() {
  const viewport = window.visualViewport;
  const main = document.querySelector("main");
  if (viewport && viewport.scale === 1) {
    main.style.height = viewport.height + "px";
    main.style.top = viewport.offsetTop + "px";
  }
  $("bottom").style.bottom = document.querySelector("footer").offsetHeight + 8 + "px";
  if ($("bottom").hidden) scrollDown();
}
window.visualViewport?.addEventListener("resize", fit);
window.visualViewport?.addEventListener("scroll", fit);
new ResizeObserver(fit).observe(document.querySelector("footer"));
document.addEventListener("visibilitychange", () => (document.hidden ? stop() : refresh()));
window.addEventListener("online", refresh);
controls();
function openLink() {
  const link = location.hash;
  if (link) history.replaceState(null, "", "/");
  connect(link);
}
window.addEventListener("hashchange", openLink);
openLink();
