/**
 * Questions about the site itself, answered in the search box like a sum is:
 * here, at once, with nothing sent anywhere. Each pattern is a whole question
 * about XUtil, never a word a tool could be named with ("free", "share",
 * "offline" inside a longer search). First match wins; tried on the lower-case
 * question without its question mark. Cases in scripts/check-search.mjs.
 */
export interface Help {
  re: RegExp;
  /** A question in English that `re` takes: what a press on this topic's button puts in the box, in every language. */
  key: string;
  q: string;
  a: string;
  /** Where the answer leads: a page, or the request form when there is no `href`. */
  label?: string;
  href?: string;
}

// Sources of patterns, not strings: the translations leave code alone.
const SITE = /(it|this|xutil|this site|the site|this website)/.source;
const MINE = /my (files?|data|photos?|pictures?|images?|pdfs?|documents?|passwords?|text|numbers?)/.source;

export const HELP: Help[] = [
  {
    re: new RegExp(`^(help|support|faq|hilfe|aide|ayuda|aiuto|pomoc|помощь|ヘルプ|帮助|hulp|how (does|do) ${SITE} work|how (do i|to) use ${SITE}|what can (you|${SITE}) do|what is (this|xutil))$`),
    key: 'help',
    q: 'How XUtil works',
    a: 'Type what you have or what you want, such as “merge PDF”, “5 miles in km” or “20% off 85”. The box opens the right tool or gives the answer straight away. You can also ask it about privacy, working offline, languages, saving tools, sharing a result or reporting a problem.',
  },
  {
    re: new RegExp(`^(is|are) (${SITE}|everything|the tools?|these tools|all tools)( really| all| completely)? free|^is there (a|any) (cost|price|charge|fee|limit|catch)|^(do|does|will) (i|${SITE}) (have to |need to )?(pay|cost)|^how much (does|is) ${SITE}( cost)?$|^(do|will) i (need|have) (an account|to sign ?up|to register|to log ?in)|^(are|is) there (any )?(ads|adverts|advertising|limits)|^(pricing|price|free)$`),
    key: 'is it free',
    q: 'Is XUtil free?',
    a: 'Yes. Every tool is free, with no account, no adverts and no limit on how often you use it.',
  },
  {
    re: new RegExp(`^(is|are) (${SITE}|${MINE})( \\w+)? (safe|private|secure|uploaded|stored|saved|sent|kept|shared|tracked)|^(do|does|will|can) (you|${SITE}|anyone) (upload|store|save|keep|send|see|track|collect|log|read|share|sell)|^where (do|does|are|is) ${MINE}( go| stored| sent| kept| saved)?$|^(privacy|privacy policy|tracking|cookies|datenschutz|confidentialité|privacidad|prywatność|конфиденциальность|プライバシー|隐私)$`),
    key: 'are my files private',
    q: 'Are my files and text private?',
    a: 'Yes. Nothing is uploaded. Every tool runs in this browser tab, so what you type and the files you open stay on your device. The site keeps no account and no record of what you do; saved and recent tools are kept in this browser only.',
  },
  {
    re: new RegExp(`(work|works|working|use|used|run|runs|available) (it |this |xutil )?(offline|without (the |an? )?(internet|connection|wi-?fi|network|signal))|^(offline|hors ligne|sin conexión|офлайн|オフライン|离线)$|^(how (do i|to) )?(install|download|get) (the |this |xutil )?(app|site|xutil|it)$|^(is there|do you have|does xutil have) an? (\\w+ )?app|add (it |this |xutil )?to (my |the )?home ?screen|^(app|pwa|install)$`),
    key: 'does it work offline',
    q: 'Does it work offline? Is there an app?',
    a: 'Yes. Once a tool has opened it keeps working without a connection. To keep XUtil as an app, choose Install or Add to Home Screen in your browser’s menu: it opens in its own window and needs no store.',
  },
  {
    re: new RegExp(`^(how (do i|to|can i) )?(change|switch|set|choose|pick) (the |my )?language|^(what|which) languages|^(other |available |supported )?languages?$|^(is|does) ${SITE} (available |work )?in (another|other|my|\\w+) languages?|^translate (the |this )?(site|page|website)$`),
    key: 'which languages',
    q: 'Which languages is XUtil in?',
    a: 'Ten: English, 简体中文, Español, Français, Русский, 日本語, Deutsch, Italiano, Nederlands and Polski. Use the language button at the top of the page, or the list at the foot of it. The page you are on opens in the language you pick.',
  },
  {
    re: new RegExp(`^(how (do i|to|can i) )?(turn on |turn off |enable |disable |switch to |change to |use |get |set )?(the )?(dark|light|night) (mode|theme)$|^(change|switch) (the )?theme$`),
    key: 'dark mode',
    q: 'Dark and light theme',
    a: 'Use the sun or moon button at the top right. XUtil follows your device’s setting until you choose, and remembers your choice in this browser.',
  },
  {
    re: new RegExp(`^(how (do i|to|can i) )?(request|suggest|ask for|propose) (a |an |new |another )*(tool|feature|calculator|converter)|^can you (add|make|build) |^(tool|feature) request$|^(suggestion|suggestions|idea)$|(don.?t|can.?t|cannot|couldn.?t) find (the |a )?(tool|what i need|what i want|it)$|^(a |the )?tool (is )?missing$`),
    key: 'request a tool',
    q: 'Asking for a new tool',
    a: 'Say what it should do and it goes on the list. Anything that can run in a browser, without a server, is fair game.',
    label: 'Request a tool',
  },
  {
    re: new RegExp(`^(how (do i|to|can i) )?(report|found|i found|there is|there.?s) (a |an )?(bug|problem|issue|error|mistake)|(wrong|incorrect) (result|answer|output|number)s?$|^(${SITE}|the (tool|page|calculator|converter)) (is |does )?(not|isn.?t|doesn.?t|won.?t|stopped) (work|load|open)|^(contact|feedback|bug|bugs|email|contact us|get in touch|complaint)$|^how (do|can) i (contact|reach|email)|(talk|speak|write) to (a |the )?(human|person|someone|developer|owner|maker)`),
    key: 'report a problem',
    q: 'Reporting a problem',
    a: 'Each tool has a “Report a problem” link under its explanation, which opens a short form on GitHub. Say what you entered and what came out, without anything private.',
    label: 'Open the form on GitHub',
    href: 'https://github.com/RohitPModani/xutil/issues/new/choose',
  },
  {
    re: new RegExp(`^(how (do i|to|can i) )?(save|bookmark|favou?rite|star|pin|keep) (a |this |the |my )?tools?$|^(saved|favou?rites|bookmarks|my tools|saved tools)$|^where are my (saved|favou?rite|recent) tools`),
    key: 'saved tools',
    q: 'Saving tools',
    a: 'Press Save beside a tool’s name. Saved tools are listed on the home page, in this box while it is empty, and under Saved. They are kept in this browser, not in an account.',
  },
  {
    re: new RegExp(`^(how (do i|to|can i) )?(share|send) (a |my |the |this )?(calculation|result|answer|link)|^(copy|get) (a |the )?link$`),
    key: 'share a result',
    q: 'Sharing a result',
    a: 'Press Copy link above a tool (Share on a phone). On a calculator the link carries the figures and choices you entered, so whoever opens it sees the same result. Text you typed is never put in a link.',
  },
  {
    re: new RegExp(`^(keyboard )?(shortcuts?|hotkeys?)$|^what are the (keyboard )?shortcuts`),
    key: 'keyboard shortcuts',
    q: 'Keyboard shortcuts',
    a: 'Press / or Ctrl K (⌘ K on a Mac) to search from anywhere. The arrow keys choose, Enter opens and Escape closes.',
  },
  {
    re: new RegExp(`^who (made|built|created|makes|owns|runs|is behind|develops) ${SITE}|^(is ${SITE} )?open.?source$|^(the |view |see )?source code$|^(github|about|about xutil|who are you|licen[cs]e)$`),
    key: 'who made this',
    q: 'Who makes XUtil?',
    a: 'XUtil is an open-source project by Rohit Modani, under the MIT licence. The code, the checks for every tool and the list of changes are on GitHub.',
    label: 'XUtil on GitHub',
    href: 'https://github.com/RohitPModani/xutil',
  },
  {
    re: new RegExp(`^(donate|donation|donations|sponsor|tip the developer|buy (me|you) a coffee)$|^(how (can|do) i )?(support|help|donate to|pay for) (the |this )?(project|site|developer|xutil)`),
    key: 'donate',
    q: 'Supporting the project',
    a: 'XUtil is free and has no adverts. If it saved you some time, a coffee keeps it going, and so does telling someone about it.',
    label: 'Buy me a coffee',
    href: 'https://buymeacoffee.com/rohitmodani',
  },
];

