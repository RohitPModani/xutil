// The search box: phrases must find their tool, questions must get the right
// answer, and both must be quick enough to run on every keystroke.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { bundleTs, categories, loadSpecs, root, tools } from "./registry.mjs";

const { searchTools, learn: teach } = await bundleTs("src/data/search.ts");
const { INTENTS } = await bundleTs("src/data/intents.ts");
const { answer, recognise } = await bundleTs("src/utils/answer.ts");
const { ask, learn } = await bundleTs("src/data/ask.ts");
// With the searches people type for each tool, as the page has them a moment after it loads.
for (const f of [teach, learn]) f(JSON.parse(readFileSync(join(root, "src/data/asks/en.json"), "utf8")));
const { prefill } = await bundleTs("src/specs/prefill.ts");
let bad = 0;
const fail = (m) => { bad++; console.log(`FAIL ${m}`); };
const slugs = new Set(tools.map((t) => t.slug));
for (const [re, ...to] of INTENTS) for (const s of to) if (!slugs.has(s)) fail(`intent ${re} names unknown tool ${s}`);

// Every tool sits under one heading of its own category.
const { groups } = await bundleTs("src/data/groups.ts");
for (const c of categories) {
  const listed = groups[c.id].flatMap(([, s]) => s.split(" "));
  const own = tools.filter((t) => t.category === c.id).map((t) => t.slug);
  for (const s of own) if (!listed.includes(s)) fail(`groups.ts does not list ${s} under ${c.id}`);
  for (const [i, s] of listed.entries()) if (!own.includes(s) || listed.indexOf(s) !== i) fail(`groups.ts: ${s} does not belong under ${c.id}, or is there twice`);
  for (const s of c.top.split(" ")) if (!own.includes(s)) fail(`top of ${c.id}: ${s} is not one of its tools`);
}

