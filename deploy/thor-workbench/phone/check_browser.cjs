// Exercise the live page without sending any input or storing private screenshots.
const { chromium, webkit } = require("playwright-core");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const { X509Certificate } = require("node:crypto");
const { readFileSync } = require("node:fs");
const tls = require("node:tls");

async function verify() {
  const browser =
    process.argv[2] === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT })
      : await chromium.launch({
          executablePath: process.env.CHROME || "chromium",
        });
  try {
    const home = process.env.HOME;
    const url = new URL(execFileSync(home + "/.local/bin/cage-phone", { encoding: "utf8" }).trim());
    const ca = readFileSync(home + "/.config/cage-launcher/tls/server.crt");
    await new Promise((resolve, reject) => {
      const conn = tls.connect({ host: url.hostname, port: Number(url.port), ca }, () => {
        assert.equal(conn.getPeerCertificate().fingerprint256, new X509Certificate(ca).fingerprint256);
        conn.end();
        resolve();
      });
      conn.on("error", reject);
    });
    const page = await browser.newPage({
      ignoreHTTPSErrors: true,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    let writes = 0;
    await page.route("**/*", (route) => {
      const request = new URL(route.request().url());
      if (request.pathname === "/api/input") writes++;
      if (request.origin !== url.origin || request.pathname === "/api/input") return route.abort();
      return route.continue();
    });
    page.setDefaultTimeout(10000);
    await page.goto(url.origin);
    await page.locator("#ticket").fill(url.href);
    await page.locator("#connect").tap();
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.length > 10);
    await page.waitForFunction(() => document.querySelector("#art img")?.naturalWidth > 0);
    for (const [width, height] of [
      [320, 568],
      [844, 390],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.locator("#zoomIn").tap();
      assert.ok(await page.locator("#output").evaluate((o) => o.scrollWidth <= o.clientWidth + 1));
      await page.locator("#zoomOut").tap();
    }
    console.log("Live terminal fits portrait and landscape");
    await page.locator("#scenes").tap();
    await page.waitForFunction(() => document.querySelector("#scenePreview img")?.naturalWidth > 0);
    console.log("Cage theme loaded", await page.locator("#sceneLabel").innerText());
    await page.locator("#cancelTheme").tap();
    await page.locator("#draft").fill("请检查测试结果.");
    await page.locator("#translate").tap();
    await page.locator("#english").waitFor({ timeout: 95000 });
    assert.match(await page.locator("#english").inputValue(), /test/i);
    assert.ok(await page.locator("#send").isEnabled());
    await page.locator("#choose").tap();
    await page.locator("#newTerminal").tap();
    await page.locator("#newClaude").waitFor();
    await page.locator("#newShell").waitFor();
    console.log("Live browser connection and translation passed. Panes", await page.locator(".pane").count());
    assert.equal(writes, 0);
  } finally {
    await browser.close();
  }
}
verify().catch((e) => {
  console.error(e.name);
  process.exitCode = 1;
});
