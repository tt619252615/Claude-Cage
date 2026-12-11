(() => {
  const terminals = new WeakMap();
  const OriginalWebSocket = window.WebSocket;
  let refreshControls = () => {};

  // Track only bracketed-paste mode, not terminal text or Claude requests.
  // noVNC checks the immediate prototype, so keep native WebSocket instances.
  window.WebSocket = new Proxy(OriginalWebSocket, {
    construct(target, args, newTarget) {
      const socket = Reflect.construct(target, args, newTarget);
      if (!/^\/api\/terminals\/[^/]+\/stream$/.test(new URL(socket.url).pathname)) return socket;
      const textarea = [...document.querySelectorAll(".terminal-host .xterm-helper-textarea")]
        .find(element => !terminals.has(element));
      if (!textarea) return socket;
      const state = { socket, bracketed: false, pending: "" };
      terminals.set(textarea, state);
      socket.addEventListener("message", event => {
        if (!(event.data instanceof ArrayBuffer)) return;
        const text = state.pending + new TextDecoder().decode(event.data);
        for (const match of text.matchAll(/\x1b\[\?2004([hl])/g)) state.bracketed = match[1] === "h";
        state.pending = "";
        for (let length = 1; length <= 7; length++) {
          const suffix = text.slice(-length);
          if ("\x1b[?2004".startsWith(suffix)) state.pending = suffix;
        }
        refreshControls();
      });
      socket.addEventListener("close", () => { state.bracketed = false; refreshControls(); });
      return socket;
    },
  });

  const currentTerminal = () => [...document.querySelectorAll(".terminal-host .xterm-helper-textarea")]
    .find(element => element.closest('.terminal-lane[data-focused="true"]') &&
      !element.closest("[hidden], .concealed, [aria-hidden='true']"));

  function start() {
    const make = (tag, className, text) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text) element.textContent = text;
      return element;
    };
    const root = make("aside", "cage-translation");
    root.id = "cage-web-translation";
    const toggle = make("button", "cage-translation-toggle", "翻译");
    toggle.type = "button";
    toggle.title = "打开翻译 (Alt+J 或 F8)";
    toggle.setAttribute("aria-keyshortcuts", "Alt+J F8");
    toggle.setAttribute("aria-controls", "cage-translation-panel");
    toggle.setAttribute("aria-expanded", "false");
    const panel = make("section", "cage-translation-panel");
    panel.id = "cage-translation-panel";
    panel.hidden = true;
    panel.setAttribute("aria-labelledby", "cage-translation-title");
    const heading = make("header", "cage-translation-heading");
    const title = make("strong", "", "输入翻译");
    title.id = "cage-translation-title";
    const close = make("button", "", "收起");
    close.type = "button";
    heading.append(title, close);
    const hint = make("p", "cage-translation-hint", "Alt+J 或 F8 打开草稿. Ctrl+Enter 翻译, 检查英文后再按一次填入. 请先留空终端输入框.");
    const sourceLabel = make("label", "", "中文草稿");
    sourceLabel.htmlFor = "cage-translation-source";
    const source = make("textarea");
    source.id = "cage-translation-source";
    source.maxLength = 8000;
    source.placeholder = "例如: 检查 flake.nix, 先说明原因, 不要修改文件.";
    source.spellcheck = false;
    const translate = make("button", "cage-translation-primary", "翻译成英文");
    translate.type = "button";
    const previewLabel = make("label", "", "英文预览");
    previewLabel.htmlFor = "cage-translation-preview";
    const preview = make("textarea");
    preview.id = "cage-translation-preview";
    preview.placeholder = "英文会显示在这里, 可以检查和修改.";
    preview.spellcheck = false;
    const actions = make("div", "cage-translation-actions");
    const fill = make("button", "cage-translation-primary", "填入当前终端");
    const copy = make("button", "", "复制英文");
    fill.type = copy.type = "button";
    actions.append(fill, copy);
    const status = make("p", "cage-translation-status", "填入后仍需在 Claude 中按 Enter 发送.");
    status.setAttribute("role", "status");
    panel.append(heading, hint, sourceLabel, source, translate, previewLabel, preview, actions, status);
    root.append(panel, toggle);
    document.body.append(root);

    let busy = false;
    let translatedTarget = null;
    let translatedSocket = null;
    let lastFilled = null;
    let controller = null;
    const setStatus = (text, error = false) => {
      status.textContent = text;
      status.dataset.error = String(error);
    };
    const canFill = () => {
      const state = translatedTarget && terminals.get(translatedTarget);
      return translatedTarget?.isConnected && currentTerminal() === translatedTarget &&
        state?.socket === translatedSocket && state.socket.readyState === OriginalWebSocket.OPEN && state.bracketed;
    };
    refreshControls = () => {
      translate.disabled = busy || !source.value.trim();
      copy.disabled = busy || !preview.value.trim();
      fill.disabled = busy || !preview.value.trim() || !canFill() || lastFilled === preview.value;
    };
    const setOpen = open => {
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      if (open) source.focus();
      refreshControls();
    };
    toggle.addEventListener("click", () => setOpen(panel.hidden));
    close.addEventListener("click", () => setOpen(false));
    window.addEventListener("keydown", event => {
      if (event.isComposing || event.keyCode === 229) return;
      const openDraft = !event.ctrlKey && !event.metaKey && !event.shiftKey &&
        (event.altKey ? event.code === "KeyJ" || event.key.toLowerCase() === "j" : event.key === "F8");
      const advance = !panel.hidden && event.ctrlKey && !event.altKey && !event.metaKey &&
        !event.shiftKey && event.key === "Enter" && (event.target === source || event.target === preview);
      if (!openDraft && !advance) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (openDraft) {
        setOpen(true);
        if (lastFilled !== null) source.select();
      } else if (event.target === source) {
        translate.click();
      } else {
        fill.click();
      }
    }, true);
    panel.addEventListener("keydown", event => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") { event.stopPropagation(); setOpen(false); currentTerminal()?.focus(); }
    });
    document.addEventListener("focusin", refreshControls);
    document.addEventListener("pointerup", () => queueMicrotask(refreshControls));
    source.addEventListener("input", () => {
      controller?.abort();
      preview.value = "";
      translatedTarget = translatedSocket = lastFilled = null;
      refreshControls();
    });
    preview.addEventListener("input", refreshControls);
    translate.addEventListener("click", async () => {
      if (busy || !source.value.trim()) return;
      const original = source.value;
      const target = currentTerminal();
      const socket = target && terminals.get(target)?.socket;
      preview.value = "";
      translatedTarget = translatedSocket = lastFilled = null;
      busy = true;
      source.readOnly = true;
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 95_000);
      refreshControls();
      setStatus("本地翻译中...");
      try {
        const response = await fetch("/cage-lan/translate", {
          method: "POST", credentials: "same-origin", signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: original, target: "en" }),
        });
        const result = await response.json();
        if (!response.ok || result.ok !== true || typeof result.translation !== "string") {
          throw new Error(result.error || "翻译未完成, 请重试.");
        }
        if (source.value !== original) return;
        preview.value = result.translation;
        translatedTarget = target;
        translatedSocket = socket;
        if (!panel.hidden && (document.activeElement === source || document.activeElement === translate)) preview.focus();
        setStatus(canFill() ? "检查英文后可填入. 填入后按 Enter 发送." : "英文已就绪. 原终端未就绪或已切换, 可以复制后手动粘贴.");
      } catch (error) {
        setStatus(error.name === "AbortError" ? "翻译已取消或超时, 中文草稿仍保留." : error.message, true);
      } finally {
        clearTimeout(timeout);
        controller = null;
        busy = false;
        source.readOnly = false;
        refreshControls();
      }
    });
    fill.addEventListener("click", () => {
      if (!canFill() || !preview.value.trim() || lastFilled === preview.value) return;
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(preview.value)) {
        setStatus("英文包含终端控制字符, 请先删除这些字符.", true);
        return;
      }
      const data = new DataTransfer();
      data.setData("text/plain", preview.value);
      const event = new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true });
      translatedTarget.focus({ preventScroll: true });
      if (!canFill() || event.clipboardData?.getData("text/plain") !== preview.value) {
        setStatus("终端已切换, 请返回原终端或复制英文后手动粘贴.", true);
        return;
      }
      translatedTarget.dispatchEvent(event);
      if (!event.defaultPrevented) {
        setStatus("终端未接收草稿, 请复制英文后手动粘贴.", true);
        return;
      }
      lastFilled = preview.value;
      setStatus("英文已填入, 请在 Claude 输入框检查后按 Enter 发送.");
      setOpen(false);
    });
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(preview.value); setStatus("英文已复制, 可在 Claude 中粘贴."); }
      catch { preview.focus(); preview.select(); setStatus("已选中英文, 请用 Ctrl+C 复制."); }
    });
    refreshControls();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