// phrase: slug that must come first, or [slug, place it may have]
const FIND = {
  "json formatter": "json-formatter", "format json": "json-formatter", "json to csv": "json-to-csv", "csv to json": "csv-to-json", "yaml to json": "yaml-to-json", jwt: ["jwt-decoder", 2], "decode jwt": "jwt-decoder",
  base64: "base64", "base 64 decode": "base64", regex: "regex-tester", uuid: "uuid-generator", "word count": "word-counter", "count words": "word-counter", wordcounter: "word-counter", "how many words is this": "word-counter",
  bmi: "bmi-calculator", "body mass index": "bmi-calculator", "am i overweight": "bmi-calculator", mortgage: "mortgage-calculator", "can i afford a house": "mortgage-calculator", "compound interest": "compound-interest-calculator", "loan calculator": "loan-calculator", tip: "tip-calculator", "split the bill": "split-bill-calculator", "split bill between 4 people": "split-bill-calculator",
  "how old am i": "age-calculator", "days until christmas": "days-between-dates", "what day was 4 july 1999": "day-of-week-calculator", stopwatch: "stopwatch", timer: ["countdown-timer", 3], pomodoro: "pomodoro-timer", alarm: "alarm-clock",
  "merge pdf": "merge-pdf", "combine two pdfs": "merge-pdf", "join pdf files": "merge-pdf", "split pdf": "split-pdf", "jpg to pdf": "images-to-pdf", "photos to pdf": "images-to-pdf", "watermark pdf": "watermark-pdf", "pdf page numbers": "add-page-numbers-to-pdf",
  "compress image": ["image-compressor", 2], "compress image to 100kb": "compress-image-to-size",
  "compress pdf": "compress-pdf", "shrink pdf": "compress-pdf", "reduce pdf size": "compress-pdf", "unlock pdf": "unlock-pdf", "remove password from pdf": "unlock-pdf", "pdf password remove": "unlock-pdf", "password protect pdf": "protect-pdf", "encrypt pdf": "protect-pdf", "decrypt pdf": "unlock-pdf", "decrypt text": ["aes-encryption", 3],
  "excel to pdf": "excel-to-pdf", "xlsx to pdf": "excel-to-pdf", "csv to pdf": "excel-to-pdf", "pdf to excel": "pdf-to-excel", "pdf to csv": "pdf-to-excel", "pdf to png": "pdf-to-jpg",
  "mp4 to mp3": "video-to-mp3", "video to mp3": "video-to-mp3", "extract audio from video": "video-to-mp3", "wav to mp3": "audio-to-mp3", "m4a to mp3": "audio-to-mp3", "mp3 to wav": "audio-to-wav-converter", "mp4 to gif": "video-to-gif", "video to gif": "video-to-gif",
  "hide emails in text": "text-redactor", "remove personal data": "text-redactor", "hide email from spam bots": "email-obfuscator", "compress json": ["json-minifier", 2], minify: ["json-minifier", 6], "pdf to word": "pdf-to-word", "word to pdf": "word-to-pdf", "docx to pdf": "word-to-pdf", "pdf to jpg": "pdf-to-jpg", "jpg to pdf": "images-to-pdf", "pdf to text": "pdf-to-text", "text to pdf": "text-to-pdf", "make photo smaller": "image-compressor", "shrink jpg": "image-compressor", "resize image": "image-resizer", "crop photo": ["image-resizer", 8], "png to jpg": "image-converter", "heic to jpg": "heic-to-jpg", "heic to png": "heic-to-jpg", "convert heic": "heic-to-jpg", "remove background from image": "remove-image-background-color", "remove location from photo": "exif-viewer", "passport photo": "passport-photo-maker", "qr code": "qr-code-generator", "scan qr": "barcode-reader", "wifi qr code": "qr-code-generator", favicon: "favicon-generator", meme: "meme-generator",
  "cm to inches": ["length-converter", 3], "kg to lbs": "weight-converter", "celsius to fahrenheit": "temperature-converter", "miles to km": "length-converter", "cups to ml": ["volume-converter", 3], "psi to bar": "pressure-converter", "mph to kmh": "speed-converter", "acres to hectares": "area-converter", "square feet to square meters": "area-converter", "mb to gb": "bits-to-bytes",
  "percent off": ["discount-calculator", 3], discount: "discount-calculator", percentage: "percentage-calculator", gpa: "gpa-calculator", "scientific calculator": "scientific-calculator", "quadratic equation": "quadratic-equation-solver", "solve quadratic": "quadratic-equation-solver", "standard deviation": "standard-deviation-calculator", "prime number": ["prime-number-checker", 2], "is 97 prime": "prime-number-checker", matrix: "matrix-calculator", integral: "definite-integral-calculator", derivative: "derivative-calculator", "graph a function": "function-grapher", "pie chart": "pie-chart-maker", "bar graph": "bar-chart-maker", "a/b test": "ab-test-calculator",
  "ohms law": "ohms-law-calculator", "resistor colour code": "resistor-color-code-calculator", "resistor color": "resistor-color-code-calculator", "molar mass": "molar-mass-calculator", "balance chemical equation": "chemical-equation-balancer", "balance equation": ["chemical-equation-balancer", 3], "periodic table": "periodic-table-lookup", "projectile motion": "projectile-motion-calculator", "half life": "half-life-calculator", "black hole": "black-hole-calculator", "escape velocity": "escape-velocity-calculator", ph: "ph-calculator", "dna to protein": ["dna-sequence-tool", 4], "swimming pool volume": "pool-volume-calculator",
  metronome: "metronome", "guitar tuner": "instrument-tuner", "tune my guitar": "instrument-tuner", "test microphone": "microphone-test", "is my mic working": "microphone-test", "webcam test": "webcam-test", "keyboard test": "keyboard-tester", "dead pixel": "dead-pixel-test", "white noise": "noise-generator", "cut mp3": "audio-trimmer", "trim audio": "audio-trimmer", "make song louder": "volume-booster", "slow down a song": ["audio-speed-changer", 3], "record my screen": "screen-recorder", "record voice": "voice-recorder", piano: "virtual-piano", "read text aloud": "text-to-speech",
  "typing test": "typing-speed-test", "click test": ["click-speed-test", 2], cps: "click-speed-test", "flip a coin": "coin-flipper", "roll dice": "dice-roller", sudoku: ["sudoku-solver", 2], minesweeper: "minesweeper", snake: "snake-game", 2048: "game-2048", "pick a random name": "random-name-picker", "spin the wheel": "wheel-spinner", "make teams": "random-team-generator", "secret santa": "secret-santa-generator", bingo: "bingo-card-generator",
  "paint for a room": "paint-calculator", "how much paint do i need": "paint-calculator", "tile calculator": "tile-calculator", concrete: "concrete-calculator", "dog years": "dog-age-calculator", "scale a recipe": "recipe-scaler", "coffee ratio": "coffee-ratio-calculator", "oven temperature": "oven-temperature-converter", "shoe size": "shoe-size-converter", "ring size": "ring-size-converter", "tire size": "tire-size-calculator", "due date": "due-date-calculator", calories: ["tdee-calculator", 6], "when should i go to bed": "sleep-calculator", "running pace": "running-pace-calculator", "one rep max": "one-rep-max-calculator",
  "strong password": "password-generator", "how strong is my password": "password-strength-checker", "hash a file": ["file-checksum-verifier", 5], sha256: ["hash-generator", 3], md5: ["hash-generator", 3], "encrypt file": "file-encryption", "encrypt text": ["aes-encryption", 4], "authenticator code": ["totp-generator", 3], iban: "iban-validator", "credit card check": "credit-card-validator",
  "compare two texts": "text-compare", "remove duplicate lines": "remove-duplicate-lines", "sort lines": "sort-lines", "upper case": "case-converter", "title case": "case-converter", "lorem ipsum": "lorem-ipsum-generator", "fancy fonts": ["fancy-text-generator", 3], citation: "citation-generator", "apa reference": "citation-generator", "words to minutes": "speech-time-calculator",
  "unzip a file": "zip-extractor", "open zip": "zip-extractor", "excel to csv": "xlsx-to-csv", "csv to excel": "csv-to-xlsx", "open epub": "epub-to-text", "word to text": ["docx-to-text", 3], "rename files": "bulk-file-renamer",
  cron: ["cron-expression-generator", 2], subnet: ["cidr-calculator", 6], "subnet calculator": ["cidr-calculator", 4], cidr: "cidr-calculator", "chmod 755": "chmod-calculator", "http status 404": "http-status-codes", "ascii table": "ascii-table", emoji: "emoji-list", "unix timestamp": ["unix-timestamp-converter", 2], "time zone": "timezone-converter", "meta tags": "meta-tag-generator", "robots.txt": "robots-txt-generator", sitemap: ["sitemap-generator", 2], "color picker": "color-picker", "colour palette from image": "color-palette-from-image", "hex to rgb": "color-converter", "css gradient": "css-gradient-generator", "box shadow": "box-shadow-generator", "sql formatter": "sql-formatter", "minify css": "css-minifier", "markdown preview": "markdown-preview", "docker run to compose": "docker-run-to-compose",
  // Slips of the finger, and words still being typed.
  "morgage calculator": "mortgage-calculator", "pasword generator": "password-generator", tempreture: "temperature-converter", "calender": ["calendar-generator", 3], "compund intrest": "compound-interest-calculator", "qr cod": "qr-code-generator", stopwach: "stopwatch", "fibonaci": "fibonacci-calculator", mortg: "mortgage-calculator", "json form": ["json-formatter", 2], metrono: "metronome", pythag: "pythagorean-theorem-calculator",
};
for (const [q, want] of Object.entries(FIND)) {
  const [slug, place] = Array.isArray(want) ? want : [want, 1];
  if (!slugs.has(slug)) { fail(`the list names unknown tool ${slug}`); continue; }
  const got = ask(q).tools.map((t) => t.slug);
  const at = got.indexOf(slug) + 1;
  if (!at || at > place) fail(`“${q}”: ${slug} is ${at || "not found"}, first are ${got.slice(0, 4).join(", ")}`);
}
// Every tool must be the first answer to its own name.
for (const t of tools) {
  const got = searchTools(t.name);
  if (got[0]?.id !== t.id && !(got[1]?.id === t.id && got[0].name.length <= t.name.length + 4)) fail(`its own name does not find ${t.slug}: first are ${got.slice(0, 3).map((x) => x.slug).join(", ")}`);
}
for (const q of ["", "   ", "???", "zzzzqqq", "😀", "a", "constructor", "__proto__", "x".repeat(5000), "((((", "\\", "<script>"]) for (const f of [searchTools, answer, recognise, ask]) { try { f(q); } catch (e) { fail(`${f.name}(${q.slice(0, 20)}) threw ${e.message}`); } }

