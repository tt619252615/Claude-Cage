// Extract only public colors, art filenames and focal points from the installed Cage build.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const dir = fileURLToPath(new URL("../lan/", import.meta.url));
const read = (name) => readFileSync(join(dir, name), "utf8");
const { themeCatalog } = await import("../../../ui/src/appearance-presets.mjs");
const portraits = new Map(
  read("theme-brand.js")
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.startsWith('["herdr-'))
    .map((s) => JSON.parse(s.replace(/,$/, ""))),
);
const themes = [];
function add({ id, name, companion }, group, palette, image, face) {
  const { surface, accent, ink } = palette;
  const theme = { id, name: name.replace(" · ", " / "), group, base: surface, accent, ink };
  if (image) {
    const figure = image.includes("-figure-");
    theme.art = figure ? image.replace("-figure-", "-room-") : image;
    if (figure) theme.figure = image;
    for (const file of new Set([theme.art, image])) {
      if (
        !/^herdr-[a-z0-9-]+\.webp$/.test(file) ||
        !["", "gallery"].some((folder) => existsSync(join(dir, folder, file)))
      )
        throw Error(file);
    }
    theme.face = face;
    theme.group =
      companion ||
      { gpt: "GPT", grok: "Grok", gemini: "Gemini", deepseek: "DeepSeek", qwen: "千问" }[id.split("-")[1]] ||
      "大小姐";
  }
  themes.push(theme);
}
for (const item of JSON.parse(read("herdr-presets.json"))) {
  const [, source, , face] = portraits.get(item.id);
  add(item, "", item.dark, "herdr-" + source + ".webp", face);
}
for (const item of JSON.parse(read("scene-library.json"))) {
  const suffix = item.layered ? "-figure-v2" : "-v" + (item.revision || 2);
  add(item, "", { surface: item.base, accent: item.accent }, item.id + suffix + ".webp", item.face);
}
for (const item of themeCatalog) {
  for (const mode of ["dark", "light"])
    if (item[mode]) add({ ...item, id: mode + "-" + item.id }, mode === "dark" ? "深色" : "浅色", item[mode]);
}
if (new Set(themes.map((t) => t.id)).size !== themes.length) throw Error("Duplicate theme");
writeFileSync(
  new URL("web/themes.json", import.meta.url),
  "[\n" + themes.map((t) => JSON.stringify(t)).join(",\n") + "\n]\n",
);
