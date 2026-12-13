// No network or real Cage credentials. All responses come from this fixture.
const { chromium, webkit } = require("playwright-core");
const assert = require("node:assert/strict");
const path = require("node:path");
const engine = process.argv[2] || "chromium";
const panes = [
  { id: "one", pane: "w1:pN", title: "Claude Code", project: "sample-app", agent: "claude", status: "idle" },
  {
    id: "two",
    pane: "w1:pP",
    title: "Claude Code",
    project: "demo-api",
    agent: "claude",
    status: "blocked",
  },
  { id: "three", pane: "w1:pC", title: "shell", project: "dev", agent: "", status: "unknown" },
];
const line = "─".repeat(224);
const wide = [
  "https://example.invalid/" + "abc".repeat(80),
  "中文输出".repeat(50),
  " ".repeat(196) + "right-aligned text",
  "\t".repeat(50) + "tabs",
].join("\n");
const sample = [
  "❯ 检查今天的代码改动, 跑一下测试.",
  "",
  "● 已完成检查. 本次修改集中在报价列表的排序和筛选逻辑. 过滤条件变化时, 当前页会回到第一页.",
  "",
  "● Bash(npm run test)",
  "  └  PASS  tests/watchlist.test.ts",
  "     PASS  tests/sort.test.ts",
  "",
  "     Tests:  24 passed, 24 total",
  "     Time:   1.82 s",
  "",
  "● 所有测试通过. 要查看具体改动吗?",
  "",
  line,
  "❯ ",
  line,
  "  Opus  /  Context  24%",
].join("\n");
(async () => {
  const browser =
    engine === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT })
      : await chromium.launch({
          executablePath: process.env.CHROME || "chromium",
          args: ["--disable-gpu"],
        });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const errors = [],
      inputs = [];
    let disconnect = false;
    let text = sample;
    const created = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.route("**/*", (route) => {
      const req = route.request(),
        u = new URL(req.url());
      if (u.pathname.endsWith(".webp")) {
        const name = path.basename(u.pathname);
        const dir = process.env.CAGE_LAN_DIR || path.join(__dirname, "../lan");
        const file = path.join(dir, name);
        return route.fulfill({
          path: require("node:fs").existsSync(file) ? file : path.join(dir, "gallery", name),
        });
      }
      if (u.pathname === "/api/theme")
        return route.fulfill({ json: { mode: "dark", dark: "herdr-deepseek-otter" } });
      if (req.method() === "GET")
        return route.fulfill({
          path: path.join(__dirname, "web", u.pathname === "/" ? "index.html" : u.pathname),
        });
      const q = req.postDataJSON();
      if (u.pathname === "/api/state")
        return route.fulfill({
          json: {
            panes,
            text: q.id === "two" ? "Allow this action?\n❯ 1. Yes\n  2. No" : text,
            screen: "screen",
            shell: q.id === "shell",
            shellReady: q.id === "shell",
            target: q.id === "three" ? "" : "target-" + q.id,
            messages: [{ role: "assistant", text: "Hello" }],
          },
        });
      if (u.pathname === "/api/input") {
        if (q.action === "create") {
          created.push(q);
          if (disconnect) return route.abort();
          const id = q.kind;
          panes.push({ ...panes[0], id, pane: "w1:" + id, agent: id === "shell" ? "" : "claude" });
          return route.fulfill({ json: { id } });
        }
        inputs.push(q);
        if (disconnect) return route.abort();
      }
      return route.fulfill({ json: { ok: true, translation: "Please show me the diff." } });
    });
    await page.goto("https://mobile.invalid/#test-ticket");
    const el = (id) => page.locator("#" + id);
    await el("terminal").getByText("Tests:", { exact: false }).waitFor();
    assert.equal(page.url(), "https://mobile.invalid/");
    await el("draft").fill("请展示具体的差异.");
    await page.waitForFunction(
      () =>
        document.querySelector("#art img")?.src.includes("otter") &&
        document.querySelector("#avatar.portrait"),
    );
    await page.evaluate(() => document.querySelector("#art img").decode());
    await page.screenshot({ path: "/tmp/phone-terminal.png" });
    await el("translate").tap();
    await el("english").waitFor();
    await el("english").fill("Show the diff.");
    await page.screenshot({ path: "/tmp/phone-english.png" });
    await el("scenes").tap();
    await page.waitForFunction(() => document.querySelector("#scenePreview img")?.naturalWidth > 0);
    await page.screenshot({ path: "/tmp/phone-gallery.png" });
    await el("group").selectOption("大小姐");
    await el("scene").selectOption("herdr-window");
    await el("applyTheme").tap();
    await page.waitForFunction(() => document.querySelector("#art img.figure")?.naturalWidth > 0);
    assert.equal(await el("english").inputValue(), "Show the diff.");
    await el("scenes").tap();
    await el("group").selectOption("浅色");
    await el("applyTheme").tap();
    assert.equal(await page.locator("html.light").count(), 1);
    await el("scenes").tap();
    await el("follow").tap();
    await el("applyTheme").tap();
    await page.waitForFunction(() => document.querySelector("#art img")?.src.includes("otter"));
    await el("choose").tap();
    await page.locator(".pane").nth(1).tap();
    await page.getByText("Allow this action?", { exact: false }).waitFor();
    assert.equal(await el("draft").inputValue(), "");
    await page.locator("[data-key=Down]").tap();
    await page.locator("[data-key=Enter]").tap();
    await el("choose").tap();
    await page.locator(".pane").first().tap();
    await el("fill").tap();
    await el("draft").fill("中文消息");
    await el("send").tap();
    await el("draft").fill("保留断线草稿");
    disconnect = true;
    await el("send").tap();
    await page.getByText("不会自动重发.", { exact: false }).waitFor();
    assert.equal(await el("draft").inputValue(), "保留断线草稿");
    disconnect = false;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    text = wide + "\n" + sample;
    await el("chat").tap();
    await page.getByText("Hello", { exact: false }).waitFor();
    await el("raw").tap();
    await el("terminal").getByText("Tests:", { exact: false }).waitFor();
    assert.equal(await el("wrap").getAttribute("aria-pressed"), "true");
    assert.equal(await el("terminal").textContent(), text);
    await el("wrap").tap();
    assert.ok(await el("output").evaluate((o) => o.scrollWidth > o.clientWidth));
    await el("output").evaluate((o) => (o.scrollLeft = 80));
    await el("wrap").tap();
    assert.equal(await el("output").evaluate((o) => o.scrollLeft), 0);
    await el("choose").tap();
    await page.locator(".pane").last().tap();
    await page.getByText("未识别到 Claude", { exact: false }).waitFor();
    assert.ok(await el("send").isDisabled());
    assert.ok(await page.locator("[data-key=Enter]").isDisabled());
    assert.deepEqual(
      inputs.map((i) => [i.target, i.action, i.text || i.key]),
      [
        ["target-two", "key", "Down"],
        ["target-two", "key", "Enter"],
        ["target-one", "fill", "Show the diff."],
        ["target-one", "send", "中文消息"],
        ["target-one", "send", "保留断线草稿"],
      ],
    );
    await el("choose").tap();
    await page.locator(".pane").first().tap();
    await el("draft").waitFor();
    assert.equal(await el("draft").inputValue(), "保留断线草稿");
    await el("choose").tap();
    await el("newTerminal").tap();
    await page.screenshot({ path: "/tmp/phone-create.png" });
    await el("newClaude").tap();
    await page.getByText("w1:claude / Claude Code", { exact: true }).first().waitFor();
    await el("draft").waitFor();
    assert.equal(await el("draft").inputValue(), "");
    await el("choose").tap();
    await el("newTerminal").tap();
    await el("newShell").tap();
    await page.getByText("Shell / 就绪").waitFor();
    assert.ok(await el("send").isHidden());
    assert.ok(await el("chat").isDisabled());
    await el("draft").fill("pwd");
    await el("fill").tap();
    await page.locator("[data-key=Enter]").tap();
    assert.deepEqual(
      inputs.slice(-2).map((i) => [i.id, i.action, i.text || i.key]),
      [
        ["shell", "fill", "pwd"],
        ["shell", "key", "Enter"],
      ],
    );
    await el("choose").tap();
    await el("newTerminal").tap();
    disconnect = true;
    await el("newShell").tap();
    await el("createStatus").getByText("不会自动重发.", { exact: false }).waitFor();
    disconnect = false;
    await page.locator(".pane").first().tap();
    await el("draft").waitFor();
    assert.equal(await el("draft").inputValue(), "保留断线草稿");
    assert.deepEqual(
      created.map((q) => [q.id, q.kind]),
      [
        ["one", "claude"],
        ["claude", "shell"],
        ["shell", "shell"],
      ],
    );
    for (const [width, height] of [
      [390, 844],
      [320, 568],
      [375, 430],
      [430, 932],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      for (const zoom of ["zoomIn", "zoomOut"]) {
        await el(zoom).tap();
        assert.equal(await el("terminal").textContent(), text);
        const overflow = await el("output").evaluate((o) => o.scrollWidth - o.clientWidth);
        assert.ok(overflow <= 1, width + " overflow " + overflow);
      }
      assert.ok(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.querySelector("#send").getBoundingClientRect().right <= innerWidth,
        ),
      );
    }
    assert.deepEqual(errors, []);
    console.log(engine, "mobile interactions passed");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