// A Monday at noon.
const NOW = new Date(2026, 11, 28, 12, 0);
const SAY = {
  "how tall is 180 cm in feet": "5.905511811 feet", "how far is 10 km in miles": "6.213711922 miles", "15% of 2,450": "367.5", "what is 15% of 200": "30", "20% off 80": "64", "80 with 25% off": "60", "18% tip on 64.50": "11.61", "200 + 10%": "220", "250 - 20%": "200", "30 is what percent of 120": "25%", "45 out of 60": "75%", "percent change from 50 to 75": "50%", "what percent of 80 is 20": "25%", "100 + 18% gst": "118",
  "2+2": "4", "12*12": "144", "2^10": "1,024", "(3+4)*5": "35", "sqrt 144": "12", "square root of 2": "1.414213562", "5 x 6": "30", "1,250 / 5": "250", "7!": "5,040", "3 plus 4": "7", "what is 9 times 8": "72", "100 divided by 8": "12.5", "0.1+0.2": "0.3", "5 squared": "25", "1/3": "0.3333333333", "10-3": "7", "-5+3": "-2",
  "5 miles in km": "8.04672 kilometres", "72 f to c": "22.2222 °C", "100 c to f": "212 °F", "37°c": "98.6 °F", "180 cm": "70.86614173 inches", "70 kg to lbs": "154.3235835 pounds", "how many feet in a mile": "5,280 feet", "how many ml in a cup": "236.5882365 millilitres", "3 cups to ml": "709.7647095 millilitres", "5'11\"": "180.34 centimetres", "5 ft 11 in to cm": "180.34 centimetres", "180 cm in feet and inches": "5 ft 10.87 in", "1 acre to square feet": "43,560 square feet", "60 mph to kmh": "96.56064 km/h", "2 hours in minutes": "120 minutes", "1 gb to mb": "1,000 MB", "32 psi to bar": "2.206322334 bar", "12 in to cm": "30.48 centimetres", "1 kwh to mj": "3.6 megajoules", "convert 10 stone to kg": "63.5029318 kilograms", "1 mile to km": "1.609344 kilometres",
  "255 to hex": "FF", "0xff to decimal": "255", "1010 to decimal": "10", "10 in binary": "1010", "ff to binary": "11111111", "2024 in roman numerals": "MMXXIV", MCMXCIX: "1,999", "MMXXVI to number": "2,026",
  "days until 1 january": "4 days", "days until christmas": "362 days", "how many days until 31 december": "3 days", "days since 1 december 2026": "27 days", "days between 1 jan 2026 and 1 mar 2026": "59 days", "90 days from now": "Sunday 28 March 2027", "30 days ago": "Saturday 28 November 2026", "today + 2 weeks": "Monday 11 January 2027", "1 month after 31 january 2027": "Sunday 28 February 2027", "what day is 4 july 2026": "Saturday", "what day was 20/07/1969": "Sunday", "born 12 may 1990": "36 years old", "how old am i if i was born 29 dec 2000": "25 years old", "what is today's date": "Monday 28 December 2026", "3 weeks before 25 december 2026": "Friday 4 December 2026", "days until next friday": "4 days",
  "3pm london in new york": "Monday 10:00 in New York", "3pm london to tokyo": "Tuesday 00:00 in Tokyo", "9:30 ist to pst": "Sunday 20:00 in PST", "14:00 utc to mumbai": "Monday 19:30 in Mumbai",
  "#ff8800": "#ff8800", "rgb(255, 0, 0)": "#ff0000", "#0f0": "#00ff00", "base64 hello": "aGVsbG8=", "base64 decode aGVsbG8=": "hello", "uppercase hello there": "HELLO THERE", "reverse stressed": "desserts", "length of hello world": "11 characters", "morse sos": "... --- ...", "url encode a b&c": "a%20b%26c",
};
for (const [q, want] of Object.entries(SAY)) { const got = answer(q, NOW); if (got?.value !== want) fail(`“${q}” gives ${JSON.stringify(got?.value ?? null)}, want ${want}`); if (got?.tool && !slugs.has(got.tool)) fail(`“${q}” points at unknown tool ${got.tool}`); }
if (answer("born 12 may 1990", NOW)?.more[0][1] !== "36 years, 7 months, 16 days") fail(`exact age: ${answer("born 12 may 1990", NOW)?.more[0][1]}`);
for (const q of ["flip a coin", "roll 2d6", "roll a dice", "random number between 1 and 10", "uuid", "strong password", "time in tokyo", "time in mumbai", "what time is it in new york", "1735689600"]) if (!answer(q, NOW)?.value) fail(`“${q}” has no answer`);
// Names of tools and plain words are not questions.
for (const q of ["json", "base64 decoder", "reverse string", "json to csv", "csv-to-json", "covid-19", "2024-12-25", "ipv6", "sha-256", "pdf", "mp3", "a4 paper", "utf-8", "24", "24/7 clock", "+44 20 7946 0958", "3d print cost", "iso 8601", "5 letter words", "age", "time", "date", "html 5", "mix", "cv", "I", "dice roller", "random number", "feet to metres", "100 days of code", "5 a day"]) { const got = answer(q, NOW); if (got) fail(`“${q}” should stay quiet but says ${got.label}: ${got.value}`); }
const SEE = { "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc": "jwt-decoder", '{"a":1}': "json-formatter", '{"a":1,}': "json-formatter", "https://example.com/?a=1": "url-parser", "10.0.0.0/8": "cidr-calculator", "192.168.1.1": "ipv4-address-converter", "*/5 * * * *": "cron-parser", "0 9 * * 1-5": "cron-parser", "00:1A:2B:3C:4D:5E": "mac-address-formatter", "SELECT * FROM users WHERE id = 1": "sql-formatter", "<svg viewBox='0 0 1 1'></svg>": "svg-optimizer", "<div>hi</div>": "html-formatter", "... --- ...": "morse-code-translator", "GB82 WEST 1234 5698 7654 32": "iban-validator", "123e4567-e89b-12d3-a456-426614174000": "uuid-decoder", "curl https://example.com -H 'a: b'": "curl-converter", "2001:db8::1": "ipv6-expander" };
for (const [q, want] of Object.entries(SEE)) { const got = recognise(q); if (got?.tool !== want) fail(`${q.slice(0, 30)} is taken for ${got?.tool}, want ${want}`); if (ask(q).tools[0]?.slug !== want) fail(`${q.slice(0, 30)} does not put ${want} first`); if (!slugs.has(want)) fail(`unknown tool ${want}`); }

