"""Check authentication, read-only pane access and translation. No input endpoint."""

import gzip
import http.client
import json
import ssl
import subprocess
import time
from pathlib import Path
from urllib.parse import urlsplit

home = Path.home()
url = urlsplit(
    subprocess.check_output([home / ".local/bin/cage-phone"], text=True).strip()
)
assert url.port == 17779 and url.scheme == "https"
tls = ssl.create_default_context(
    cafile=str(home / ".config/cage-launcher/tls/server.crt")
)
conn = http.client.HTTPSConnection(url.hostname, url.port, context=tls, timeout=100)
headers = {
    "Content-Type": "application/json",
    "X-Herdr-Mobile": "1",
    "Origin": "https://" + url.netloc,
    "Accept-Encoding": "gzip",
}


def check(path, data, expected=200):
    conn.request("POST", path, json.dumps(data), headers)
    response = conn.getresponse()
    body = response.read()
    size = len(body)
    if response.getheader("Content-Encoding") == "gzip":
        body = gzip.decompress(body)
    print(path, response.status, "body bytes", size, "decoded", len(body), flush=True)
    assert response.status == expected
    if path == "/api/session" and expected == 200:
        headers["Cookie"] = response.getheader("Set-Cookie").split(";")[0]
    if expected == 200:
        result = json.loads(body)
        assert not result.get("error")
        return result


check("/api/state", {}, 401)
check("/api/session", {"token": url.fragment})
check("/api/session", {"token": url.fragment}, 401)
panes = check("/api/state", {})["panes"]
print("Panes", len(panes))
sample = next((p for p in panes if p["agent"] == "claude"), None)
if sample:
    q = {"id": sample["id"], "view": "raw"}
    idle = 0
    for i in range(6):
        state = check("/api/state", q)
        if state.get("unchanged"):
            idle += 1
        else:
            idle = 0
            q["version"] = state["version"]
        if i < 5:
            time.sleep(5 if idle >= 3 else 1.5)
for pane in panes:
    if pane["agent"] == "claude":
        state = check("/api/state", {"id": pane["id"], "view": "chat"})
        print(
            "Claude",
            bool(state["target"]),
            len(state["text"]),
            len(state.get("messages", [])),
        )
        assert state["target"] and state["text"]
result = check("/cage-lan/translate", {"text": "请检查测试结果.", "target": "en"})
print("Translation", result["translation"])
