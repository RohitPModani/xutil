import { area, linesOf, num, randomInt, select, text, type Cell, type Out, type Specs } from './engine';
import { formatIpv4, ipv4BlockSize, ipv4Mask, ipv4RangeToCidrs, ipv4Subnet, parseIpv4, parseIpv4Cidr, parseIpv4Range, parseIpv6, type Ipv4Block } from '../utils/ipAddress';
import { formatMacAddress } from '../utils/macAddress';

const big = (n: number) => n.toLocaleString('en');
const groups = (n: bigint) => Array.from({ length: 8 }, (_, i) => Number((n >> BigInt(112 - 16 * i)) & 0xffffn).toString(16));
/** RFC 5952: the longest run of two or more zero groups becomes "::", the first one if several are as long. */
export const shortIpv6 = (n: bigint): string => {
  const g = groups(n);
  let [at, len] = [-1, 1];
  for (let i = 0; i < 8; i++) { let j = i; while (j < 8 && g[j] === '0') j++; if (j - i > len) [at, len] = [i, j - i]; i = Math.max(i, j - 1); }
  return at < 0 ? g.join(':') : `${g.slice(0, at).join(':')}::${g.slice(at + len).join(':')}`;
};
const longIpv6 = (n: bigint) => groups(n).map((x) => x.padStart(4, '0')).join(':');
const blocksOf = (s: string): Ipv4Block[] => linesOf(s).flatMap((l) => l.split(/\s*[,;]\s*/)).map((l) => l.trim()).filter(Boolean).flatMap((l) => { try { return l.includes('/') || !/[-–]|\sto\s/.test(l) ? [parseIpv4Cidr(l)] : (({ start, end }) => ipv4RangeToCidrs(start, end))(parseIpv4Range(l)); } catch (e) { throw new Error(`${l.slice(0, 40)}: ${(e as Error).message}`); } });
const merged = (b: Ipv4Block[]): Ipv4Block[] => {
  const r = b.map((x) => [x.network, x.network + ipv4BlockSize(x.prefix) - 1]).sort((x, y) => x[0] - y[0]);
  const out: number[][] = [];
  for (const [s, e] of r) { const l = out[out.length - 1]; if (l && s <= l[1] + 1) l[1] = Math.max(l[1], e); else out.push([s, e]); }
  return out.flatMap(([s, e]) => ipv4RangeToCidrs(s, e));
};
const cidr = (b: Ipv4Block) => `${formatIpv4(b.network)}/${b.prefix}`;
const KINDS: [string, string][] = [['10.0.0.0/8', 'Private network'], ['172.16.0.0/12', 'Private network'], ['192.168.0.0/16', 'Private network'], ['127.0.0.0/8', 'This computer (loopback)'], ['169.254.0.0/16', 'Link-local, given when DHCP fails'], ['100.64.0.0/10', 'Shared by a provider (CGNAT)'], ['192.0.2.0/24', 'For examples'], ['198.51.100.0/24', 'For examples'], ['203.0.113.0/24', 'For examples'], ['198.18.0.0/15', 'For speed tests'], ['224.0.0.0/4', 'Multicast'], ['255.255.255.255/32', 'Broadcast'], ['240.0.0.0/4', 'Reserved'], ['0.0.0.0/8', 'This network']];
const inside = (ip: number, b: Ipv4Block) => ((ip & ipv4Mask(b.prefix)) >>> 0) === b.network;
const find = (rows: Cell[][], head: string[], q: string, caption: string): Out => {
  const w = q.trim().toLowerCase();
  const hit = w ? rows.filter((r) => r.some((c) => String(c).toLowerCase().includes(w))) : rows;
  // An exact code comes first: "it" must not be lost below every word that holds it.
  const best = [...hit].sort((a, b) => Number(b.some((c) => String(c).toLowerCase() === w)) - Number(a.some((c) => String(c).toLowerCase() === w)));
  return { rows: [['Entries', hit.length]], table: { caption, head, rows: best }, note: hit.length ? undefined : `Nothing matches “${q.trim().slice(0, 40)}”. Try a shorter word.` };
};
const LANG = 'af Afrikaans|am Amharic|ar Arabic|as Assamese|az Azerbaijani|be Belarusian|bg Bulgarian|bn Bengali|bo Tibetan|br Breton|bs Bosnian|ca Catalan|co Corsican|cs Czech|cy Welsh|da Danish|de German|dv Divehi|dz Dzongkha|el Greek|en English|eo Esperanto|es Spanish|et Estonian|eu Basque|fa Persian|fi Finnish|fj Fijian|fo Faroese|fr French|fy Western Frisian|ga Irish|gd Scottish Gaelic|gl Galician|gn Guarani|gu Gujarati|ha Hausa|he Hebrew|hi Hindi|hr Croatian|ht Haitian Creole|hu Hungarian|hy Armenian|ia Interlingua|id Indonesian|ig Igbo|is Icelandic|it Italian|iu Inuktitut|ja Japanese|jv Javanese|ka Georgian|kk Kazakh|kl Greenlandic|km Khmer|kn Kannada|ko Korean|ks Kashmiri|ku Kurdish|ky Kyrgyz|la Latin|lb Luxembourgish|ln Lingala|lo Lao|lt Lithuanian|lv Latvian|mg Malagasy|mi Māori|mk Macedonian|ml Malayalam|mn Mongolian|mr Marathi|ms Malay|mt Maltese|my Burmese|nb Norwegian Bokmål|ne Nepali|nl Dutch|nn Norwegian Nynorsk|no Norwegian|ny Chichewa|oc Occitan|om Oromo|or Odia|pa Punjabi|pl Polish|ps Pashto|pt Portuguese|qu Quechua|rm Romansh|rn Rundi|ro Romanian|ru Russian|rw Kinyarwanda|sa Sanskrit|sc Sardinian|sd Sindhi|se Northern Sami|si Sinhala|sk Slovak|sl Slovenian|sm Samoan|sn Shona|so Somali|sq Albanian|sr Serbian|ss Swati|st Southern Sotho|su Sundanese|sv Swedish|sw Swahili|ta Tamil|te Telugu|tg Tajik|th Thai|ti Tigrinya|tk Turkmen|tl Tagalog|tn Tswana|to Tongan|tr Turkish|ts Tsonga|tt Tatar|ug Uyghur|uk Ukrainian|ur Urdu|uz Uzbek|ve Venda|vi Vietnamese|vo Volapük|wa Walloon|wo Wolof|xh Xhosa|yi Yiddish|yo Yoruba|za Zhuang|zh Chinese|zu Zulu';
const THREE = 'afr amh ara asm aze bel bul ben bod bre bos cat cos ces cym dan deu div dzo ell eng epo spa est eus fas fin fij fao fra fry gle gla glg grn guj hau heb hin hrv hat hun hye ina ind ibo isl ita iku jpn jav kat kaz kal khm kan kor kas kur kir lat ltz lin lao lit lav mlg mri mkd mal mon mar msa mlt mya nob nep nld nno nor nya oci orm ori pan pol pus por que roh run ron rus kin san srd snd sme sin slk slv smo sna som sqi srp ssw sot sun swe swa tam tel tgk tha tir tuk tgl tsn ton tur tso tat uig ukr urd uzb ven vie vol wln wol xho yid yor zha zho zul'.split(' ');
const OWN: Record<string, string> = { ar: 'العربية', bg: 'Български', bn: 'বাংলা', cs: 'Čeština', da: 'Dansk', de: 'Deutsch', el: 'Ελληνικά', en: 'English', es: 'Español', et: 'Eesti', fa: 'فارسی', fi: 'Suomi', fr: 'Français', ga: 'Gaeilge', gu: 'ગુજરાતી', he: 'עברית', hi: 'हिन्दी', hr: 'Hrvatski', hu: 'Magyar', id: 'Bahasa Indonesia', is: 'Íslenska', it: 'Italiano', ja: '日本語', kn: 'ಕನ್ನಡ', ko: '한국어', lt: 'Lietuvių', lv: 'Latviešu', ml: 'മലയാളം', mr: 'मराठी', ms: 'Bahasa Melayu', nb: 'Norsk bokmål', ne: 'नेपाली', nl: 'Nederlands', pa: 'ਪੰਜਾਬੀ', pl: 'Polski', pt: 'Português', ro: 'Română', ru: 'Русский', sk: 'Slovenčina', sl: 'Slovenščina', sr: 'Српски', sv: 'Svenska', sw: 'Kiswahili', ta: 'தமிழ்', te: 'తెలుగు', th: 'ไทย', tr: 'Türkçe', uk: 'Українська', ur: 'اردو', vi: 'Tiếng Việt', zh: '中文' };
const LANGS: Cell[][] = LANG.split('|').map((x, i) => [x.slice(0, 2), THREE[i], x.slice(3), OWN[x.slice(0, 2)] ?? '–', /^(ar|fa|he|ur|ps|sd|ug|yi|dv|ks)$/.test(x.slice(0, 2)) ? 'Right to left' : 'Left to right']);
export const SIG: Cell[][] = `89 50 4E 47 0D 0A 1A 0A|0|png|PNG image
FF D8 FF|0|jpg, jpeg|JPEG image
47 49 46 38 37 61|0|gif|GIF image (87a)
47 49 46 38 39 61|0|gif|GIF image (89a)
52 49 46 46 ?? ?? ?? ?? 57 45 42 50|0|webp|WebP image
42 4D|0|bmp|Bitmap image
49 49 2A 00|0|tif, tiff|TIFF image, little-endian
4D 4D 00 2A|0|tif, tiff|TIFF image, big-endian
00 00 01 00|0|ico|Windows icon
66 74 79 70 61 76 69 66|4|avif|AVIF image
66 74 79 70 68 65 69 63|4|heic|HEIC image
38 42 50 53|0|psd|Photoshop file
25 50 44 46 2D|0|pdf|PDF document
50 4B 03 04|0|zip, docx, xlsx, pptx, jar, apk, epub, odt|ZIP archive and formats built on it
50 4B 05 06|0|zip|Empty ZIP archive
52 61 72 21 1A 07 00|0|rar|RAR archive, version 4
52 61 72 21 1A 07 01 00|0|rar|RAR archive, version 5
37 7A BC AF 27 1C|0|7z|7-Zip archive
1F 8B|0|gz, tgz|Gzip archive
42 5A 68|0|bz2|Bzip2 archive
FD 37 7A 58 5A 00|0|xz|XZ archive
28 B5 2F FD|0|zst|Zstandard archive
75 73 74 61 72|257|tar|TAR archive
49 44 33|0|mp3|MP3 audio with ID3 tag
FF FB|0|mp3|MP3 audio without tag
66 4C 61 43|0|flac|FLAC audio
4F 67 67 53|0|ogg, oga, ogv, opus|Ogg audio or video
52 49 46 46 ?? ?? ?? ?? 57 41 56 45|0|wav|WAV audio
4D 54 68 64|0|mid, midi|MIDI file
52 49 46 46 ?? ?? ?? ?? 41 56 49 20|0|avi|AVI video
66 74 79 70 69 73 6F 6D|4|mp4|MP4 video
66 74 79 70 4D 53 4E 56|4|mp4|MP4 video
66 74 79 70 71 74 20 20|4|mov|QuickTime video
1A 45 DF A3|0|mkv, webm|Matroska or WebM video
46 4C 56|0|flv|Flash video
4D 5A|0|exe, dll|Windows program
7F 45 4C 46|0|elf, so|Linux program
CF FA ED FE|0|macho|macOS program, 64 bit
CA FE BA BE|0|class|Java class or universal macOS program
00 61 73 6D|0|wasm|WebAssembly
23 21|0|sh, py|Script with a shebang line
53 51 4C 69 74 65 20 66 6F 72 6D 61 74 20 33 00|0|sqlite, db|SQLite database
D0 CF 11 E0 A1 B1 1A E1|0|doc, xls, ppt, msi|Old Office document
7B 5C 72 74 66|0|rtf|Rich text
77 4F 46 46|0|woff|WOFF font
77 4F 46 32|0|woff2|WOFF2 font
00 01 00 00 00|0|ttf|TrueType font
4F 54 54 4F|0|otf|OpenType font
EF BB BF|0|txt, csv|UTF-8 text with byte order mark
FF FE|0|txt|UTF-16 text, little-endian
FE FF|0|txt|UTF-16 text, big-endian
43 44 30 30 31|32769|iso|ISO disc image
78 01 73 0D 62 62 60|0|dmg|Apple disk image
2D 2D 2D 2D 2D 42 45 47 49 4E|0|pem, crt, key|PEM certificate or key
50 41 52 31|0|parquet|Apache Parquet
21 3C 61 72 63 68 3E 0A|0|deb, a|Debian package or static library
ED AB EE DB|0|rpm|RPM package
46 57 53|0|swf|Flash film
25 21 50 53|0|ps, eps|PostScript`.split('\n').map((l) => { const [h, o, e, t] = l.split('|'); return [e, h, Number(o), t]; });
const SIGNALS: Cell[][] = 'SIGHUP|1|End|The terminal was closed. Many services read their settings again|SIGINT|2|End|Ctrl+C|SIGQUIT|3|Core dump|Ctrl+\\|SIGILL|4|Core dump|Instruction the processor does not know|SIGTRAP|5|Core dump|Breakpoint of a debugger|SIGABRT|6|Core dump|The program ended itself with abort()|SIGBUS|7|Core dump|Bad memory access, such as beyond the end of a mapped file|SIGFPE|8|Core dump|Impossible calculation, such as dividing by zero|SIGKILL|9|End|Ends at once. Cannot be caught or ignored|SIGUSR1|10|End|Free for the program to use|SIGSEGV|11|Core dump|Access to memory that is not its own|SIGUSR2|12|End|Free for the program to use|SIGPIPE|13|End|Written to a pipe that nobody reads|SIGALRM|14|End|Timer set with alarm()|SIGTERM|15|End|Polite request to stop. What kill sends|SIGSTKFLT|16|End|Not used|SIGCHLD|17|Ignored|A child process has ended|SIGCONT|18|Go on|Go on after a stop, as with fg or bg|SIGSTOP|19|Stop|Stops at once. Cannot be caught or ignored|SIGTSTP|20|Stop|Ctrl+Z|SIGTTIN|21|Stop|Background process reads from the terminal|SIGTTOU|22|Stop|Background process writes to the terminal|SIGURG|23|Ignored|Urgent data on a socket|SIGXCPU|24|Core dump|Used more processor time than allowed|SIGXFSZ|25|Core dump|File larger than allowed|SIGVTALRM|26|End|Virtual timer|SIGPROF|27|End|Profiling timer|SIGWINCH|28|Ignored|The terminal window changed its size|SIGIO|29|End|Input or output is possible|SIGPWR|30|End|Power failure|SIGSYS|31|Core dump|Unknown system call'.split('|').reduce<Cell[][]>((a, x, i) => { if (i % 4 === 0) a.push([]); a[a.length - 1].push(i % 4 === 1 ? Number(x) : x); return a; }, []).map(([n, k, a, m]) => [n, k, 128 + Number(k), a, m]);
const EXIT: Cell[][] = [[0, 'Success'], [1, 'General error'], [2, 'Wrong use of a command or option (shell and many tools)'], [64, 'Wrong command line (sysexits: EX_USAGE)'], [65, 'Wrong input data (EX_DATAERR)'], [66, 'Input cannot be opened (EX_NOINPUT)'], [67, 'Unknown user (EX_NOUSER)'], [68, 'Unknown host (EX_NOHOST)'], [69, 'Service not available (EX_UNAVAILABLE)'], [70, 'Internal error of the program (EX_SOFTWARE)'], [71, 'Error of the operating system (EX_OSERR)'], [72, 'System file missing (EX_OSFILE)'], [73, 'Output file cannot be created (EX_CANTCREAT)'], [74, 'Input or output error (EX_IOERR)'], [75, 'Try again later (EX_TEMPFAIL)'], [76, 'Protocol error (EX_PROTOCOL)'], [77, 'No permission (EX_NOPERM)'], [78, 'Error in the settings (EX_CONFIG)'], [124, 'Ended by timeout'], [125, 'docker run itself failed'], [126, 'Found, but cannot be run. Check the rights (chmod +x)'], [127, 'Command not found. Check the name and PATH'], [128, 'Wrong value given to exit'], [255, 'Exit code out of range, or ssh failed'], ...SIGNALS.slice(0, 15).map(([n, k]): Cell[] => [128 + Number(k), `Ended by signal ${k} (${n})`])].sort((a, b) => Number(a[0]) - Number(b[0])) as Cell[][];
const DNS: Cell[][] = [['A', 1, 'IPv4 address of a name', 'example.com. 3600 IN A 192.0.2.1'], ['AAAA', 28, 'IPv6 address of a name', 'example.com. 3600 IN AAAA 2001:db8::1'], ['CNAME', 5, 'Another name for the same host. Not allowed at the top of a domain', 'www 3600 IN CNAME example.com.'], ['MX', 15, 'Mail server, with a priority. The lowest number is tried first', 'example.com. IN MX 10 mail.example.com.'], ['TXT', 16, 'Free text: SPF, DKIM, DMARC and proof of ownership', 'example.com. IN TXT "v=spf1 -all"'], ['NS', 2, 'Name servers of the domain', 'example.com. IN NS ns1.example.net.'], ['SOA', 6, 'Start of the zone: main server, contact, serial number, times', 'example.com. IN SOA ns1.example.net. admin.example.com. 2026010101 7200 3600 1209600 3600'], ['PTR', 12, 'Name of an address (reverse DNS)', '1.2.0.192.in-addr.arpa. IN PTR example.com.'], ['SRV', 33, 'Host and port of a service', '_sip._tcp.example.com. IN SRV 10 60 5060 sip.example.com.'], ['CAA', 257, 'Who may issue certificates for the domain', 'example.com. IN CAA 0 issue "letsencrypt.org"'], ['HTTPS', 65, 'How to reach a website: HTTP/3, addresses, encryption', 'example.com. IN HTTPS 1 . alpn="h3,h2"'], ['SVCB', 64, 'The same for other services', '_dns.example.com. IN SVCB 1 dns.example.com. alpn="dot"'], ['TLSA', 52, 'Fingerprint of a certificate (DANE)', '_25._tcp.mail.example.com. IN TLSA 3 1 1 0123…'], ['DS', 43, 'Links the keys of a zone to its parent (DNSSEC)', 'example.com. IN DS 2371 13 2 1F98…'], ['DNSKEY', 48, 'Public key of a zone (DNSSEC)', 'example.com. IN DNSKEY 257 3 13 mdss…'], ['RRSIG', 46, 'Signature of a record (DNSSEC)', '–'], ['NSEC', 47, 'Proof that a name does not exist (DNSSEC)', '–'], ['NAPTR', 35, 'Rewrites names, used in telephony', '–'], ['SSHFP', 44, 'Fingerprint of an SSH key', 'host IN SSHFP 4 2 9c2f…'], ['LOC', 29, 'Position on Earth', 'example.com. IN LOC 51 30 12 N 0 7 39 W 0m'], ['DNAME', 39, 'Sends a whole branch of names elsewhere', 'old.example.com. IN DNAME new.example.com.'], ['ALIAS', '–', 'Not a real type: some providers offer it as a CNAME for the top of a domain', '–']];
const METHODS: Cell[][] = [['GET', 'Read something', 'Yes', 'Yes', 'Yes', 'No'], ['HEAD', 'Like GET, but only the headers', 'Yes', 'Yes', 'Yes', 'No'], ['POST', 'Create something or start an action', 'No', 'No', 'Only if the answer says so', 'Yes'], ['PUT', 'Replace something as a whole', 'No', 'Yes', 'No', 'Yes'], ['PATCH', 'Change a part', 'No', 'No', 'Only if the answer says so', 'Yes'], ['DELETE', 'Remove something', 'No', 'Yes', 'No', 'Rarely'], ['OPTIONS', 'Ask what is allowed. Browsers send it before some requests (CORS)', 'Yes', 'Yes', 'No', 'Rarely'], ['CONNECT', 'Open a tunnel through a proxy', 'No', 'No', 'No', 'No'], ['TRACE', 'Send back what arrived, for tests. Often turned off', 'Yes', 'Yes', 'No', 'No'], ['QUERY', 'New: read with a body, for long search requests', 'Yes', 'Yes', 'Yes', 'Yes']];
const GREEK: Cell[][] = 'Alpha,Beta,Gamma,Delta,Epsilon,Zeta,Eta,Theta,Iota,Kappa,Lambda,Mu,Nu,Xi,Omicron,Pi,Rho,Sigma,Tau,Upsilon,Phi,Chi,Psi,Omega'.split(',').map((n, i): Cell[] => { const c = 0x3b1 + i + (i > 16 ? 1 : 0); const lo = String.fromCodePoint(c); return [n, lo.toUpperCase(), n === 'Sigma' ? 'σ, ς at the end of a word' : lo, `\\${n === 'Omicron' ? 'mathrm{o}' : n.toLowerCase()}`, `&${n.toLowerCase()};`, ['Angles, significance level', 'Angles, velocity divided by c', 'Photon, Lorentz factor, Euler’s constant', 'Difference (Δ), Dirac delta', 'Small number, permittivity', 'Zeta function, damping', 'Efficiency, viscosity', 'Angle, temperature difference', 'Rarely used', 'Curvature', 'Wavelength, eigenvalue', 'Micro (10⁻⁶), mean, friction', 'Frequency', 'Random variable', 'Not used, looks like o', '3.14159…, product (Π)', 'Density, resistance of a material', 'Standard deviation, sum (Σ)', 'Time constant, torque', 'Rarely used', 'Angle, golden ratio, flux (Φ)', 'Chi-square', 'Wave function', 'Ohm (Ω), angular velocity'][i]]; });
const GIT: Cell[][] = `Start|git init|Make a repository in this folder
Start|git clone <url>|Copy a repository to your computer
Start|git config --global user.name "Name"|Set your name for commits
Save|git status|What has changed
Save|git add <file>|Mark a file for the next commit
Save|git add -p|Choose changes piece by piece
Save|git commit -m "Message"|Save the marked changes
Save|git commit --amend|Change the last commit
Look|git diff|Changes that are not marked yet
Look|git diff --staged|Changes marked for the next commit
Look|git log --oneline --graph|Short history as a graph
Look|git blame <file>|Who changed which line last
Look|git show <commit>|What a commit changed
Look|git log -S "text"|Commits that added or removed a text
Branches|git switch <branch>|Go to a branch
Branches|git switch -c <branch>|Make a branch and go to it
Branches|git branch -d <branch>|Delete a merged branch
Branches|git merge <branch>|Bring a branch into this one
Branches|git rebase <branch>|Put your commits on top of a branch
Branches|git cherry-pick <commit>|Copy one commit here
Share|git remote -v|Show the remote repositories
Share|git fetch|Get news without changing your files
Share|git pull --rebase|Get news and put your commits on top
Share|git push -u origin <branch>|Send a new branch
Share|git push --force-with-lease|Overwrite the remote branch, but not the work of others
Undo|git restore <file>|Throw away changes in a file (cannot be undone)
Undo|git restore --staged <file>|Unmark a file, keep its changes
Undo|git revert <commit>|Undo a commit with a new one. Safe when shared
Undo|git reset --soft HEAD~1|Take back the last commit, keep the changes
Undo|git reset --hard HEAD~1|Throw away the last commit and its changes
Undo|git reflog|Find lost commits: every place HEAD has been
Undo|git clean -nd|Show which unknown files would be deleted
Put aside|git stash|Put changes aside
Put aside|git stash pop|Bring them back
Put aside|git stash list|What is put aside
Tags|git tag -a v1.0.0 -m "Version 1.0.0"|Make a tag
Tags|git push --tags|Send all tags
Search|git bisect start|Find the commit that broke something
Search|git grep "text"|Search all files under version control`.split('\n').map((l) => l.split('|'));
const VIM: Cell[][] = `Modes|i|Write before the cursor
Modes|a|Write after the cursor
Modes|o|Write on a new line below
Modes|Esc|Back to normal mode
Modes|v|Mark letters
Modes|V|Mark whole lines
Modes|Ctrl+v|Mark a block
Save and quit|:w|Save
Save and quit|:q|Quit
Save and quit|:q!|Quit without saving
Save and quit|:wq|Save and quit
Move|h j k l|Left, down, up, right
Move|w|Next word
Move|b|Word before
Move|0|Start of the line
Move|$|End of the line
Move|gg|First line
Move|G|Last line
Move|42G|Line 42
Move|Ctrl+d|Half a page down
Move|Ctrl+u|Half a page up
Move|%|Matching bracket
Move|f x|To the next x in the line
Change|x|Delete a letter
Change|dd|Delete the line
Change|D|Delete to the end of the line
Change|yy|Copy the line
Change|p|Paste after the cursor
Change|u|Undo
Change|Ctrl+r|Redo
Change|.|Repeat the last change
Change|ciw|Replace the word
Change|ci"|Replace the text in quotes
Change|>>|Indent the line
Change|J|Join with the next line
Change|~|Switch between small and capital
Search|/text|Search forwards
Search|n|Next hit
Search|N|Hit before
Search|*|Search the word under the cursor
Search|:%s/old/new/g|Replace everywhere
Search|:%s/old/new/gc|Replace everywhere, ask each time
Search|:noh|Stop marking the hits
Windows|:e file|Open a file
Windows|:vs file|Open beside this one
Windows|Ctrl+w w|Next window
Windows|:ls|Open files`.split('\n').map((l) => { const [a, ...r] = l.split('|'); return [a, r.slice(0, -1).join('|'), r[r.length - 1]]; });
const LINUX: Cell[][] = `Files|ls -lah|List files with size and rights
Files|cp -r <from> <to>|Copy a folder
Files|mv <from> <to>|Move or rename
Files|rm -i <file>|Delete, asking first
Files|mkdir -p a/b/c|Make folders with their parents
Files|ln -s <target> <name>|Make a link
Files|find . -name "*.log" -mtime +7|Log files older than 7 days
Files|rsync -avh <from>/ <to>/|Copy only what has changed
Text|cat <file>|Show a file
Text|less <file>|Read page by page, q to quit
Text|tail -f <file>|Follow a log
Text|grep -rn "text" .|Search in all files, with line numbers
Text|sed -i 's/old/new/g' <file>|Replace in a file
Text|awk '{print $2}' <file>|Show the second column
Text|sort <file> | uniq -c | sort -rn|Count equal lines
Text|wc -l <file>|Count lines
Disk|df -h|Free space
Disk|du -sh * | sort -h|Size of each folder
Disk|lsblk|Disks and partitions
Processes|ps aux | grep <name>|Find a process
Processes|top|What uses processor and memory
Processes|kill <pid>|Ask a process to stop
Processes|kill -9 <pid>|Stop it at once
Processes|nohup <command> &|Go on after logging out
Processes|systemctl status <service>|State of a service
Processes|journalctl -u <service> -f|Follow the log of a service
Network|ip addr|Addresses of this computer
Network|ss -tulpn|Which program listens on which port
Network|curl -I <url>|Only the headers of an address
Network|dig +short <domain>|Ask DNS
Network|ping -c 4 <host>|Is a host there?
Network|scp <file> user@host:/path|Copy to another computer
Rights|chmod 644 <file>|Read for all, write for the owner
Rights|chmod +x <file>|Make a file a program
Rights|chown user:group <file>|Change the owner
Rights|sudo !!|Run the last command as administrator
Archives|tar -czf a.tar.gz <folder>|Pack a folder
Archives|tar -xzf a.tar.gz|Unpack
Archives|unzip a.zip -d <folder>|Unpack a ZIP
System|uname -a|Kernel and architecture
System|free -h|Memory
System|uptime|How long it has been running, and load
System|crontab -e|Edit timed jobs
System|history | grep <text>|Find an earlier command`.split('\n').map((l) => { const [a, ...r] = l.split('|'); return [a, r.slice(0, -1).join('|'), r[r.length - 1]]; });