// Questions about the site get its own answer; the name of a tool, a search and a sum never do.
const { HELP, helpFor } = await bundleTs("src/data/help.ts");
const ABOUT = {
  help: "How XUtil works", "How does this work?": "How XUtil works", "is it free": "Is XUtil free?", "Is XUtil really free?": "Is XUtil free?", "do i need an account": "Is XUtil free?", "are there ads": "Is XUtil free?",
  "are my files uploaded?": "Are my files and text private?", "is it safe": "Are my files and text private?", "do you store my data": "Are my files and text private?", "where do my photos go": "Are my files and text private?", privacy: "Are my files and text private?",
  "does it work offline": "Does it work offline? Is there an app?", "can i use it without internet": "Does it work offline? Is there an app?", "is there an android app": "Does it work offline? Is there an app?", "how do i install xutil": "Does it work offline? Is there an app?",
  "change language": "Which languages is XUtil in?", "what languages": "Which languages is XUtil in?", "dark mode": "Dark and light theme", "how do i turn on dark mode": "Dark and light theme",
  "request a tool": "Asking for a new tool", "can you add a gif maker": "Asking for a new tool", "I can't find the tool": "Asking for a new tool", "report a bug": "Reporting a problem", "the calculator is not working": "Reporting a problem", "wrong result": "Reporting a problem", contact: "Reporting a problem", "talk to a human": "Reporting a problem",
  "how do i save a tool": "Saving tools", favourites: "Saving tools", "share my result": "Sharing a result", "keyboard shortcuts": "Keyboard shortcuts", "who made this": "Who makes XUtil?", "is it open source": "Who makes XUtil?", donate: "Supporting the project", "how can i support the project": "Supporting the project",
  Hilfe: "How XUtil works", "帮助": "How XUtil works", "プライバシー": "Are my files and text private?", "hors ligne": "Does it work offline? Is there an app?",
};
for (const [q, want] of Object.entries(ABOUT)) { const got = ask(q); if (got.help?.q !== want) fail(`“${q}” should be answered by “${want}”, not ${got.help?.q ?? "nothing"}`); if (got.tools.length > 3) fail(`“${q}” lists ${got.tools.length} tools under its answer`); }
for (const h of HELP) if (helpFor(h.key) !== h) fail(`the button “${h.key}” does not lead to “${h.q}”`);

