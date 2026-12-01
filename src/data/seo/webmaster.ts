import type { SEODescriptionContent } from './types';

export const webmasterSeo: Record<string, SEODescriptionContent> = {
  metaTagGenerator: {
    title: 'Meta Tag Generator',
    seo: 'Meta Tag Generator: SEO, Open Graph, Twitter | XUtil',
    body: `A meta tag generator that turns a title, description, URL and image into the HTML head tags for search engines, Open Graph and Twitter cards.

## How to use

1. Enter the page title and description. The counters show their length against the usual guides of about 60 and 160 characters.
2. Add the canonical URL, a robots setting, an image URL, the site name and a Twitter or X handle. Any of these can be left blank.
3. Copy or download the snippet and paste it inside the \`<head>\` of the page. The two previews give a rough idea of a search result and a shared link.

## What it does

- Writes \`<title>\`, the description, \`<link rel="canonical">\` and the robots tag, then the \`og:\` tags for Open Graph and the \`twitter:\` tags for the card.
- Escapes \`&\`, \`<\`, \`>\` and double quotes, so a title such as Tom & Jerry's "Best" cannot break the markup.
- Folds line breaks in the description into single spaces, and leaves out the tag for any blank field.
- Uses the \`summary_large_image\` card when there is an image and \`summary\` when there is not.
- Accepts a handle as \`name\`, \`@name\` or a profile link, and writes it as \`@name\`.
- Checks that the canonical and image URLs are absolute \`http\` or \`https\` addresses, and leaves them out until they are.
- Does not fetch the image or the page, so it cannot confirm that the image exists or is the right size. The previews are approximations: each search engine and network chooses its own layout, and may replace your description.

## Example

\`\`\`
Title:        Blue Widgets | Acme
Description:  Hand-built widgets, shipped in two days.
Canonical:    https://example.com/widgets

<title>Blue Widgets | Acme</title>
<meta name="description" content="Hand-built widgets, shipped in two days.">
<link rel="canonical" href="https://example.com/widgets">
<meta name="robots" content="index, follow">

<meta property="og:type" content="website">
<meta property="og:title" content="Blue Widgets | Acme">
<meta property="og:description" content="Hand-built widgets, shipped in two days.">
<meta property="og:url" content="https://example.com/widgets">

<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="Blue Widgets | Acme">
<meta name="twitter:description" content="Hand-built widgets, shipped in two days.">
\`\`\`

## Privacy

The tags are built in the browser from what you type. No request is made: the page and the image are never fetched, and nothing is stored.`,
    faq: [
      {
        q: 'What meta tags does a page need for SEO?',
        a: 'A title, a meta description and a canonical link cover search results. Open Graph tags (og:title, og:description, og:image, og:url) control how the link looks when shared, and twitter:card selects the card style on X. A robots tag is only needed to keep a page out of the index.',
      },
      {
        q: 'How long should a meta title and description be?',
        a: 'About 60 characters for the title and about 160 for the description. Search engines cut by pixel width, not by character count, so these are guides: shorter text is usually shown in full, and longer text is likely to end in an ellipsis.',
      },
      {
        q: 'What size should an Open Graph image be?',
        a: '1200 × 630 pixels, a ratio of 1.91:1, suits the large card on most networks. Give it as an absolute https URL: the Open Graph protocol expects a full address, and not every crawler resolves a relative one.',
      },
      {
        q: 'Do I need both Open Graph and Twitter tags?',
        a: 'X falls back to og:title, og:description and og:image when the twitter: versions are missing, so the Open Graph set is the one to have. The twitter:card tag is still worth adding, because it chooses between the small summary card and the large image card.',
      },
    ],
  },

  robotsTxtGenerator: {
    title: 'Robots.txt Generator',
    seo: 'Robots.txt Generator with AI Crawler Blocking | XUtil',
    body: `A robots.txt generator that builds user-agent groups with allow and disallow paths, crawl delay and sitemap lines, with a preset for blocking AI crawlers.

## How to use

1. Start from a preset: allow everything, block everything, or block AI crawlers.
2. Edit each group. List the user-agents it applies to, then the paths to disallow and any exceptions to allow, one per line. Add a group for crawlers that need different rules.
3. Add your sitemap URLs, then copy the text or download it as \`robots.txt\` and place it at the root of the site.

## What it does

- Writes one \`User-agent\` line per crawler in a group, followed by its \`Allow\`, \`Disallow\` and optional \`Crawl-delay\` lines, with a blank line between groups and the \`Sitemap\` lines at the end.
- Writes an empty \`Disallow:\` for a group with no paths, which permits everything.
- Adds a leading slash to a path that lacks one, removes the domain from a pasted URL, and percent-encodes spaces and non-ASCII characters. The \`*\` and \`$\` pattern characters are kept.
- The AI preset blocks GPTBot, ChatGPT-User, OAI-SearchBot, ClaudeBot, anthropic-ai, CCBot, Google-Extended, PerplexityBot, Bytespider, Amazonbot, Applebot-Extended, meta-externalagent and cohere-ai, and leaves every other crawler allowed.
- Leaves out a crawl delay that is not a number and a sitemap that is not an absolute URL, and says so.
- Does not test rules against your URLs, read your existing file, or check that a sitemap exists. It cannot stop a crawler that ignores robots.txt, and a disallowed page can still be indexed if other sites link to it.

## Example

\`\`\`
User-agent: GPTBot
User-agent: CCBot
Disallow: /

User-agent: *
Allow: /admin/help/
Disallow: /admin/

Sitemap: https://example.com/sitemap.xml
\`\`\`

## Privacy

The file is assembled in the browser. No request is made: your paths and sitemap URLs are not sent anywhere or fetched, and nothing is stored.`,
    faq: [
      {
        q: 'How do I block AI crawlers with robots.txt?',
        a: 'Add a group that names each crawler, such as GPTBot, ClaudeBot, CCBot, Google-Extended and PerplexityBot, followed by Disallow: /. Compliance is voluntary: the operators of these crawlers say they follow the file, but robots.txt cannot enforce anything.',
      },
      {
        q: 'Where does the robots.txt file go?',
        a: 'At the root of the host, so that it is served at https://example.com/robots.txt. Crawlers do not look for it in subfolders, and each subdomain needs its own file.',
      },
      {
        q: 'Does Disallow in robots.txt remove a page from Google?',
        a: 'No. Disallow stops crawling, not indexing: a blocked URL can still appear in results, without a description, if other pages link to it. To keep a page out of the index, let it be crawled and give it a noindex robots meta tag or header.',
      },
      {
        q: 'Does Google follow Crawl-delay?',
        a: 'No. Googlebot ignores the Crawl-delay line and decides its own crawl rate. Some other crawlers, Bingbot among them, read it as the number of seconds to wait between requests.',
      },
    ],
  },

  redirectGenerator: {
    title: 'Redirect Generator',
    seo: 'Redirect Generator: htaccess, Nginx, Vercel | XUtil',
    body: `A redirect generator that turns a list of from and to paths into 301 or 302 rules for Apache .htaccess, Nginx, Vercel, Netlify or an HTML meta refresh.

## How to use

1. Add a row for each redirect: the old path, the new path or full URL, and a status of 301, 302, 307 or 308.
2. Or switch to "Paste lines" and paste one rule per line, as \`/old /new 301\`. The status is optional, and \`->\` goes between paths that contain spaces.
3. Pick the output format, then copy or download the result. A note under the output says where it belongs.

## What it does

- **Apache:** a \`RedirectMatch\` line per rule with an anchored, escaped pattern, so \`/file.html\` matches only that exact path.
- **Nginx:** an exact-match \`location = /old { return 301 /new; }\` line per rule, quoted where the path needs it.
- **Vercel:** a \`redirects\` array for \`vercel.json\`, using \`permanent\` for 308 and 307 and \`statusCode\` for 301 and 302.
- **Netlify:** \`_redirects\` lines. Netlify documents 301 and 302 only, so 307 is written as 302 and 308 as 301, with a comment saying so.
- **HTML:** a small page per rule with a zero-second meta refresh and a canonical link, for hosts with no redirect support. It sends no status code.
- Escapes for each target: regex characters for Apache, \`$\` and quoting for Nginx, path pattern characters for Vercel, and percent-encoding of spaces for Netlify and for every destination.
- Reports rules it cannot write: a source that is not a path, a source with a query string, an unknown status, a rule that points at itself, and a repeated source.
- Does not write wildcard or pattern redirects, does not match on query strings or domains, and does not detect chains or loops across rules. The output is not tested against a server, so try one rule after deploying.

## Example

\`\`\`
/old-page  /new-page  301

Apache   RedirectMatch 301 "^/old-page$" "/new-page"
Nginx    location = /old-page { return 301 /new-page; }
Netlify  /old-page  /new-page  301
\`\`\`

## Privacy

The rules are converted in the browser. No request is made, the URLs are not visited, and nothing is stored.`,
    faq: [
      {
        q: 'How do I redirect a URL in .htaccess?',
        a: 'Add a line such as RedirectMatch 301 "^/old-page$" "/new-page" to the .htaccess file in the site root. It needs mod_alias, which is normally enabled, and the pattern is a regular expression, so dots and other special characters in the path must be escaped.',
      },
      {
        q: 'What is the difference between a 301 and a 302 redirect?',
        a: '301 says the move is permanent, so browsers cache it and search engines replace the old URL with the new one. 302 says it is temporary, so the old URL is kept. 308 and 307 are the same pair, except that the request method is never changed from POST to GET.',
      },
      {
        q: 'How do I redirect a page in Nginx?',
        a: 'Inside the server block, add location = /old-page { return 301 /new-page; } and reload Nginx. The equals sign makes it an exact match, so other paths are not affected.',
      },
      {
        q: 'Is a meta refresh as good as a 301 redirect?',
        a: 'No. A meta refresh happens in the browser after the page has loaded and sends no redirect status code. Search engines generally treat an instant refresh as a redirect, but a server-side 301 is the clearer signal. Use the HTML version only where the host cannot send redirects.',
      },
    ],
  },

  utmBuilder: {
    title: 'UTM Link Builder',
    seo: 'UTM Link Builder: Campaign URL Generator | XUtil',
    body: `A UTM link builder that adds utm_source, utm_medium, utm_campaign and other tags to a URL, or splits a tagged link back into its separate fields.

## How to use

1. Paste the page URL. The scheme is optional: \`example.com/page\` is read as https.
2. Fill in source, medium and campaign, plus term and content if you use them. Add custom parameters such as \`utm_id\` when needed.
3. Copy the tagged URL. To edit a link that is already tagged, paste it and press "Split into fields".

## What it does

- Appends each filled-in value as a query parameter, in the order source, medium, campaign, term, content, then custom parameters.
- Keeps an existing query string as it was written and puts the new parameters after it, before any \`#fragment\`.
- Replaces a parameter that is already in the URL when you set a new value for the same name, so nothing is duplicated.
- Percent-encodes names and values, so a space becomes \`%20\` and characters such as \`&\`, \`=\` and \`#\` cannot break the link.
- Splitting moves the five standard tags into their fields and other \`utm_\` names into custom parameters, and leaves everything else on the URL.
- Does not shorten links, does not check that the page exists, and does not enforce a naming scheme. It does not change the case of your values, and analytics tools count Email and email separately.

## Example

\`\`\`
https://example.com/pricing?plan=pro#faq
source: newsletter   medium: email   campaign: spring sale

https://example.com/pricing?plan=pro&utm_source=newsletter&utm_medium=email&utm_campaign=spring%20sale#faq
\`\`\`

## Privacy

The link is built in the browser. No request is made, the URL is not visited, and nothing is stored.`,
    faq: [
      {
        q: 'What are UTM parameters?',
        a: 'Tags added to the end of a link, such as utm_source=newsletter, that tell an analytics tool where a visit came from. The five standard ones are utm_source, utm_medium, utm_campaign, utm_term and utm_content. They do not change the page that loads.',
      },
      {
        q: 'Which UTM parameters are required?',
        a: 'Nothing breaks if one is missing, but a link is only useful in reports with utm_source, utm_medium and utm_campaign filled in. utm_term and utm_content are optional: term for a paid search keyword, content to tell apart two links in the same campaign.',
      },
      {
        q: 'Do UTM parameters go before or after the # in a URL?',
        a: 'Before. The query string, UTM tags included, has to come before the #fragment. Anything after the # is part of the fragment, which is not sent to the server and is not read as parameters by most analytics tools.',
      },
      {
        q: 'Are UTM parameters case sensitive?',
        a: 'Yes. Google Analytics and most other tools treat utm_source=Email and utm_source=email as two different sources. Pick a convention, usually lower case with underscores or hyphens, and keep to it.',
      },
    ],
  },
};