const q = (hint: string) => text('q', 'Search', '', { optional: true, placeholder: hint });
const lookup = (rows: Cell[][], headers: string[], caption: string, hint: string, about: Specs[string]['about']): Specs[string] => ({ fields: [q(hint)], run: ({ s }) => find(rows, headers, s.q, caption), about });

const specs: Specs = {
  'ipv4-address-converter': {
    lead: false,
    fields: [text('a', 'IPv4 address or number', '192.168.1.10')],
    run: ({ s }) => {
      const t = s.a.trim().toLowerCase();
      let n: number;
      if (/^\d{1,10}$/.test(t)) n = Number(t);
      else if (/^0x[0-9a-f]{1,8}$/.test(t)) n = parseInt(t.slice(2), 16);
      else if (/^[01]{8}(\.?[01]{8}){3}$/.test(t)) n = parseInt(t.replace(/\./g, ''), 2);
      else n = parseIpv4(t);
      if (n > 0xffffffff) throw new Error('The largest IPv4 number is 4,294,967,295.');
      const o = [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
      return { rows: [['Address', formatIpv4(n)], ['Decimal', { show: big(n), copy: String(n) }], ['Hex', `0x${n.toString(16).padStart(8, '0').toUpperCase()}`], ['Binary', o.map((x) => x.toString(2).padStart(8, '0')).join('.')], ['Octal', o.map((x) => `0${x.toString(8)}`).join('.')], ['As IPv6', `::ffff:${formatIpv4(n)}`], ['Class', o[0] < 128 ? 'A' : o[0] < 192 ? 'B' : o[0] < 224 ? 'C' : o[0] < 240 ? 'D' : 'E'], ['Use', KINDS.find(([c]) => inside(n, parseIpv4Cidr(c)))?.[1] ?? 'Public internet'], ['Reverse DNS', `${[...o].reverse().join('.')}.in-addr.arpa`]] };
    },
    about: {
      seo: 'IPv4 Converter: Decimal, Hex, Binary, Octal',
      intro: 'An IPv4 converter that turns an address into its decimal number, hex, binary and octal form and back, and says whether it is private or public.',
      notes: ['An IPv4 address is one number with 32 bits, written as four parts of 8 bits.', 'Databases and log files often store the decimal number.', 'You can enter any of the forms: 192.168.1.10, 3232235786, 0xC0A8010A or binary.'],
      example: '192.168.1.10\n3,232,235,786',
      faq: [['How is the number worked out?', 'First part × 16,777,216, second × 65,536, third × 256, plus the fourth.'], ['Do classes still matter?', 'No. Since 1993 networks have any size, written as a prefix such as /24.'], ['Can I look up who owns an address?', 'Not here, since nothing leaves your browser. Use a whois service.']],
    },
  },
  'ipv6-expander': {
    fields: [text('a', 'IPv6 address', '2001:db8::ff00:42:8329')],
    run: ({ s }) => {
      const n = parseIpv6(s.a.trim().replace(/\/\d+$/, '').replace(/^\[|\]$/g, ''));
      const top = Number(n >> 112n);
      const use = n === 0n ? 'No address yet (unspecified)' : n === 1n ? 'This computer (loopback)' : (n >> 32n) === 0xffffn ? 'IPv4 address in IPv6 form' : (n >> 96n) === 0x20010db8n ? 'For examples' : (top & 0xffc0) === 0xfe80 ? 'Link-local' : (top & 0xfe00) === 0xfc00 ? 'Private (unique local)' : (top & 0xff00) === 0xff00 ? 'Multicast' : (top & 0xe000) === 0x2000 ? 'Public internet' : 'Reserved';
      const hex = n.toString(16).padStart(32, '0');
      return { rows: [['Short', shortIpv6(n)], ['Full', longIpv6(n)], ['Use', use], ['Decimal', n.toString()], ['Reverse DNS', `${[...hex].reverse().join('.')}.ip6.arpa`], ...(((n >> 32n) === 0xffffn ? [['IPv4', formatIpv4(Number(n & 0xffffffffn))]] : []) as [string, Cell][])] };
    },
    about: {
      seo: 'IPv6 Expander and Compressor (RFC 5952)',
      intro: 'An IPv6 expander that writes an address in full or in its shortest form, tells what kind of address it is and gives the name for reverse DNS.',
      notes: ['Leading zeros in a group may be left out, and one run of zero groups may become ::.', 'The standard RFC 5952 asks for small letters and for the longest run to be shortened.', 'Brackets and a prefix such as /64 are ignored.'],
      example: '2001:db8::1\n2001:0db8:0000:0000:0000:0000:0000:0001',
      faq: [['Why may :: appear only once?', 'With two of them nobody could tell how many zeros each stands for.'], ['Are both forms the same address?', 'Yes. Compare addresses only after bringing them into the same form.'], ['What does fe80 mean?', 'An address that works only within the same network cable or Wi-Fi.']],
    },
  },
  'subnet-cheat-sheet': {
    fields: [q('24, 255.255.255.0 or 500 hosts')],
    run: ({ s }) => {
      const w = s.q.trim().toLowerCase();
      const hosts = /^(\d{1,10})\s*hosts?$/.exec(w);
      const rows: Cell[][] = Array.from({ length: 33 }, (_, p) => { const size = ipv4BlockSize(p); const m = ipv4Mask(p); return [`/${p}`, formatIpv4(m), formatIpv4(~m >>> 0), big(size), big(p >= 31 ? size : size - 2), p <= 24 ? `${big(2 ** (24 - p))} × /24` : `1/${2 ** (p - 24)} of a /24`]; });
      if (hosts) { const p = [...Array(33).keys()].reverse().find((x) => (x >= 31 ? ipv4BlockSize(x) : ipv4BlockSize(x) - 2) >= Number(hosts[1])); if (p === undefined) throw new Error('No IPv4 network holds that many hosts.'); return { rows: [['Smallest network', `/${p}`], ['Mask', formatIpv4(ipv4Mask(p))], ['Room for', `${big(p >= 31 ? ipv4BlockSize(p) : ipv4BlockSize(p) - 2)} hosts`]], table: { caption: 'Subnets', head: ['Prefix', 'Mask', 'Wildcard', 'Addresses', 'Hosts', 'Compared'], rows: [rows[p]] } }; }
      const hit = w ? rows.filter((r) => (/^\/?\d{1,2}$/.test(w) ? r[0] === `/${w.replace('/', '')}` : r.slice(1, 3).some((c) => String(c).startsWith(w)) )) : rows;
      return { rows: [['Entries', hit.length]], table: { caption: 'Subnets', head: ['Prefix', 'Mask', 'Wildcard', 'Addresses', 'Hosts', 'Compared'], rows: hit }, note: hit.length ? undefined : 'Search for a prefix (24), a mask (255.255.255.0) or a number of hosts (500 hosts).' };
    },
    about: {
      seo: 'Subnet Mask Cheat Sheet: /0 to /32',
      intro: 'A subnet cheat sheet with all IPv4 prefixes from /0 to /32, their masks, wildcard masks and hosts, and the smallest network for a number of hosts.',
      notes: ['Two addresses of each network are not for hosts: the first names the network, and the last reaches everyone.', 'A /31 has two usable addresses and is meant for links between two routers.', 'The wildcard mask is the reverse of the mask. Cisco access lists use it.'],
      example: '500 hosts\n/23, 255.255.254.0',
      faq: [['What does /24 mean?', 'The first 24 of 32 bits name the network. The other 8 bits give 256 addresses.'], ['Why does AWS give me fewer addresses?', 'AWS keeps five of each subnet, so a /24 has 251.'], ['How do I split a network?', 'With the CIDR splitter, or the VLSM calculator for unequal parts.']],
    },
  },
  'vlsm-calculator': {
    lead: false,
    fields: [text('n', 'Network', '192.168.0.0/22'), area('h', 'Subnets: name and hosts', 'Office 200\nGuests 100\nServers 25\nLink 2', { rows: 6 })],
    run: ({ s }) => {
      const b = parseIpv4Cidr(s.n);
      const want = linesOf(s.h).filter((l) => l.trim()).map((l, i) => { const m = /^\s*(.*?)[\s:,;=]*(\d{1,10})\s*(?:hosts?)?\s*$/i.exec(l); if (!m || !Number(m[2])) throw new Error(`Line ${i + 1} needs a name and a number of hosts, such as Office 200.`); return { name: m[1].trim() || `Subnet ${i + 1}`, hosts: Number(m[2]) }; });
      if (!want.length || want.length > 1000) throw new Error('Enter between 1 and 1,000 subnets.');
      const end = b.network + ipv4BlockSize(b.prefix);
      let at = b.network;
      const list = want.map((w) => { let p = 32; while (p > 0 && (p >= 31 ? ipv4BlockSize(p) : ipv4BlockSize(p) - 2) < w.hosts) p--; return { ...w, p }; }).sort((x, y) => x.p - y.p);
      const rows = list.map((w): Cell[] => {
        const size = ipv4BlockSize(w.p);
        if (at + size > end) throw new Error(`The network is too small. ${w.name.slice(0, 40)} with ${big(w.hosts)} hosts no longer fits.`);
        const x = ipv4Subnet({ network: at, prefix: w.p });
        at += size;
        return [w.name, w.hosts, x.cidr, formatIpv4(ipv4Mask(w.p)), `${x.firstHost} – ${x.lastHost}`, x.broadcast, x.usable - w.hosts];
      });
      return { rows: [['Addresses used', `${big(at - b.network)} of ${big(end - b.network)}`], ['Free from', at < end ? formatIpv4(at) : 'Nothing left']], table: { caption: 'Subnets, largest first', head: ['Name', 'Hosts', 'Network', 'Mask', 'Range', 'Broadcast', 'Spare'], rows }, note: b.aligned ? undefined : `The address was not the start of the network, so ${cidr(b)} is used.` };
    },
    about: {
      seo: 'VLSM Calculator: Subnets of Different Sizes',
      intro: 'A VLSM calculator that splits a network into subnets of different sizes, just large enough for the hosts you need, with mask, range and broadcast.',
      notes: ['The largest subnets are placed first. That way nothing overlaps and no gaps arise.', 'Each subnet grows to the next power of two, less two addresses.', 'Count the router as a host, and leave room to grow.'],
      example: '192.168.0.0/22, office 200, guests 100\n192.168.0.0/24 and 192.168.1.0/25',
      faq: [['What does VLSM mean?', 'Variable-length subnet masking: subnets of one network may have different prefixes.'], ['Why does 2 hosts give a /31?', 'A /31 has two usable addresses between two routers. If your devices do not support it, ask for 3 hosts.'], ['How do I split into equal parts?', 'With the CIDR splitter.']],
    },
  },
  'cidr-merger': {
    fields: [area('l', 'Networks, addresses or ranges', '10.0.0.0/25\n10.0.0.128/25\n10.0.1.0/24\n10.0.1.77\n192.168.1.10 - 192.168.1.20')],
    run: ({ s }) => {
      const b = blocksOf(s.l);
      if (!b.length) throw new Error('Enter at least one network.');
      const m = merged(b);
      return { rows: [['Before', b.length], ['After', m.length], ['Addresses', big(m.reduce((a, x) => a + ipv4BlockSize(x.prefix), 0))]], text: m.map(cidr).join('\n'), textLabel: 'Merged', file: 'networks.txt' };
    },
    about: {
      seo: 'CIDR Merger: Aggregate and Summarize Networks',
      intro: 'A CIDR merger that joins neighbouring and overlapping IPv4 networks, single addresses and ranges into the shortest list that covers exactly the same.',
      notes: ['Nothing is added: the result holds the same addresses as your list.', 'Two /25 beside each other become one /24, but only if the first starts on an even border.', 'Short lists make firewalls and routing tables faster and easier to read.'],
      example: '10.0.0.0/25 and 10.0.0.128/25\n10.0.0.0/24',
      faq: [['Can I paste a blocklist?', 'Yes, thousands of lines. Remove comments first.'], ['Is this the same as a supernet?', 'Not quite. A supernet may also cover addresses you did not list.'], ['Does it take IPv6?', 'No, only IPv4.']],
    },
  },
  'ip-in-subnet-checker': {
    fields: [area('i', 'Addresses, one per line', '10.1.2.3\n192.168.5.9\n8.8.8.8', { rows: 5 }), area('n', 'Networks, one per line', '10.0.0.0/8\n192.168.0.0/16', { rows: 5 })],
    run: ({ s }) => {
      const nets = blocksOf(s.n);
      if (!nets.length) throw new Error('Enter at least one network.');
      const ips = linesOf(s.i).map((l) => l.trim()).filter(Boolean).map((l) => { try { return parseIpv4(l); } catch (e) { throw new Error(`${l.slice(0, 40)}: ${(e as Error).message}`); } });
      if (nets.length * ips.length > 2e7) throw new Error('That is too much to check at once. Split the lists.');
      const yes = 'Yes';
      const rows = ips.map((ip): Cell[] => { const m = nets.filter((b) => inside(ip, b)).sort((a, b) => b.prefix - a.prefix)[0]; return [formatIpv4(ip), m ? yes : 'No', m ? cidr(m) : '–']; });
      return { rows: [['Inside', `${rows.filter((r) => r[1] === yes).length} of ${rows.length}`]], table: { caption: 'Result', head: ['Address', 'Inside', 'Closest network'], rows } };
    },
    about: {
      seo: 'IP in Subnet Checker: Is an IP in a CIDR Range?',
      intro: 'An IP in subnet checker that tells for a whole list of IPv4 addresses whether each lies in one of your networks, and which one fits it closest.',
      notes: ['An address is inside if its first bits, as many as the prefix says, equal those of the network.', 'Of several networks the smallest is shown, as a router would choose.', 'Networks may also be written as ranges: 10.0.0.5 - 10.0.0.20.'],
      example: '10.1.2.3 in 10.0.0.0/8\nYes',
      faq: [['What is this good for?', 'For firewall rules, allowlists and to find out where an address in a log comes from.'], ['Does it take IPv6?', 'No, only IPv4.'], ['How do I do that in code?', 'In Python: ipaddress.ip_address(a) in ipaddress.ip_network(n).']],
    },
  },
  'reverse-dns-generator': {
    fields: [text('a', 'Address or network', '192.0.2.0/29'), text('h', 'Host name', 'host-{ip}.example.com', { hint: '{ip} becomes the address with hyphens.' }), num('t', 'TTL (seconds)', 3600, { min: 0, max: 2147483647, int: true })],
    run: ({ n, s }) => {
      const h = s.h.trim().replace(/\.$/, '');
      if (!/^[a-z0-9{}_.-]+$/i.test(h) || h.length > 200) throw new Error('The host name may hold only letters, digits, hyphens and dots.');
      if (s.a.includes(':')) {
        const x = parseIpv6(s.a.trim().replace(/\/128$/, ''));
        const name = `${[...x.toString(16).padStart(32, '0')].reverse().join('.')}.ip6.arpa`;
        return { rows: [['Name', name]], text: `${name}. ${n.t} IN PTR ${h.replace(/\{ip\}/g, longIpv6(x).replace(/:/g, '-'))}.`, textLabel: 'Record' };
      }
      const b = parseIpv4Cidr(s.a);
      if (b.prefix < 22) throw new Error('Networks up to a /22 (1,024 addresses) can be listed. Split larger ones.');
      const size = ipv4BlockSize(b.prefix);
      const name = (ip: number) => `${formatIpv4(ip).split('.').reverse().join('.')}.in-addr.arpa`;
      const zones = [...new Set(Array.from({ length: Math.max(1, size / 256) }, (_, i) => name(b.network + i * 256).split('.').slice(1).join('.')))];
      return { rows: [['Zone', zones.join(', ')], ['Records', size]], text: Array.from({ length: size }, (_, i) => `${name(b.network + i)}. ${n.t} IN PTR ${h.replace(/\{ip\}/g, formatIpv4(b.network + i).replace(/\./g, '-'))}.`).join('\n'), textLabel: 'Records', file: 'reverse.zone' };
    },
    about: {
      seo: 'Reverse DNS (PTR) Record Generator',
      intro: 'A reverse DNS generator that writes the in-addr.arpa or ip6.arpa name of an address, and all PTR records of a network with your own host names.',
      notes: ['For reverse DNS the parts of the address are turned around: 192.0.2.1 becomes 1.2.0.192.in-addr.arpa.', 'The owner of the address block sets the record, which is mostly your provider.', 'Mail servers need one. Many receivers refuse mail without it.'],
      example: '192.0.2.1\n1.2.0.192.in-addr.arpa',
      faq: [['How do I check my record?', 'Run dig -x 192.0.2.1 +short.'], ['Must both directions match?', 'For mail, yes. The name should lead back to the same address.'], ['What about networks smaller than /24?', 'The provider hands them over with CNAME records, as RFC 2317 describes.']],
    },
  },
  'eui-64-calculator': {
    fields: [text('m', 'MAC address', '00:1A:2B:3C:4D:5E'), text('p', 'Prefix', '2001:db8:1:2::/64')],
    run: ({ s }) => {
      const mac = formatMacAddress(s.m).forms[3][0];
      const p = parseIpv6(s.p.trim().replace(/\/\d+$/, ''));
      const len = /\/(\d+)$/.exec(s.p.trim())?.[1];
      if (len && Number(len) > 64) throw new Error('EUI-64 needs a prefix of 64 bits or less.');
      if (p & 0xffffffffffffffffn) throw new Error('The second half of the prefix must be empty, such as 2001:db8:1:2::/64.');
      const id = (BigInt(`0x${mac.slice(0, 6)}fffe${mac.slice(6)}`)) ^ (0x02n << 56n);
      return { rows: [['Address', shortIpv6(p | id)], ['Link-local address', shortIpv6((0xfe80n << 112n) | id)], ['Interface part', groups(id).slice(4).map((x) => x.padStart(4, '0')).join(':')], ['Full address', longIpv6(p | id)]] };
    },
    about: {
      seo: 'EUI-64 Calculator: IPv6 Address from MAC',
      intro: 'An EUI-64 calculator that builds the IPv6 address a device gives itself from its MAC address and the network prefix, and its link-local address.',
      notes: ['The MAC address is split in the middle, and ff:fe is put between the halves.', 'Then the seventh bit of the first byte is turned round, so 00 becomes 02.', 'Computers and phones now mostly use random addresses, so that they cannot be followed.'],
      example: '00:1A:2B:3C:4D:5E\nfe80::21a:2bff:fe3c:4d5e',
      faq: [['Can I get the MAC back from an address?', 'Yes, if ff:fe is in the middle: take it out and turn the bit round again.'], ['Who still uses EUI-64?', 'Routers, printers and many small devices.'], ['What is a link-local address?', 'One that starts with fe80 and works only in the same network.']],
    },
  },
  'mac-address-generator': {
    fields: [num('n', 'How many', 5, { min: 1, max: 1000, int: true }), text('p', 'Starts with', '', { optional: true, hint: 'Such as 52:54:00 for QEMU. Blank for a private address.' }), select('f', 'Write as', [[':', '02:1a:2b'], ['-', '02-1A-2B'], ['.', '021a.2b3c'], ['none', '021a2b']])],
    action: 'New addresses',
    run: ({ n, s }) => {
      const p = s.p.replace(/[\s:.-]/g, '').toLowerCase();
      if (!/^[0-9a-f]*$/.test(p) || p.length > 11 || p.length % 2) throw new Error('Start with one to five pairs of hex digits, such as 52:54:00.');
      const seen = new Set<string>();
      const room = p.length ? 16 ** (12 - p.length) : 2 ** 46;
      if (n.n > room) throw new Error(`Only ${room} addresses start like that.`);
      while (seen.size < n.n) {
        // ponytail: retries on repeats, which is slow only when nearly all 256 endings are asked for.
        let h = p || ((randomInt(256) & 0xfc) | 2).toString(16).padStart(2, '0');
        while (h.length < 12) h += randomInt(256).toString(16).padStart(2, '0');
        seen.add(h);
      }
      return { text: [...seen].map((h) => (s.f === '.' ? h.match(/.{4}/g)!.join('.') : s.f === 'none' ? h : s.f === '-' ? h.toUpperCase().match(/../g)!.join('-') : h.match(/../g)!.join(':'))).join('\n'), textLabel: 'MAC addresses' };
    },
    about: {
      seo: 'MAC Address Generator (Random, Private)',
      intro: 'A MAC address generator that makes random private addresses for virtual machines, tests and labs, or addresses with a prefix of your choice.',
      notes: ['Without a prefix the second digit is 2, 6, A or E. These mark addresses that no maker has given out.', 'Known prefixes: 52:54:00 for QEMU and KVM, 00:50:56 for VMware, 08:00:27 for VirtualBox.', 'Two devices in one network must never share an address.'],
      example: '02:1a:2b:3c:4d:5e\nA private address',
      faq: [['Can I change the MAC of my device?', 'Mostly yes, in the network settings. Phones do it by themselves for each Wi-Fi.'], ['Do MAC addresses leave my network?', 'No. Beyond your router only the IP address is seen.'], ['Are the addresses unique?', 'Within the list, yes. In your network a clash is very unlikely.']],
    },
  },
  'ipv6-ula-generator': {
    fields: [num('n', 'Networks to show', 4, { min: 1, max: 256, int: true })],
    action: 'New prefix',
    run: ({ n }) => {
      const id = Array.from({ length: 5 }, () => BigInt(randomInt(256))).reduce((a, b) => (a << 8n) | b, 0n);
      const p = ((0xfdn << 40n) | id) << 80n;
      return { rows: [['Prefix', `${shortIpv6(p)}/48`], ['Networks in it', '65,536 × /64']], text: Array.from({ length: n.n }, (_, i) => `${shortIpv6(p | (BigInt(i) << 64n))}/64`).join('\n'), textLabel: 'First networks' };
    },
    about: {
      seo: 'IPv6 ULA Generator: Private fd00::/8 Prefix',
      intro: 'An IPv6 ULA generator that draws a random private /48 prefix as RFC 4193 asks, and lists the first /64 networks for your home, office or VPN.',
      notes: ['Unique local addresses start with fd and are the counterpart to 10.0.0.0/8 and 192.168.0.0/16.', 'The next 40 bits are random, so that two networks can be joined later without a clash.', 'Such addresses are not reachable from the internet.'],
      example: 'fd12:3456:789a::/48\n65,536 networks',
      faq: [['Why not just use fd00::/48?', 'Because others do as well. A VPN between two such networks would not work.'], ['Do I still need public addresses?', 'Yes, to reach the internet. A device can have both.'], ['Should I keep the prefix?', 'Yes, write it down and use it in the whole network.']],
    },
  },
  'umask-calculator': {
    fields: [text('u', 'umask', '022')],
    run: ({ s }) => {
      const t = s.u.trim();
      if (!/^0?[0-7]{1,4}$/.test(t)) throw new Error('A umask has up to four digits from 0 to 7, such as 022.');
      const u = parseInt(t, 8) & 0o777;
      const rwx = (m: number) => [6, 3, 0].map((k) => ['r', 'w', 'x'].map((c, i) => ((m >> k) & (4 >> i) ? c : '-')).join('')).join('');
      const [f, d] = [0o666 & ~u, 0o777 & ~u];
      const say = (m: number, k: number) => { const x = (m >> k) & 7; return x ? [x & 4 && 'read', x & 2 && 'write', x & 1 && 'open'].filter(Boolean).join(', ') : 'nothing'; };
      return { rows: [['New files', `${f.toString(8).padStart(3, '0')}  ${rwx(f)}`], ['New folders', `${d.toString(8).padStart(3, '0')}  ${rwx(d)}`], ['Symbolic', `u=${rwx(d).slice(0, 3).replace(/-/g, '')},g=${rwx(d).slice(3, 6).replace(/-/g, '')},o=${rwx(d).slice(6).replace(/-/g, '')}`]], table: { caption: 'In a new folder', head: ['Who', 'May'], rows: [['Owner', say(d, 6)], ['Group', say(d, 3)], ['Everyone else', say(d, 0)]] }, note: u & 2 ? undefined : 'Everyone on the system can change new files. Use 022 or 027 instead.', tone: u & 2 ? undefined : 'error' };
    },
    about: {
      seo: 'Umask Calculator: Default File Permissions',
      intro: 'A umask calculator that shows which rights new files and folders get on Linux and macOS, as numbers, as letters and in plain words.',
      notes: ['The umask names the rights to take away. Files start from 666, folders from 777.', '022 lets others read, 027 shuts out everyone but the group, and 077 leaves only you.', 'It changes nothing for files that already exist. Use chmod for them.'],
      example: '022\nFiles 644, folders 755',
      faq: [['How do I set it for good?', 'Write umask 027 into ~/.profile or ~/.zshrc.'], ['Why are new files never executable?', 'Files start from 666, without the right to run. Add it with chmod +x.'], ['What is the usual value?', '022 on most systems, and 002 where users work in groups.']],
    },
  },
  'language-codes': lookup(LANGS, ['ISO 639-1', 'ISO 639-2', 'Language', 'Own name', 'Direction'], 'Languages', 'German, de or 中文', {
    seo: 'Language Codes List (ISO 639-1 and 639-2)',
    intro: 'A searchable list of language codes with two and three letters (ISO 639-1 and 639-2), the English name, the own name and the writing direction.',
    notes: ['Use the two-letter code in HTML: `<html lang="de">`.', 'Add a country where it matters: en-GB, pt-BR, de-AT.', 'For Chinese the script counts more than the country: zh-Hans or zh-Hant.'],
    example: 'German\nde, deu',
    faq: [['Is it en-UK or en-GB?', 'en-GB. GB is the country code of the United Kingdom.'], ['Why are there two codes for some languages in ISO 639-2?', 'An older set for libraries, such as ger, stands beside the usual one, deu. The list shows the usual one.'], ['My language is missing. Why?', 'Only languages with a two-letter code are listed, about 140 of them. Thousands more have a three-letter code.']],
  }),
  'file-signatures': {
    fields: [q('png, PK or 25 50 44 46')],
    run: ({ s }) => {
      const w = s.q.trim();
      const hex = w.replace(/^0x/i, '').replace(/[\s,]+(0x)?/gi, '');
      const asHex = /^[0-9a-f]{4,}$/i.test(hex) && hex.length % 2 === 0;
      const bytes = asHex ? hex.toLowerCase() : [...w].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
      const hit = w ? SIG.filter((r) => { const h = String(r[1]).replace(/ /g, '').toLowerCase(); const all = [...h].every((c, i) => c === '?' || bytes[i] === undefined || c === bytes[i]); return (bytes.length >= 4 && r[2] === 0 && all && (bytes.length >= 6 || h.length >= bytes.length)) || (!asHex && [r[0], r[3]].some((c) => String(c).toLowerCase().includes(w.toLowerCase()))); }) : SIG;
      return { rows: [['Entries', hit.length]], table: { caption: 'Signatures', head: ['Ending', 'First bytes (hex)', 'At byte', 'Kind'], rows: hit }, note: hit.length ? undefined : 'Nothing matches. Search for an ending such as pdf, or the first bytes of the file.' };
    },
    about: {
      seo: 'File Signatures List: Magic Numbers in Hex',
      intro: 'A searchable list of file signatures, the magic numbers at the start of a file that show its real type, whatever its name and ending say.',
      notes: ['Look at the first bytes with the hex viewer, or run `xxd file | head -1`, and paste them here.', '?? stands for any byte. Formats based on RIFF hold their size there.', 'docx, xlsx, apk and epub are ZIP archives, so they start with PK.'],
      example: '89 50 4E 47\nPNG image',
      faq: [['Is the signature proof of the type?', 'It is a strong hint. A file can still be broken or hide other content.'], ['Why does my text file have none?', 'Plain text needs no signature. Only some begin with a byte order mark.'], ['How do I check uploads on a server?', 'Compare the first bytes, not the name. The Unix command file does the same.']],
    },
  },
  'linux-signals': lookup(SIGNALS, ['Signal', 'Number', 'Exit code', 'What happens', 'Meaning'], 'Signals', 'SIGTERM, 9 or Ctrl+C', {
    seo: 'Linux Signals List: SIGTERM, SIGKILL, SIGHUP',
    intro: 'A searchable list of the 31 Linux signals with number, exit code, default action and meaning, from SIGHUP over SIGKILL and SIGTERM to SIGSYS.',
    notes: ['A program ended by a signal has the exit code 128 plus the number: 137 is SIGKILL, 143 is SIGTERM.', 'SIGKILL and SIGSTOP cannot be caught. Any other signal can be handled by the program.', 'The numbers are those of x86 and ARM. macOS and some processors differ from 7 on.'],
    example: 'SIGTERM\n15, exit code 143',
    faq: [['What is the difference between SIGTERM and SIGKILL?', 'SIGTERM asks, so the program can save its work. SIGKILL ends it without a word.'], ['Why does my container stop with 137?', 'It was killed, mostly because it used more memory than allowed.'], ['How do I send a signal?', 'kill -TERM 1234, or kill -15 1234.']],
  }),
  'exit-codes': lookup(EXIT, ['Code', 'Meaning'], 'Exit codes', '127 or permission', {
    seo: 'Exit Codes List: 1, 126, 127, 137, 139, 143',
    intro: 'A searchable list of exit codes for shell, Docker and programs, from 0 and 1 over 127 (command not found) to 137, 139 and 143, with their causes.',
    notes: ['0 means success, and anything else an error.', 'Codes above 128 mostly mean that a signal ended the program: code minus 128 is its number.', 'Show the last code with `echo $?`.'],
    example: '137\nEnded by signal 9 (SIGKILL)',
    faq: [['What does exit code 1 tell me?', 'Only that something went wrong. Read the output of the program.'], ['What is code 139?', 'A crash: the program touched memory that is not its own (SIGSEGV).'], ['Which code should my script return?', '0 for success, 1 for errors and 2 for wrong use. That is what others expect.']],
  }),
  'dns-record-types': lookup(DNS, ['Type', 'Number', 'What it holds', 'Example'], 'Record types', 'MX or mail', {
    seo: 'DNS Record Types List with Examples',
    intro: 'A searchable list of DNS record types with number, purpose and example, from A, CNAME, MX and TXT to CAA, HTTPS, TLSA and the types of DNSSEC.',
    notes: ['Most domains need only A, AAAA, CNAME, MX, TXT and NS.', 'A dot at the end of a name means that it is complete. Without it the domain is added.', 'A CNAME cannot stand beside other records of the same name.'],
    example: 'MX\nMail server with a priority',
    faq: [['How do I see the records of a domain?', 'Run dig example.com MX +short, or nslookup on Windows.'], ['How long do changes take?', 'Up to the TTL of the old record. Lower it a day before a move.'], ['Why can I not set a CNAME for example.com itself?', 'The top of a domain holds NS and SOA, and a CNAME allows no neighbours. Use A records or the ALIAS of your provider.']],
  }),
  'http-methods': lookup(METHODS, ['Method', 'Purpose', 'Safe', 'Idempotent', 'Cached', 'Body'], 'Methods', 'PUT or replace', {
    seo: 'HTTP Methods List: GET, POST, PUT, PATCH',
    intro: 'A list of all HTTP methods with purpose, and whether each is safe, may be repeated, is cached and carries a body, from GET and POST to QUERY.',
    notes: ['Safe means that nothing changes on the server.', 'Idempotent means that sending it twice has the same effect as once, so it can be repeated after an error.', 'POST is neither. Shops use a key for each order, so that no one pays twice.'],
    example: 'PUT\nReplaces, idempotent, not safe',
    faq: [['PUT or PATCH?', 'PUT sends the whole thing, PATCH only what changes.'], ['May a GET request have a body?', 'It is not forbidden, but many servers and proxies drop it.'], ['Why does my browser send OPTIONS?', 'It asks another site whether the real request is allowed. That is CORS.']],
  }),
  'greek-alphabet': lookup(GREEK, ['Name', 'Capital', 'Small', 'LaTeX', 'HTML', 'Often used for'], 'Letters', 'sigma, Ω or angle', {
    seo: 'Greek Alphabet: Symbols, LaTeX, HTML Codes',
    intro: 'The Greek alphabet with all 24 letters, capital and small, to copy, with LaTeX and HTML codes and what each stands for in maths and physics.',
    notes: ['Click a letter to copy it.', 'In LaTeX a capital first letter gives the capital: \\Gamma. Letters that look Latin, such as Alpha, have no command of their own.', 'Sigma has a second small form, ς, at the end of a word.'],
    example: 'pi\nπ, \\pi, &pi;',
    faq: [['How do I type Greek letters?', 'On Windows and Mac add a Greek keyboard. In Word type 03C0 and press Alt+X for π.'], ['Is µ in micrometre the Greek mu?', 'It looks the same, but old character sets have a separate micro sign.'], ['Which letter is the sum sign?', 'Σ, the capital sigma. In formulas it has a sign of its own, ∑.']],
  }),
  'git-cheat-sheet': lookup(GIT, ['Topic', 'Command', 'What it does'], 'Commands', 'undo, branch or stash', {
    seo: 'Git Cheat Sheet: Commands You Can Search',
    intro: 'A Git cheat sheet you can search: the commands for saving, branches, sharing and undoing, each with a short explanation, ready to copy.',
    notes: ['Replace what stands in <angle brackets>.', 'Before you throw anything away, look at `git status` and `git stash`.', 'Never change commits that others already have. Use git revert there.'],
    example: 'undo\ngit restore, git revert, git reset',
    faq: [['How do I undo the last commit but keep my work?', 'git reset --soft HEAD~1.'], ['I have deleted a commit. Is it lost?', 'Mostly not. git reflog lists it for about 90 days.'], ['Merge or rebase?', 'Rebase tidies your own branch. Merge keeps what others have seen as it was.']],
  }),
  'vim-cheat-sheet': lookup(VIM, ['Topic', 'Keys', 'What it does'], 'Keys', 'quit, copy or replace', {
    seo: 'Vim Cheat Sheet: Keys You Can Search',
    intro: 'A Vim cheat sheet you can search: how to quit, save, move, change, search and replace, with the keys for each and a short explanation.',
    notes: ['Press Esc first if you do not know which mode you are in.', 'Most keys take a number: 3dd deletes three lines.', 'Verbs and places combine: d for delete and w for word give dw.'],
    example: 'quit\n:q, :q! and :wq',
    faq: [['How do I get out of Vim?', 'Press Esc, type :q! and press Enter. Changes are lost. :wq saves them.'], ['How do I paste from outside?', 'Type "+p in normal mode, if Vim was built with clipboard support.'], ['Do these keys work elsewhere?', 'Yes, in Neovim, and in VS Code and others with a Vim extension.']],
  }),
  'linux-command-cheat-sheet': lookup(LINUX, ['Topic', 'Command', 'What it does'], 'Commands', 'port, size or unpack', {
    seo: 'Linux Command Cheat Sheet You Can Search',
    intro: 'A Linux cheat sheet you can search: commands for files, text, processes, network, rights and archives, each with a short explanation to copy.',
    notes: ['Replace what stands in <angle brackets>.', 'Most of them also work on macOS. There sed needs -i \'\' and ss does not exist.', '`man command` explains every option.'],
    example: 'port\nss -tulpn',
    faq: [['How do I find out what uses my disk?', 'du -sh * | sort -h in the folder you suspect.'], ['Which program blocks port 3000?', 'sudo ss -tulpn | grep 3000, on macOS lsof -i :3000.'], ['Is rm final?', 'Yes, there is no bin. Use rm -i to be asked.']],
  }),
};

export default specs;