// Jobs that need a server get a plain "not here", and a search with no real match says so instead of passing off the nearest tools.
const NOT_HERE = {
  "what is my ip": "Looking something up on the internet", "my ip address": "Looking something up on the internet", "whois lookup": "Looking something up on the internet", "internet speed test": "Looking something up on the internet",
  "ping": "Looking something up on the internet", "website speed test": "Looking something up on the internet", "usd to inr": "Looking something up on the internet", "100 usd to inr": "Looking something up on the internet", "currency converter": "Looking something up on the internet", "pounds to dollars": "Looking something up on the internet",
  "stock price": "Looking something up on the internet", "share price": "Looking something up on the internet", "bitcoin price": "Looking something up on the internet", "keyword research": "Looking something up on the internet", "maps": "Looking something up on the internet", "news": "Looking something up on the internet", "weather": "Looking something up on the internet", "ssl checker": "Looking something up on the internet", "email verifier": "Looking something up on the internet", "instagram story viewer": "Looking something up on the internet", "seo audit": "Looking something up on the internet",
  "translate english to spanish": "Translating between languages", "french to english": "Translating between languages", "google translate": "Translating between languages",
  "youtube to mp3": "Downloading from other sites", "download youtube video": "Downloading from other sites", "instagram video downloader": "Downloading from other sites",
};
for (const [q, want] of Object.entries(NOT_HERE)) { const got = ask(q); if (got.help?.q !== want) fail(`“${q}” should be answered by “${want}”, not ${got.help?.q ?? "nothing"}`); }
for (const q of ["pdf to pptx", "ppt to pdf", "png to svg", "pdf xyzzy", "mp4 to avi", "webm to mp4", "speech to text", "ping pong table", "image upscaler", "colorize photo", "add subtitles to video", "url shortener", "dwg viewer", "remove object from photo", "loan approval", "tip jar", "survey maker", "quiz maker", "certificate maker", "domain name generator"]) if (!ask(q).loose && !ask(q).unsure && ask(q).tools.length) fail(`“${q}” has no tool, and the box should say that these are only the closest`);
// A file type no tool turns into the other is certain, and said outright.
for (const q of ["pdf to pptx", "ppt to pdf", "png to svg", "mp4 to avi", "webm to mp4"]) if (!ask(q).loose) fail(`“${q}” is a conversion no tool does, and the box should say so`);
// Jobs no tool does (ABSENT) say so and list the nearest tools chosen by hand, or none.
const ABSENT_FIRST = { "ocr": undefined, "image to text": undefined, "extract text from image": undefined, "video compressor": "video-to-gif", "compress video": "video-to-gif", "cut video": "video-to-gif", "video converter": "video-to-gif", "pdf editor": "pdf-to-word", "edit pdf": "pdf-to-word", "screenshot website": "screenshot-beautifier", "website screenshot": "screenshot-beautifier", "paraphrase": "readability-checker", "spell check": "readability-checker", "summarize text": "readability-checker", "logo maker": "favicon-generator", "resume template": "word-to-pdf", "chatgpt": "ai-token-estimator", "text to video": undefined, "ai image generator": undefined, "iq test": undefined, "what font is this": "font-file-info", "pdf reader": "pdf-info", "video player": undefined, "file transfer": "zip-file-creator", "business card maker": "vcard-generator", "thumbnail maker": "social-media-image-resizer", "poster maker": "add-text-to-image", "proxy": "nginx-config-generator",
  "dictionary": undefined, "greeting card maker": "add-text-to-image", "form builder": undefined, "chess": "chess-clock", "sticker maker": "address-label-maker", "slideshow maker": "gif-maker", "how do i minify javascript": "javascript-beautifier", "check my grammar": "readability-checker", "split a long video": "video-to-gif" };
