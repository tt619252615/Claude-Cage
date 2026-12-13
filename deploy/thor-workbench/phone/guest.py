"""Runs over the existing SSH connection. Never attaches to or resizes a PTY."""

import hashlib
import json
import re
import secrets
import socket
import sys
import time
from pathlib import Path

HOME = Path.home()
SOCKET = HOME / ".config/herdr/herdr.sock"
KEYS = {"Up", "Down", "Left", "Right", "Enter", "Esc", "Tab", "Backspace"}


def rpc(method, **params):
    request = {"id": "phone", "method": method, "params": params}
    with socket.socket(socket.AF_UNIX) as conn:
        conn.settimeout(3)
        conn.connect(str(SOCKET))
        conn.sendall(json.dumps(request).encode() + b"\n")
        with conn.makefile("rb") as stream:
            response = json.loads(stream.readline(4 << 20))
    if response.get("error"):
        raise RuntimeError(method, response["error"]["code"])
    return response["result"]


def pane_info(p):
    path = p.get("foreground_cwd") or p.get("cwd") or ""
    return {
        "id": p["terminal_id"],
        "pane": p["pane_id"],
        "title": p.get("terminal_title_stripped") or p.get("agent") or "Shell",
        "project": Path(path).name or p["workspace_id"],
        "agent": p.get("agent") or "",
        "status": p["agent_status"],
    }


def session(p):
    if p["agent"] != "claude":
        return None
    info = rpc("pane.process_info", pane_id=p["pane"])["process_info"]
    procs = [x for x in info["foreground_processes"] if x["name"] == "claude"]
    if len(procs) != 1:
        return None
    pid = procs[0]["pid"]
    try:
        data = json.loads((HOME / f".claude/sessions/{pid}.json").read_bytes())
        start = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[19]
        if data["pid"] == pid and str(data["procStart"]) == start:
            return data
    except (OSError, KeyError, ValueError):
        pass
    return None


def transcript(data):
    # Match only the verified live process, never guess by newest file.
    sid = data["sessionId"]
    if not re.fullmatch(r"[a-f0-9-]{36}", sid):
        return []
    project = re.sub("[^a-zA-Z0-9]", "-", data["cwd"])
    root = HOME / ".claude/projects"
    path = root / project / (sid + ".jsonl")
    messages = []
    try:
        if not path.resolve().is_relative_to(root) or not path.is_file():
            return []
        with path.open("rb") as f:
            size = f.seek(0, 2)
            f.seek(max(0, size - 1024 * 1024))
            lines = f.read(1024 * 1024).splitlines()
    except OSError:
        return []
    remaining = 48000
    for line in reversed(lines):
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        role = entry.get("type")
        if (
            role not in ("user", "assistant")
            or entry.get("isMeta")
            or entry.get("isSidechain")
            or entry.get("sessionId") != sid
        ):
            continue
        body = entry.get("message", {}).get("content")
        if isinstance(body, list):
            body = "\n".join(x["text"] for x in body if x.get("type") == "text")
        if not isinstance(body, str) or not body.strip():
            continue
        messages.append({"role": role, "text": body[-remaining:]})
        remaining -= len(body)
        if remaining <= 0 or len(messages) == 60:
            break
    return messages[::-1]


def digest(*parts):
    return hashlib.sha256(json.dumps(parts).encode()).hexdigest()


def create_terminal(kind, source):
    if kind not in ("shell", "claude"):
        return {"error": "不支持这个终端类型."}
    cwd = (source.get("foreground_cwd") or source.get("cwd")) if source else str(HOME)
    if not cwd or not Path(cwd).is_absolute() or not Path(cwd).is_dir():
        return {"error": "项目目录不可用, 请切换窗格."}
    params = dict(cwd=cwd, focus=False)
    if kind == "shell":
        params["env"] = {"CAGE_PHONE_SHELL": "1"}
    if source:
        created = rpc("tab.create", workspace_id=source["workspace_id"], **params)
    else:
        created = rpc("workspace.create", **params)
    pane = created["root_pane"]
    result = {"id": pane["terminal_id"]}
    if kind == "shell":
        return result

    # Shell startup scripts can briefly own the foreground. Only an explicit
    # busy rejection means Herdr has not submitted anything to the terminal.
    name = "phone-" + secrets.token_hex(5)
    deadline = time.monotonic() + 4
    try:
        while True:
            time.sleep(0.15)
            try:
                rpc("agent.start", pane_id=pane["pane_id"], kind="claude", name=name)
                break
            except RuntimeError as e:
                if (
                    e.args != ("agent.start", "agent_pane_busy")
                    or time.monotonic() >= deadline
                ):
                    raise
    except (RuntimeError, OSError, ValueError):
        result["warning"] = "终端已创建, Claude 启动未确认. 请先检查新终端."
    return result


