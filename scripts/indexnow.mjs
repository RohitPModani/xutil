// Tells IndexNow (Bing, Yandex, Seznam, Naver and others) which pages changed,
// so they recrawl now instead of whenever. Run after a deploy is live:
//
//   npm run indexnow                    pages whose lastmod is the newest date in the sitemap
//   npm run indexnow -- --since 2026-11-30
//   npm run indexnow -- --all           every URL in the sitemap
//   npm run indexnow -- --dry-run       print what would be sent
//
// The key is the public/<key>.txt file; IndexNow fetches it from the live site
// to check that the request comes from the site owner.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { LOCALES } from "./i18n.mjs";
import { SITE_URL, root } from "./registry.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const sinceArg = args[args.indexOf("--since") + 1];

const keyFile = readdirSync(join(root, "public")).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error("No IndexNow key file (32 hex characters + .txt) in public/.");
const key = readFileSync(join(root, "public", keyFile), "utf8").trim();
const keyLocation = `${SITE_URL}/${keyFile}`;

const entries = [...readFileSync(join(root, "public/sitemap.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map(
  ([, loc, lastmod]) => ({ loc, lastmod })
);
const since = flag("--all") ? "" : args.includes("--since") ? sinceArg : entries.map((e) => e.lastmod).sort().at(-1);
if (args.includes("--since") && !/^\d{4}-\d{2}-\d{2}$/.test(since ?? "")) throw new Error("--since needs a date: --since 2026-11-30");
// Every language has the same pages under its own prefix.
const urlList = entries.filter((e) => e.lastmod >= since).flatMap((e) => LOCALES.map((l) => (l.code === "en" ? e.loc : e.loc.replace(SITE_URL, `${SITE_URL}/${l.code}`).replace(/\/$/, ""))));

console.log(`${urlList.length} of ${entries.length} URLs${since ? ` changed since ${since}` : ""}.`);
if (flag("--dry-run") || urlList.length === 0) {
  urlList.forEach((u) => console.log(`  ${u}`));
  process.exit(0);
}

// IndexNow rejects the whole request if the key file is not live yet, so check first.
const live = await fetch(keyLocation).then((r) => (r.ok ? r.text() : ""), () => "");
if (live.trim() !== key) throw new Error(`${keyLocation} does not serve the key yet. Deploy first, then run this again.`);

// One request takes at most 10,000 URLs.
for (let i = 0; i < urlList.length; i += 10_000) {
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(SITE_URL).host, key, keyLocation, urlList: urlList.slice(i, i + 10_000) }),
  });
  // 200 = received, 202 = received and key validation pending; anything else is an error.
  const meaning = { 400: "bad request", 403: "key not valid", 422: "URLs do not belong to the host", 429: "too many requests" }[res.status];
  console.log(`IndexNow answered ${res.status}${meaning ? ` (${meaning})` : ""}.`);
  if (res.status !== 200 && res.status !== 202) process.exit(1);
}