const TONGUE = /(english|spanish|french|german|hindi|chinese|japanese|arabic|russian|italian|portuguese|dutch|polish|korean|turkish|urdu|bengali|tamil|marathi)/.source;

/**
 * Jobs that need a server, which no tool here has. Saying so beats offering
 * the nearest tools as if they were the answer. These are not help topics:
 * the "help" reply does not list them.
 */
export const ELSEWHERE: Help[] = [
  {
    re: /^(what(.?s| is) )?my (public |external |own )?ip( address)?$|^(show|find|check|get|see) my (public )?ip|^ip (address )?(lookup|location|checker|finder)|^whois|^(dns|domain|nameserver) (lookup|check|checker)$|^(internet|wi-?fi|broadband|network|connection|download|upload) speed( test| check)?$|^speed ?test (for |of )?(my )?(internet|wi-?fi|broadband|connection)|^ping( test| check)?( (an? |my |the )?(web ?site|server|host|ip( address)?|domain|url))?$|^(web ?site|web ?page|page|site|server) (speed|load(ing)? (speed|time)|response time|uptime|ping)( test| check| checker| tester)?$|^pagespeed( insights| test)?$|^(test|check|measure) (my |an? |the )?(web ?site|web ?page|page|site) (speed|load(ing)? time)$|^(is )?(my |an? |the )?(web ?site|site) (is )?(down|up)( checker| check)?$|^(web ?site )?(uptime|down ?time) (check|checker|monitor)$|^(live |today'?s? |current )?(currency|money|forex|fx) (convert(er|or)|conversion|exchange|calculator|rates?)( rates?)?$|^(currency )?exchange rates?( today)?$|\b(usd|eur|gbp|inr|jpy|cny|aud|cad|chf|aed|sgd|hkd|nzd|sek|nok|dkk|pln|rub|brl|mxn|zar|krw|sar|thb|idr|myr|pkr|bdt|btc|eth) (to|into|in|2|vs) (usd|eur|gbp|inr|jpy|cny|aud|cad|chf|aed|sgd|hkd|nzd|sek|nok|dkk|pln|rub|brl|mxn|zar|krw|sar|thb|idr|myr|pkr|bdt|btc|eth)\b|\b(dollars?|euros?|rupees?|yen|yuan|pesos?|dirhams?|francs?|bitcoin) (to|into|in) (dollars?|euros?|rupees?|yen|yuan|pesos?|dirhams?|francs?|bitcoin|pounds?)\b|\bpounds? (to|into|in) (dollars?|euros?|rupees?|yen|yuan|pesos?|dirhams?|francs?|bitcoin)\b|^(live |today'?s? |current |latest )?(stock|share|crypto|bitcoin|btc|ethereum|gold|silver|oil) (market |exchange )?(prices?|quotes?|charts?|ticker|market|news)( today| live| now)?$|^(the |local |today'?s? |latest |breaking |world |live )*(weather|news)( today| tomorrow| forecast| headlines| now| near me| update)?$|^weather (in|for|at) |^(google|apple|bing|street|world|road|satellite|online) maps?$|^maps$|^maps? of |^(driving )?directions( to| from)?\b|^route planner$|^flight (tracker|status|tracking|radar)|^track (a |my )?(flight|parcel|package|order)|^(live |football |cricket |sports? )+scores?$|^keyword (research|planner|volume|difficulty|ideas|finder|suggestions?)|^search volume|^backlinks?( checker| check| analysis| finder)?$|^domain (authority|rating|availability|age|name search)( checker| check)?$|^(google |keyword |serp )?rank(ing)? (tracker|checker)$|^(ssl|tls|https)( certificate| cert)? (checker|check|test|tester|lookup|expiry|expiration)|^check (my |an? |the )?(ssl|tls)( certificate)?|^email (verifier|verification)|^verify (an? |my |this |the )?emails?( address(es)?)?( exists?)?$|^(check|see|test) if (an? |this |my )?email (address )?(exists|is real|works)|^(seo|site|website) (audit|auditor|crawler|crawl)( tool)?$|(instagram|tiktok|facebook|twitter|youtube|snapchat|linkedin|whatsapp|telegram) (story|stories|profile|reels?|account|followers?|subscribers?|views?|likes?) (viewer|counter|count|checker|tracker|analytics|stats)|who viewed my (profile|story|instagram)/,
    key: 'what is my ip',
    q: 'Looking something up on the internet',
    a: 'XUtil cannot do this. Anything that has to be looked up, such as your public IP address, a domain, a website’s speed, today’s prices and exchange rates, the weather or the news, comes from a server, and nothing you do here leaves your browser.',
  },
  {
    re: new RegExp(`^(google )?translat(e|or|ion)( this| text| a| my| from| to| into)* ${TONGUE}|${TONGUE} (to|into|2) ${TONGUE}|^(google translate|language translator|translate (a )?(text|sentence|document|page|website))$`),
    key: 'translate english to spanish',
    q: 'Translating between languages',
    a: 'XUtil cannot translate between languages. That takes a server or a very large model, and every tool here runs in your browser alone.',
  },
  {
    re: /(youtube|instagram|tiktok|facebook|twitter|vimeo|reels?|shorts)( videos?)? (to|into|2|as) (mp3|mp4|wav|gif|audio)|(download|save|rip|grab) (a |an |the |my |from )?(youtube|instagram|tiktok|facebook|twitter|vimeo|reels?)|(youtube|instagram|tiktok|facebook|twitter|vimeo|reels?|video) download(er)?/,
    key: 'youtube to mp3',
    q: 'Downloading from other sites',
    a: 'XUtil cannot fetch videos or music from other sites, because that needs a server. Once the file is on your device, the video tools here can take out its sound or make a GIF of it.',
  },
];

/** The answer to a question about the site, if that is what was typed. */
export const helpFor = (q: string) => {
  const low = q.toLowerCase().replace(/[’`]/g, "'").replace(/[?!.\s]+$/, '').replace(/^(hi|hello|hey|please)[, ]+/, '');
  return low.length < 100 ? [...HELP, ...ELSEWHERE].find((h) => h.re.test(low)) : undefined;
};