def phone_shell(p):
    if p["agent"]:
        return None
    info = rpc("pane.process_info", pane_id=p["pane"])["process_info"]
    pid = info.get("shell_pid")
    if not pid:
        return None
    proc = Path(f"/proc/{pid}")
    try:
        if b"CAGE_PHONE_SHELL=1" not in (proc / "environ").read_bytes().split(b"\0"):
            return None
        start = (proc / "stat").read_text().rsplit(")", 1)[1].split()[19]
    except OSError:
        return None
    fg = info.get("foreground_process_group_id")
    ready = fg == pid and (proc / "comm").read_text().strip() in {
        "bash",
        "zsh",
        "sh",
        "fish",
        "dash",
    }
    return digest("shell", p["id"], p["pane"], pid, start), ready, fg


def handle(q):
    raw = [p for p in rpc("pane.list")["panes"] if p.get("terminal_id")]
    source = next((p for p in raw if p["terminal_id"] == q.get("id")), None)
    if q["action"] == "create":
        if q.get("id") and not source:
            return {"error": "窗格已关闭, 请重新选择."}
        return create_terminal(q.get("kind"), source)
    panes = [pane_info(p) for p in raw]
    read = q["action"] == "read"
    if not source:
        return {"panes": panes} if read else {"error": "窗格已关闭, 请重新选择."}

    p = pane_info(source)
    data = session(p)
    shell = phone_shell(p)
    target, ready, fg = shell or ("", False, None)
    if data:
        target = digest(
            p["id"], p["pane"], data["pid"], data["procStart"], data["sessionId"]
        )
    pane = p["pane"]
    text = rpc("pane.read", pane_id=pane, source="visible")["read"]["text"]
    screen = digest(target, text, p["status"], fg)
    if read:
        result = dict(panes=panes, target=target, screen=screen, text=text)
        if shell:
            result.update(shell=True, shellReady=ready)
        if data and q.get("view") == "chat":
            result["messages"] = transcript(data)
        result["version"] = digest(result)
        if q.get("version") == result["version"]:
            return {"unchanged": True}
        return result

    if not target or target != q.get("target"):
        return {"error": "终端会话已改变, 请重新选择窗格."}
    if shell:
        if q.get("screen") != screen:
            return {"error": "终端内容已更新, 请核对后再操作."}
        if q["action"] == "key" and q.get("key") == "ctrl+c":
            rpc("pane.send_keys", pane_id=pane, keys=["ctrl+c"])
            return {"ok": True}
        if not ready:
            return {"error": "请等待 Shell 返回提示符."}
    if q["action"] == "key":
        key = q.get("key")
        if key not in KEYS:
            return {"error": "不支持这个按键."}
        if key != "Esc" and q.get("screen") != screen:
            return {"error": "终端内容已更新, 请核对后再操作."}
        rpc("pane.send_keys", pane_id=pane, keys=[key])
    else:
        value = q.get("text", "")
        if (
            not value.strip()
            or len(value) > 8000
            or re.search(r"[\x00-\x09\x0b-\x1f\x7f-\x9f]", value)
        ):
            return {"error": "请输入 1 到 8000 字普通文本."}
        if shell:
            if q["action"] != "fill" or "\n" in value:
                return {"error": "Shell 只支持填入单行命令, 核对后按 Enter 执行."}
            rpc("pane.send_input", pane_id=pane, text=value, keys=[])
            return {"ok": True}
        if p["status"] == "blocked" or not re.search(
            r"(?m)^❯[ \u00a0]*\n[─━]{3,}", text
        ):
            return {"error": "请先处理终端提示, 并确认 Claude 输入框为空."}
        if q["action"] == "send":
            rpc("agent.prompt", target=pane, text=value)
        elif q["action"] == "fill":
            rpc("pane.send_input", pane_id=pane, text=value, keys=[])
        else:
            return {"error": "未知操作."}
    return {"ok": True}


if __name__ == "__main__":
    for line in sys.stdin:
        try:
            reply = handle(json.loads(line))
        except Exception:
            reply = {"error": "Herdr 请求未确认, 请检查终端状态. 不会自动重发."}
        print(json.dumps(reply, ensure_ascii=False), flush=True)
