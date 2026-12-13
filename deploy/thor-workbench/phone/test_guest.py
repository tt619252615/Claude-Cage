"""Integration test against a private Herdr server and a simulated Claude terminal."""

import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import guest

FIXTURE = r"""
import json,os,tty
from pathlib import Path
tty.setraw(0)
pid=os.getpid()
sessions=Path.home()/".claude/sessions"
sessions.mkdir(parents=True,exist_ok=True)
start=Path(f"/proc/{pid}/stat").read_text().rsplit(")",1)[1].split()[19]
(sessions/f"{pid}.json").write_text(json.dumps(dict(pid=pid,procStart=start,sessionId="test")))
print("\033[?2004h\033[2J\033[HClaude Code\r\n"+"─"*30+"\r\n❯ \r\n"+"─"*30, flush=True)
while True:
 data=os.read(0,1024)
 if not data: break
 with open("received","ab") as f:
  f.write(data)
"""


def wait_for(test):
    deadline = time.monotonic() + 6
    while time.monotonic() < deadline:
        if result := test():
            return result
        time.sleep(0.05)
    raise AssertionError("Timeout in isolated Herdr")


def exercise(binary, root, env):
    def cli(*args):
        return subprocess.check_output([binary, *args], cwd=root, env=env, timeout=5)

    wait_for(lambda: guest.SOCKET.is_socket())
    cli("workspace", "create", "--cwd", str(root), "--label", "mobile-test", "--focus")
    p = guest.rpc("pane.list")["panes"][0]
    query = dict(action="read", id=p["terminal_id"])
    assert not guest.handle(query)["target"]
    (root / "claude").symlink_to(sys.executable)
    (root / "fixture.py").write_text(FIXTURE)
    guest.rpc(
        "pane.send_input",
        pane_id=p["pane_id"],
        text="exec ./claude fixture.py",
        keys=["Enter"],
    )
    wait_for(lambda: (root / ".claude/sessions").exists())
    cli(
        "pane",
        "report-agent",
        "--source",
        "smoke",
        "--agent",
        "claude",
        "--state",
        "idle",
        p["pane_id"],
    )

    def ready():
        state = guest.handle(query)
        return state if state["target"] and "❯" in state["text"] else None

    state = wait_for(ready)
    assert guest.handle(dict(query, version=state["version"])) == {"unchanged": True}
    assert guest.handle(dict(query, version="stale"))["text"] == state["text"]
    common = dict(id=query["id"], target=state["target"], screen=state["screen"])

    def input_(**kw):
        return guest.handle({**common, **kw})

    assert "error" in input_(action="key", key="Enter", screen="stale")
    assert "error" in input_(action="send", target="other", text="wrong")
    assert "error" in input_(action="key", key="ctrl+c")
    assert "error" in input_(action="fill", text="escape\x1b")
    assert not (root / "received").exists()
    assert input_(action="fill", text="test draft\nsecond line")["ok"]

    def received():
        f = root / "received"
        return f.read_bytes() if f.exists() else b""

    wait_for(lambda: b"test draft\nsecond line" in received())
    assert received() == b"\x1b[200~test draft\nsecond line\x1b[201~", received()
    assert input_(action="send", text="test send")["ok"]
    wait_for(lambda: received().endswith(b"\r"))
    assert received().endswith(b"\x1b[200~test send\x1b[201~\r")
    for key in ["Down", "Up", "Enter", "Esc", "Backspace", "Tab", "Left", "Right"]:
        assert input_(action="key", key=key)["ok"]
    wait_for(lambda: received().endswith(b"\x1b[C"))
    assert b"\x1b[B\x1b[A\r\x1b" in received()

    def focused():
        return [
            p["terminal_id"] for p in guest.rpc("pane.list")["panes"] if p["focused"]
        ]

    original = focused()
    assert original == [query["id"]]
    assert "error" in guest.handle(dict(action="create", id="closed", kind="shell"))
    assert "error" in guest.handle(dict(action="create", id=query["id"], kind="other"))
    new = guest.handle(dict(action="create", id=query["id"], kind="shell"))
    assert focused() == original

    def state_for_shell():
        return guest.handle(dict(action="read", id=new["id"]))

    wait_for(lambda: state_for_shell().get("shellReady"))

    def shell(**params):
        state = state_for_shell()
        return guest.handle(
            dict(id=new["id"], target=state["target"], screen=state["screen"]) | params
        )

    assert "error" in shell(action="fill", text="pwd\nls")
    assert "error" in shell(action="fill", text="pwd", screen="stale")
    assert "error" in shell(action="send", text="pwd")
    assert "error" in shell(action="key", key="Enter", target=common["target"])
    assert shell(action="fill", text="echo done > shell-test")["ok"]
    wait_for(lambda: "shell-test" in state_for_shell()["text"])
    assert not (root / "shell-test").exists()
    assert shell(action="key", key="Enter")["ok"]
    wait_for(lambda: (root / "shell-test").exists())
    assert (root / "shell-test").read_text().strip() == "done"
    launched = guest.handle(dict(action="create", id=query["id"], kind="claude"))
    assert not launched.get("warning"), launched
    assert focused() == original

    def new_claude():
        return guest.handle(dict(action="read", id=launched["id"]))

    try:
        wait_for(lambda: "Claude Code" in new_claude()["text"])
    except AssertionError:
        print("Isolated launch output", repr(new_claude()["text"][-500:]))
        raise
    wait_for(lambda: new_claude()["target"])
    assert new_claude()["target"] != common["target"]
    assert not new_claude().get("shell")
    assert focused() == original
    assert len(guest.rpc("pane.list")["panes"]) == 3
    print("Isolated Herdr input, shell, Claude launch and desktop focus passed")


def run():
    binary = Path(sys.argv[1]).resolve()
    with tempfile.TemporaryDirectory(prefix="herdr-phone-test-") as temp:
        root = Path(temp)
        guest.HOME = root
        guest.SOCKET = root / ".config/herdr/herdr.sock"
        guest.SOCKET.parent.mkdir(parents=True)
        (guest.SOCKET.parent / "config.toml").write_text("onboarding = false\n")
        for name in (".bashrc", ".bash_profile", ".zshrc"):
            (root / name).write_text("claude() { ./claude fixture.py; }\n")
        env = dict(
            HOME=temp,
            PATH=os.environ["PATH"],
            SHELL=shutil.which(os.getenv("TEST_SHELL", "bash")),
            TERM="xterm-256color",
            XDG_CONFIG_HOME=str(root / ".config"),
            XDG_STATE_HOME=temp,
            XDG_RUNTIME_DIR=temp,
            LANG="C.UTF-8",
        )
        with subprocess.Popen([binary, "server"], cwd=root, env=env) as proc:
            try:
                exercise(binary, root, env)
            finally:
                proc.terminate()
                proc.wait(timeout=5)


if __name__ == "__main__":
    run()