for (const [q, first] of Object.entries(ABSENT_FIRST)) { const got = ask(q); if (!got.loose || got.tools[0]?.slug !== first || got.tools.length > 6) fail(`“${q}” has no tool: the box should say so and list ${first ?? "nothing"} first, not ${got.loose ? "" : "(no word of it) "}${got.tools.slice(0, 3).map((t) => t.slug).join(", ") || "nothing"}`); }
// A misspelt word is taken for the nearest word of a name or keyword, and for nothing when none is near.
const TYPOS = { "pasword genrator": "password-generator", "calender": "calendar-generator", "jsno formatter": "json-formatter", "pfd merge": "merge-pdf", "imge resizer": "image-resizer", "cvs to json": "csv-to-json", "pfd to word": "pdf-to-word", "stopwach": "stopwatch", "compres pdf": "compress-pdf", "jsn formater": "json-formatter", "wrod counter": "word-counter", "text compre": "text-compare", "webcam tst": "webcam-test", "pallete generator": "color-shades-generator" };
for (const [q, want] of Object.entries(TYPOS)) { const got = ask(q).tools; if (got[0]?.slug !== want || got.length > 8) fail(`“${q}” should lead with ${want} and a short list, not ${got.length} tools from ${got[0]?.slug ?? "nothing"}`); }
// Nor is a word that every JavaScript object answers to.
for (const q of ["wheather", "xyzzy", "valueOf", "hasOwnProperty"]) if (ask(q).tools.length) fail(`“${q}” is no word of any tool, but ${ask(q).tools[0].slug} is offered for it`);
// A phrase that says more than the search makes its tool a candidate, under the line that these are only the closest.
for (const [q, slug] of Object.entries({ "transcribe audio": "audio-speed-changer", "distance between cities": "gps-distance-calculator" })) { const got = ask(q); if (!got.unsure || !got.tools.some((t) => t.slug === slug)) fail(`“${q}” should list ${slug} as a near match and say that it is one`); }
// And a search that names its tool carries no line for a spare word one of its phrases holds.
for (const q of ["create a strong passphrase", "add a watermark to my photo"]) if (ask(q).loose || ask(q).unsure) fail(`“${q}” names its tool, and the box should not say it is only close`);
// Sending a file somewhere is a job no tool does; cutting one up to send is the File Splitter's.
{ const got = ask("need to send a big file in parts"); if (got.loose || got.tools[0]?.slug !== "file-splitter") fail(`“need to send a big file in parts” should lead with file-splitter and not say that no tool does it`); }
// A misspelt word is a guess, and the box may say that what it lists is only the closest.
const MISSPELT = /pasword|genrator|jsno|pfd|imge|cvs|tst\b|tempreture/;
// A tool's own name finds that tool, with no word of there being none.
for (const t of tools) { const got = ask(t.name); if (got.tools[0]?.slug !== t.slug || got.loose || got.unsure) fail(`“${t.name}” ${got.loose || got.unsure ? "is said to have no tool" : `leads with ${got.tools[0]?.slug ?? "nothing"}, not ${t.slug}`}`); }
// Whole sentences: the tool for the job comes first, whatever other words the sentence has.
const SENTENCES = { "shrink a photo for email": "image-compressor", "check if my password is safe": "password-strength-checker", "how tall is 180 cm in feet": "length-converter", "combine photos into one pdf": "images-to-pdf", "take pages out of a pdf": "split-pdf", "turn a spreadsheet into json": "csv-to-json", "put a watermark on my pdf": "watermark-pdf", "change the size of a picture": "image-resizer", "what does this cron mean": "cron-parser", "time card": "timesheet-calculator", "diff checker": "text-compare",
  "what's my ideal weight": "ideal-weight-calculator", "how many hours did i work": "timesheet-calculator", "compare two pieces of text": "text-compare", "what's the tip on a 45 dollar bill": "tip-calculator", "how much is my loan per month": "loan-calculator", "make a barcode for my product": "barcode-generator", "how fast am i running": "running-pace-calculator", "how many days are left in the year": "event-countdown", "data storage converter": "bits-to-bytes", "flowchart maker": "mermaid-diagram-editor",
  "zodiac sign": "zodiac-sign-calculator", "significant figures": "significant-figures-calculator", "percent change": "percentage-calculator", "protein calculator": "macro-calculator", "how long to pay off my loan": "loan-calculator", "pick a random card": "playing-card-drawer", "how loud is this room": "sound-level-meter", "can i combine two images": "image-collage-maker", "what is 3/4 as a decimal": "fraction-to-decimal", "how to hash a string": "hash-generator", "make a photo square": "image-cropper",
  "who goes first": "coin-flipper", "when will i ovulate": "ovulation-calculator", "what does this jwt contain": "jwt-decoder", "choose between two options": "decision-maker", "how much will i have when i retire": "retirement-calculator", "pdf split": "split-pdf", "what's 15 times 12": "scientific-calculator", "how to convert png to jpg": "image-converter", "webcam tst": "webcam-test", "email signature": "email-signature-generator", "file signature": "file-signatures", "two factor authentication": "totp-generator",
  "how do i write a cron job": "cron-expression-generator", "what colour is this hex code": "color-name-finder", "generate random names": "mock-data-generator", "how much is 50 dollars with tax": "sales-tax-calculator", "how much interest will i earn": "compound-interest-calculator", "add days to date": "date-calculator", "i need to blur a face": "pixelate-image", "set a 10 minute timer": "countdown-timer", "markdown editor": "markdown-preview", "unit converter": "length-converter", "how many words is my essay": "word-counter", "ebook reader": "epub-to-text" };
