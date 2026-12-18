// Renders a 1200x630 link-preview card per tool into public/og/<slug>.jpg with
// headless Chrome (same look as scripts/og-card.html). Not part of the build,
// because the build server has no Chrome: run it after adding or renaming tools and
// commit the images.
//
//   npm run og-cards            only tools without a card
//   npm run og-cards -- --all   every tool
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { categories, root, tools } from "./registry.mjs";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const outDir = join(root, "public/og");
const tmp = join(root, "node_modules/.cache/og-cards");
mkdirSync(outDir, { recursive: true });
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const font = (p) => `file://${join(root, "node_modules", p)}`;
const cog = `<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z"/><path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/><path d="M12 2v2"/><path d="M12 22v-2"/><path d="m17 20.66-1-1.73"/><path d="M11 10.27 7 3.34"/><path d="m20.66 17-1.73-1"/><path d="m3.34 7 1.73 1"/><path d="M14 12h8"/><path d="M2 12h2"/><path d="m20.66 7-1.73 1"/><path d="m3.34 17 1.73-1"/><path d="m17 3.34-1 1.73"/><path d="m11 13.73-4 6.93"/></svg>`;

const card = (t) => {
  const category = categories.find((c) => c.id === t.category)?.title ?? "";
  const arrow = t.dir === "both" ? "⇄" : "→";
  const signature = `${t.in ? `${esc(t.in)} ` : ""}<b>${arrow}</b> ${esc(t.out)}`;
  // Long names step down so they stay on two lines.
  const size = t.name.length > 30 ? 64 : t.name.length > 20 ? 72 : 84;
  return `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Inter;font-weight:100 900;src:url(${font("@fontsource-variable/inter/files/inter-latin-wght-normal.woff2")})}
@font-face{font-family:Plex;src:url(${font("@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2")})}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between;background:#0e1518;color:#e6f5fb;font-family:Inter,sans-serif}
.top{display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:14px;font-size:34px;font-weight:650}
.brand svg{width:44px;height:44px;stroke:#4fb3d6}
.cat{font-family:Plex,monospace;font-size:22px;color:#95a7ae;padding:9px 14px;border:1px solid #252c2f;border-radius:8px;background:#141b1e}
h1{font-size:${size}px;line-height:1.05;font-weight:650;letter-spacing:-0.03em;max-width:1050px}
p{margin-top:22px;font-size:30px;line-height:1.35;color:#95a7ae;max-width:1000px}
.row{display:flex;align-items:center;gap:16px;font-family:Plex,monospace;font-size:20px;white-space:nowrap}
.chip{padding:9px 14px;border:1px solid #252c2f;border-radius:8px;background:#141b1e;color:#95a7ae}
.chip b{font-weight:400;color:#4fb3d6}
.url{margin-left:auto;color:#e6f5fb}
</style><body>
<div class="top"><div class="brand">${cog}XUtil</div><div class="cat">${esc(category)}</div></div>
<div><h1>${esc(t.name)}</h1><p>${esc(t.blurb)}</p></div>
<div class="row"><span class="chip">${signature}</span><span class="url">xutil.in/${esc(t.slug)}</span></div>
</body>`;
};

const todo = tools.filter((t) => process.argv.includes("--all") || !existsSync(join(outDir, `${t.slug}.jpg`)));
const run = promisify(execFile);
const render = async (t) => {
  const html = join(tmp, `${t.slug}.html`);
  writeFileSync(html, card(t));
  await run(CHROME, [
    "--headless=new",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--window-size=1200,630",
    "--allow-file-access-from-files",
    `--screenshot=${join(outDir, `${t.slug}.jpg`)}`,
    `file://${html}`,
  ]);
};

// A few Chrome processes at a time.
const queue = [...todo];
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await render(queue.shift()); }));
console.log(`og-cards: ${todo.length} card(s) written to public/og/`);