for (const [q, want] of Object.entries(SENTENCES)) { const got = ask(q).tools; if (got[0]?.slug !== want) fail(`“${q}” should lead with ${want}, not ${got[0]?.slug ?? "nothing"}`); }
// A sentence that names its tool lists that tool and a few more, not every tool with one of its words.
for (const q of ["how many words is my essay", "how many words"]) if (ask(q).tools.length > 6) fail(`“${q}” lists ${ask(q).tools.length} tools, and six are enough`);
// Tools that share a word with the query and nothing else stay out of the list.
const STRAYS = {
  "resize image": "musical-scale-finder", "what is 15% of 200": "browser-info", "how old am i": "refinance-calculator op-amp-gain-calculator", "kg to lbs": "density-converter lean-body-mass-calculator", "5 kg to lbs": "lean-body-mass-calculator", "celsius to fahrenheit": "primer-melting-temperature-calculator heat-transfer-calculator",
  "cm to inches": "torque-converter screen-ruler", "unix time": "chmod-calculator", "trim audio": "image-trimmer whitespace-remover", "time zone converter": "habitable-zone-calculator", "png to jpg": "pdf-to-jpg svg-to-png blur-image", "csv to json": "string-escape csv-viewer", "csv to excel": "csv-splitter",
  "make pdf smaller": "zip-file-creator pdf-booklet-maker", "svg to png": "mermaid-diagram-editor", "unzip": "extract-numbers", "calories": "kinetic-energy-calculator", "ping pong": "svg-to-png image-converter", "compare two texts": "loan-comparison-calculator",
  "check if my password is safe": "gstin-validator iban-validator", "how tall is 180 cm in feet": "board-foot-calculator tally-counter", "spell check": "number-to-words", "paraphrase": "passphrase-generator", "logo maker": "organization-schema-generator placeholder-image-generator", "take pages out of a pdf": "pdf-pages-per-sheet",
  "what's 15 times 12": "time-calculator online-clock", "how to convert png to jpg": "pdf-to-jpg svg-to-png", "zodiac sign": "signature-pad", "significant figures": "signature-pad", "how long to pay off my loan": "days-between-dates", "can i combine two images": "csv-joiner",
};
for (const [q, not] of Object.entries(STRAYS)) { const got = ask(q).tools.map((t) => t.slug); for (const slug of not.split(" ")) { if (!tools.some((t) => t.slug === slug)) fail(`STRAYS names ${slug}, which is no tool`); if (got.includes(slug)) fail(`“${q}” lists ${slug}, which has nothing to do with it`); } }
for (const q of [...Object.keys(FIND), "speed test", "translate", "ip", "dns records", "best pdf merger", "sign pdf", "video to mp3 converter", "pasword genrator", "jsno formatter", "pfd merge", "imge resizer", "cvs to json", "pdf to wo", "rankine", "mortgage payment", "convert my resume to pdf", ...Object.keys(SENTENCES)]) if (ask(q).loose || (ask(q).unsure && !MISSPELT.test(q))) fail(`“${q}” is said to have no tool, though ${ask(q).tools[0]?.slug} is one`);
for (const h of HELP) if (!Object.values(ABOUT).includes(h.q)) fail(`no question is tried for the help answer “${h.q}”`);
for (const q of [...tools.flatMap((t) => [t.name, t.slug.replace(/-/g, " ")]), ...Object.keys(FIND), ...Object.keys(SAY), ...Object.keys(SEE), "free invoice template", "offline maps", "dark mode colors", "language detector", "save pdf", "password safe", "is 17 a prime", "microphone not working", "sign a pdf", "contact card qr", "app icon", "install size", "keyboard tester", "source code formatter"]) if (helpFor(q)) fail(`“${q}” is a search, but is answered as a question about the site: ${helpFor(q).q}`);

// Forms filled in from a sentence.
const specs = await loadSpecs();
const FILL = [
  ["loan-calculator", "loan of 250,000 at 5% for 20 years", { amount: "250000", rate: "5", years: "20" }], ["loan-calculator", "250k loan 5.5% 15 years", { amount: "250000", rate: "5.5", years: "15" }], ["emi-calculator", "emi 20 lakh 8.5% 240 months", { amount: "2000000", rate: "8.5", months: "240" }], ["tip-calculator", "tip 18% on 64.50 for 4 people", { bill: "64.5", tip: "18", people: "4" }], ["discount-calculator", "30% off 120", { price: "120", d: "30" }],
  ["bmi-calculator", "bmi 70 kg 175 cm", (r) => Object.values(r).includes("70") && Object.values(r).includes("175")], ["loan-calculator", "loan 5 7 9", null], ["loan-calculator", "loan calculator", null], ["bmi-calculator", "bmi 150 lb", null], ["loan-calculator", "loan 200000 at 900000%", null],
];
for (const [slug, q, want] of FILL) { const got = prefill(specs[slug], q); const ok = want === null ? got === null : typeof want === "function" ? got && want(got) : got && Object.entries(want).every(([k, v]) => got[k] === v); if (!ok) fail(`${slug} from “${q}”: ${JSON.stringify(got)}`); }

// A copied link brings the form back: figures and choices, never free text, and nothing a field would refuse.
const { fromLink, toLink, defaults } = await bundleTs("src/specs/engine.ts");
{
  const m = specs["mortgage-calculator"];
  const set = { ...defaults(m), price: "550000", rate: "5,25" };
  if (toLink(m, defaults(m)) !== "") fail(`an untouched form has a link of its own: ${toLink(m, defaults(m))}`);
  if (JSON.stringify(fromLink(m, `#${toLink(m, set)}`)) !== JSON.stringify(set)) fail(`mortgage link does not come back: ${toLink(m, set)}`);
  if (fromLink(m, "#loans-and-mortgages") || fromLink(m, "") || fromLink(m, "#price=<script>")) fail("a fragment that is not a form fills one in");
  for (const [slug, spec] of Object.entries(specs)) {
    const all = Object.fromEntries(spec.fields.map((f) => [f.k, f.type === "select" ? f.options.at(-1)[0] : f.type === "check" ? (f.value ? "" : "1") : `${f.value ?? ""}9`]));
    const link = toLink(spec, all);
    for (const f of spec.fields) if (/^(text|area)$/.test(f.type) && new URLSearchParams(link).has(f.k)) fail(`${slug}: the text of “${f.k}” goes into a link`);
    const back = fromLink(spec, `#${link}&x=1`);
    for (const f of spec.fields) if (f.type === "select" && back && !f.options.some(([v]) => v === back[f.k])) fail(`${slug}: a link sets ${f.k} to ${back[f.k]}`);
    for (const f of spec.fields) if (f.type === "select" && fromLink(spec, `#${f.k}=__nope__`)) fail(`${slug}: a link may set ${f.k} to a value it does not have`);
  }
}

// Speed, after the index is built.
const phrases = [...Object.keys(FIND), ...Object.keys(SAY)];
const t0 = performance.now();
for (let k = 0; k < 3; k++) for (const q of phrases) ask(q);
const each = (performance.now() - t0) / (3 * phrases.length);
if (each > 4) fail(`a search takes ${each.toFixed(2)} ms on average; it must stay under 4`);
console.log(bad ? `${bad} problem(s)` : `search OK: ${phrases.length} phrases, ${each.toFixed(2)} ms each`);
process.exit(bad ? 1 : 0);
