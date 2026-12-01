export type HeaderDirection = 'request' | 'response' | 'both';

export const HEADER_CATEGORIES = [
  'Request context',
  'Response context',
  'Representation',
  'Content negotiation',
  'Caching',
  'Conditional requests',
  'Range requests',
  'Authentication',
  'Cookies',
  'CORS',
  'Security',
  'Connection and transfer',
  'Proxies and forwarding',
  'Client hints',
  'Fetch metadata',
  'WebSocket',
  'Diagnostics and other',
] as const;

export type HeaderCategory = (typeof HEADER_CATEGORIES)[number];

export interface HttpHeader {
  name: string;
  /** Which kind of message carries it. */
  direction: HeaderDirection;
  category: HeaderCategory;
  /** One sentence: what the header says. */
  meaning: string;
  /** A realistic value, without the header name. */
  example: string;
  /** Defining document. A section number is given only where it is certain; "Non-standard" for de facto headers. */
  spec: string;
  /** Still seen, but should not be sent by new code. */
  deprecated?: true;
}

const HTTP_DATE = 'Wed, 21 Oct 2015 07:28:00 GMT';

export const HTTP_HEADERS: HttpHeader[] = [
  // Request context
  { name: 'Host', direction: 'request', category: 'Request context', meaning: 'The host name and optional port of the server the request is addressed to; required in HTTP/1.1.', example: 'example.com:8080', spec: 'RFC 9110 §7.2' },
  { name: 'User-Agent', direction: 'request', category: 'Request context', meaning: 'Identifies the client software making the request.', example: 'curl/8.7.1', spec: 'RFC 9110 §10.1.5' },
  { name: 'Referer', direction: 'request', category: 'Request context', meaning: 'The URL of the page the request came from; the misspelling is part of the standard.', example: 'https://example.com/search?q=headers', spec: 'RFC 9110 §10.1.3' },
  { name: 'Origin', direction: 'request', category: 'Request context', meaning: 'The scheme, host and port that made the request, without the path; sent on cross-origin requests and on same-origin requests other than GET and HEAD.', example: 'https://app.example.com', spec: 'RFC 6454, Fetch' },
  { name: 'From', direction: 'request', category: 'Request context', meaning: 'An email address for the person responsible for an automated client such as a crawler.', example: 'webmaster@example.org', spec: 'RFC 9110 §10.1.2' },
  { name: 'Expect', direction: 'request', category: 'Request context', meaning: 'Asks the server to confirm it will accept the request before the body is sent.', example: '100-continue', spec: 'RFC 9110 §10.1.1' },
  { name: 'Prefer', direction: 'request', category: 'Request context', meaning: 'States optional behaviour the client would like, which the server is free to ignore.', example: 'return=minimal', spec: 'RFC 7240' },
  { name: 'Priority', direction: 'both', category: 'Request context', meaning: 'Signals how urgent a response is and whether it can be delivered incrementally, for HTTP/2 and HTTP/3 scheduling.', example: 'u=1, i', spec: 'RFC 9218' },
  { name: 'Upgrade-Insecure-Requests', direction: 'request', category: 'Request context', meaning: 'Tells the server the client prefers an HTTPS version of the page and can handle the redirect.', example: '1', spec: 'Upgrade Insecure Requests' },
  { name: 'Last-Event-ID', direction: 'request', category: 'Request context', meaning: 'The ID of the last server-sent event received, sent when an EventSource reconnects.', example: '42', spec: 'HTML' },
  { name: 'Service-Worker', direction: 'request', category: 'Request context', meaning: 'Marks a request as the fetch of a service worker script.', example: 'script', spec: 'Service Workers' },
  { name: 'Service-Worker-Navigation-Preload', direction: 'request', category: 'Request context', meaning: 'Marks a navigation request made in parallel with service worker start-up.', example: 'true', spec: 'Service Workers' },
  { name: 'X-Requested-With', direction: 'request', category: 'Request context', meaning: 'Set by many JavaScript libraries to mark a request as made by script rather than by navigation.', example: 'XMLHttpRequest', spec: 'Non-standard' },
  { name: 'X-HTTP-Method-Override', direction: 'request', category: 'Request context', meaning: 'Asks the server to treat a POST as another method when a proxy or client cannot send that method.', example: 'PATCH', spec: 'Non-standard' },

  // Response context
  { name: 'Date', direction: 'both', category: 'Response context', meaning: 'When the message was generated.', example: HTTP_DATE, spec: 'RFC 9110 §6.6.1' },
  { name: 'Server', direction: 'response', category: 'Response context', meaning: 'Names the software that handled the request on the origin server.', example: 'nginx', spec: 'RFC 9110 §10.2.4' },
  { name: 'Location', direction: 'response', category: 'Response context', meaning: 'The URL to redirect to, or the URL of a resource that was just created.', example: '/login?next=%2Faccount', spec: 'RFC 9110 §10.2.2' },
  { name: 'Allow', direction: 'response', category: 'Response context', meaning: 'Lists the methods the resource supports; required with 405 Method Not Allowed.', example: 'GET, HEAD, OPTIONS', spec: 'RFC 9110 §10.2.1' },
  { name: 'Retry-After', direction: 'response', category: 'Response context', meaning: 'How long to wait before trying again, as seconds or a date; sent with 429, 503 and some redirects.', example: '120', spec: 'RFC 9110 §10.2.3' },
  { name: 'Link', direction: 'response', category: 'Response context', meaning: 'Describes a relationship to another resource, such as a preload hint, a canonical URL or the next page.', example: '</style.css>; rel=preload; as=style', spec: 'RFC 8288' },
  { name: 'Refresh', direction: 'response', category: 'Response context', meaning: 'Tells the browser to reload the page or go to another URL after a number of seconds.', example: '5; url=https://example.com/new', spec: 'HTML' },
  { name: 'Preference-Applied', direction: 'response', category: 'Response context', meaning: 'Confirms which preferences from the Prefer request header the server honoured.', example: 'return=minimal', spec: 'RFC 7240' },
  { name: 'Sunset', direction: 'response', category: 'Response context', meaning: 'The date after which the resource is expected to stop responding.', example: 'Thu, 31 Dec 2026 23:59:59 GMT', spec: 'RFC 8594' },
  { name: 'Alt-Svc', direction: 'response', category: 'Response context', meaning: 'Advertises another way to reach the same origin, most often HTTP/3 on a UDP port.', example: 'h3=":443"; ma=86400', spec: 'RFC 7838' },
  { name: 'Alt-Used', direction: 'request', category: 'Response context', meaning: 'Names the alternative service the client is using, after following Alt-Svc.', example: 'alt.example.com:443', spec: 'RFC 7838' },
  { name: 'Service-Worker-Allowed', direction: 'response', category: 'Response context', meaning: 'Widens the path a service worker script is allowed to control.', example: '/', spec: 'Service Workers' },
  { name: 'SourceMap', direction: 'response', category: 'Response context', meaning: 'Points developer tools at the source map for a script or stylesheet.', example: '/js/app.js.map', spec: 'Source map format (ECMA-426)' },
  { name: 'X-Robots-Tag', direction: 'response', category: 'Response context', meaning: 'Gives search engine crawlers indexing rules for a response, like a robots meta tag for any file type.', example: 'noindex, nofollow', spec: 'Non-standard' },
  { name: 'X-Powered-By', direction: 'response', category: 'Response context', meaning: 'Names the framework or runtime behind the response; often removed so as not to advertise it.', example: 'Express', spec: 'Non-standard' },
  { name: 'X-UA-Compatible', direction: 'response', category: 'Response context', meaning: 'Chose the document mode in Internet Explorer; no current browser reads it.', example: 'IE=edge', spec: 'Non-standard' },

  // Representation
  { name: 'Content-Type', direction: 'both', category: 'Representation', meaning: 'The media type of the body, with an optional charset or multipart boundary.', example: 'application/json; charset=utf-8', spec: 'RFC 9110 §8.3' },
  { name: 'Content-Length', direction: 'both', category: 'Representation', meaning: 'The size of the body in bytes.', example: '348', spec: 'RFC 9110 §8.6' },
  { name: 'Content-Encoding', direction: 'both', category: 'Representation', meaning: 'The compression applied to the body, which the recipient must undo to get the media type named in Content-Type.', example: 'br', spec: 'RFC 9110 §8.4' },
  { name: 'Content-Language', direction: 'both', category: 'Representation', meaning: 'The natural language of the intended audience for the body.', example: 'en-GB', spec: 'RFC 9110 §8.5' },
  { name: 'Content-Location', direction: 'both', category: 'Representation', meaning: 'A URL that identifies the specific representation in the body, for example the variant chosen by content negotiation.', example: '/documents/report.en.html', spec: 'RFC 9110 §8.7' },
  { name: 'Content-Disposition', direction: 'response', category: 'Representation', meaning: 'Says whether the body should be shown inline or saved as a download, and suggests a file name.', example: 'attachment; filename="report.pdf"', spec: 'RFC 6266' },
  { name: 'Content-Digest', direction: 'both', category: 'Representation', meaning: 'A hash of the message content as sent, after any content coding.', example: 'sha-256=:X48E9qOokqqrvdts8nOJRJN3OWDUoyWxBf7kbu9DBPE=:', spec: 'RFC 9530' },
  { name: 'Repr-Digest', direction: 'both', category: 'Representation', meaning: 'A hash of the whole selected representation, which stays the same for range requests.', example: 'sha-256=:X48E9qOokqqrvdts8nOJRJN3OWDUoyWxBf7kbu9DBPE=:', spec: 'RFC 9530' },
  { name: 'Want-Content-Digest', direction: 'both', category: 'Representation', meaning: 'Asks the other side to send a Content-Digest, with the preferred hash algorithms.', example: 'sha-512=3, sha-256=10', spec: 'RFC 9530' },
  { name: 'Want-Repr-Digest', direction: 'both', category: 'Representation', meaning: 'Asks the other side to send a Repr-Digest, with the preferred hash algorithms.', example: 'sha-512=3, sha-256=10', spec: 'RFC 9530' },
  { name: 'Digest', direction: 'both', category: 'Representation', meaning: 'An older hash header, replaced by Content-Digest and Repr-Digest.', example: 'sha-256=X48E9qOokqqrvdts8nOJRJN3OWDUoyWxBf7kbu9DBPE=', spec: 'RFC 3230, obsoleted by RFC 9530', deprecated: true },
  { name: 'Content-MD5', direction: 'both', category: 'Representation', meaning: 'A Base64 MD5 hash of the body, removed from HTTP in 2014.', example: 'Q2hlY2sgSW50ZWdyaXR5IQ==', spec: 'RFC 2616 §14.15', deprecated: true },

  // Content negotiation
  { name: 'Accept', direction: 'request', category: 'Content negotiation', meaning: 'The media types the client can handle, in order of preference.', example: 'text/html, application/json;q=0.9, */*;q=0.8', spec: 'RFC 9110 §12.5.1' },
  { name: 'Accept-Encoding', direction: 'both', category: 'Content negotiation', meaning: 'The content codings the sender can decode; almost always a request header listing compression formats.', example: 'gzip, br, zstd', spec: 'RFC 9110 §12.5.3' },
  { name: 'Accept-Language', direction: 'request', category: 'Content negotiation', meaning: 'The natural languages the user prefers, in order of preference.', example: 'en-GB, en;q=0.8, fr;q=0.5', spec: 'RFC 9110 §12.5.4' },
  { name: 'Accept-Charset', direction: 'request', category: 'Content negotiation', meaning: 'The character encodings the client accepts; browsers no longer send it because UTF-8 is assumed.', example: 'utf-8, iso-8859-1;q=0.5', spec: 'RFC 9110 §12.5.2', deprecated: true },
  { name: 'Accept-Patch', direction: 'response', category: 'Content negotiation', meaning: 'The media types the server accepts in the body of a PATCH request.', example: 'application/merge-patch+json', spec: 'RFC 5789' },
  { name: 'Vary', direction: 'response', category: 'Content negotiation', meaning: 'Lists the request headers that changed the response, so caches keep a separate copy for each value.', example: 'Accept-Encoding, Origin', spec: 'RFC 9110 §12.5.5' },

  // Caching
  { name: 'Cache-Control', direction: 'both', category: 'Caching', meaning: 'Directives that tell caches whether, where and for how long a response may be stored and reused.', example: 'public, max-age=31536000, immutable', spec: 'RFC 9111 §5.2' },
  { name: 'Expires', direction: 'response', category: 'Caching', meaning: 'The date after which the response is stale; ignored when Cache-Control has max-age.', example: HTTP_DATE, spec: 'RFC 9111 §5.3' },
  { name: 'Age', direction: 'response', category: 'Caching', meaning: 'How many seconds the response has spent in caches since it left the origin.', example: '3600', spec: 'RFC 9111 §5.1' },
  { name: 'Pragma', direction: 'request', category: 'Caching', meaning: 'The HTTP/1.0 way to ask for an uncached response; use Cache-Control: no-cache instead.', example: 'no-cache', spec: 'RFC 9111 §5.4', deprecated: true },
  { name: 'Warning', direction: 'both', category: 'Caching', meaning: 'Carried extra status about a cached response, such as staleness; obsoleted because it was not widely used.', example: '110 - "Response is Stale"', spec: 'RFC 9111 §5.5', deprecated: true },
  { name: 'Cache-Status', direction: 'response', category: 'Caching', meaning: 'Lets each cache on the path report whether it served a hit, a miss or forwarded the request.', example: 'ExampleCache; hit; ttl=376', spec: 'RFC 9211' },
  { name: 'CDN-Cache-Control', direction: 'response', category: 'Caching', meaning: 'Cache directives aimed only at CDN caches, which take priority over Cache-Control there.', example: 'max-age=600', spec: 'RFC 9213' },
  { name: 'Clear-Site-Data', direction: 'response', category: 'Caching', meaning: 'Tells the browser to delete cached data, cookies or storage for the origin, for example on sign-out.', example: '"cache", "cookies", "storage"', spec: 'Clear Site Data' },

  // Conditional requests
  { name: 'ETag', direction: 'response', category: 'Conditional requests', meaning: 'An opaque identifier for one version of a resource, used to revalidate caches and detect conflicting edits.', example: 'W/"0815"', spec: 'RFC 9110 §8.8.3' },
  { name: 'Last-Modified', direction: 'response', category: 'Conditional requests', meaning: 'When the resource was last changed, to one-second precision.', example: HTTP_DATE, spec: 'RFC 9110 §8.8.2' },
  { name: 'If-Match', direction: 'request', category: 'Conditional requests', meaning: 'Carry out the request only if the resource still has one of these ETags; prevents lost updates.', example: '"33a64df551425fcc55e4d42a148795d9f25f89d4"', spec: 'RFC 9110 §13.1.1' },
  { name: 'If-None-Match', direction: 'request', category: 'Conditional requests', meaning: 'Carry out the request only if none of these ETags match; a cached copy that still matches gets 304 Not Modified.', example: 'W/"67ab43", "54ed21"', spec: 'RFC 9110 §13.1.2' },
  { name: 'If-Modified-Since', direction: 'request', category: 'Conditional requests', meaning: 'Send the body only if the resource has changed since this date, otherwise answer 304.', example: HTTP_DATE, spec: 'RFC 9110 §13.1.3' },
  { name: 'If-Unmodified-Since', direction: 'request', category: 'Conditional requests', meaning: 'Carry out the request only if the resource has not changed since this date, otherwise answer 412.', example: HTTP_DATE, spec: 'RFC 9110 §13.1.4' },

  // Range requests
  { name: 'Range', direction: 'request', category: 'Range requests', meaning: 'Asks for part of a resource, usually a span of bytes, to resume a download or seek in media.', example: 'bytes=0-1023', spec: 'RFC 9110 §14.2' },
  { name: 'If-Range', direction: 'request', category: 'Range requests', meaning: 'Send the requested range only if the resource is unchanged, otherwise send the whole thing.', example: '"67ab43"', spec: 'RFC 9110 §13.1.5' },
  { name: 'Accept-Ranges', direction: 'response', category: 'Range requests', meaning: 'Says whether the server supports range requests for the resource, and in which unit.', example: 'bytes', spec: 'RFC 9110 §14.3' },
  { name: 'Content-Range', direction: 'response', category: 'Range requests', meaning: 'Where the partial body of a 206 response sits within the full resource.', example: 'bytes 0-1023/146515', spec: 'RFC 9110 §14.4' },

  // Authentication
  { name: 'Authorization', direction: 'request', category: 'Authentication', meaning: 'Credentials for the origin server: a scheme such as Basic or Bearer followed by the credential.', example: 'Basic YWxhZGRpbjpvcGVuc2VzYW1l', spec: 'RFC 9110 §11.6.2' },
  { name: 'WWW-Authenticate', direction: 'response', category: 'Authentication', meaning: 'Sent with 401 to name the authentication schemes the server accepts.', example: 'Basic realm="Staging", charset="UTF-8"', spec: 'RFC 9110 §11.6.1' },
  { name: 'Authentication-Info', direction: 'response', category: 'Authentication', meaning: 'Extra information from the server after credentials were accepted, used by schemes such as Digest.', example: 'nextnonce="47364c23432d2e131a5fb210812c"', spec: 'RFC 9110 §11.6.3' },
  { name: 'Proxy-Authorization', direction: 'request', category: 'Authentication', meaning: 'Credentials for a proxy between the client and the server.', example: 'Basic YWxhZGRpbjpvcGVuc2VzYW1l', spec: 'RFC 9110 §11.7.2' },
  { name: 'Proxy-Authenticate', direction: 'response', category: 'Authentication', meaning: 'Sent with 407 to name the authentication schemes a proxy accepts.', example: 'Basic realm="Corporate proxy"', spec: 'RFC 9110 §11.7.1' },
  { name: 'Proxy-Authentication-Info', direction: 'response', category: 'Authentication', meaning: 'The proxy counterpart of Authentication-Info.', example: 'nextnonce="47364c23432d2e131a5fb210812c"', spec: 'RFC 9110 §11.7.3' },

  // Cookies
  { name: 'Cookie', direction: 'request', category: 'Cookies', meaning: 'Sends back the cookies the browser holds for the site as name=value pairs.', example: 'sid=38afes7a8; theme=dark', spec: 'RFC 6265 §4.2' },
  { name: 'Set-Cookie', direction: 'response', category: 'Cookies', meaning: 'Stores a cookie in the browser, with attributes for its lifetime, scope and security.', example: 'sid=38afes7a8; Path=/; Secure; HttpOnly; SameSite=Lax', spec: 'RFC 6265 §4.1' },

  // CORS
  { name: 'Access-Control-Allow-Origin', direction: 'response', category: 'CORS', meaning: 'The origin allowed to read the response from script, or * for any origin.', example: 'https://app.example.com', spec: 'Fetch' },
  { name: 'Access-Control-Allow-Methods', direction: 'response', category: 'CORS', meaning: 'The methods allowed for the real request, sent in reply to a preflight.', example: 'GET, POST, PUT, DELETE', spec: 'Fetch' },
  { name: 'Access-Control-Allow-Headers', direction: 'response', category: 'CORS', meaning: 'The request headers allowed for the real request, sent in reply to a preflight.', example: 'Content-Type, Authorization', spec: 'Fetch' },
  { name: 'Access-Control-Allow-Credentials', direction: 'response', category: 'CORS', meaning: 'Allows the response to be read when the request was sent with cookies or other credentials.', example: 'true', spec: 'Fetch' },
  { name: 'Access-Control-Expose-Headers', direction: 'response', category: 'CORS', meaning: 'Response headers, beyond the safelisted few, that cross-origin script may read.', example: 'ETag, X-Request-ID', spec: 'Fetch' },
  { name: 'Access-Control-Max-Age', direction: 'response', category: 'CORS', meaning: 'How many seconds the browser may cache the result of a preflight.', example: '600', spec: 'Fetch' },
  { name: 'Access-Control-Request-Method', direction: 'request', category: 'CORS', meaning: 'In a preflight, the method the real request will use.', example: 'PUT', spec: 'Fetch' },
  { name: 'Access-Control-Request-Headers', direction: 'request', category: 'CORS', meaning: 'In a preflight, the non-safelisted headers the real request will send.', example: 'authorization, content-type', spec: 'Fetch' },
  { name: 'Timing-Allow-Origin', direction: 'response', category: 'CORS', meaning: 'The origins allowed to see detailed Resource Timing values for the response.', example: '*', spec: 'Resource Timing' },

  // Security
  { name: 'Strict-Transport-Security', direction: 'response', category: 'Security', meaning: 'Tells the browser to use only HTTPS for the host for the given number of seconds (HSTS).', example: 'max-age=63072000; includeSubDomains; preload', spec: 'RFC 6797' },
  { name: 'Content-Security-Policy', direction: 'response', category: 'Security', meaning: 'Restricts where scripts, styles, images, frames and other resources may be loaded from.', example: "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'", spec: 'CSP Level 3' },
  { name: 'Content-Security-Policy-Report-Only', direction: 'response', category: 'Security', meaning: 'A policy that is reported on but not enforced, for testing a CSP before turning it on.', example: "default-src 'self'; report-to default", spec: 'CSP Level 3' },
  { name: 'X-Content-Type-Options', direction: 'response', category: 'Security', meaning: 'Blocks a script or stylesheet whose Content-Type is wrong, instead of letting the browser guess the type.', example: 'nosniff', spec: 'Fetch' },
  { name: 'X-Frame-Options', direction: 'response', category: 'Security', meaning: 'Says whether the page may be shown in a frame; the CSP frame-ancestors directive is the newer way.', example: 'DENY', spec: 'RFC 7034, HTML' },
  { name: 'Referrer-Policy', direction: 'response', category: 'Security', meaning: 'Controls how much of the URL is sent in the Referer header of requests made from the page.', example: 'strict-origin-when-cross-origin', spec: 'Referrer Policy' },
  { name: 'Permissions-Policy', direction: 'response', category: 'Security', meaning: 'Turns browser features such as camera or geolocation on or off for the page and its frames.', example: 'geolocation=(), camera=(self)', spec: 'Permissions Policy' },
  { name: 'Feature-Policy', direction: 'response', category: 'Security', meaning: 'The earlier name and syntax of Permissions-Policy.', example: "geolocation 'none'; camera 'self'", spec: 'Replaced by Permissions Policy', deprecated: true },
  { name: 'Cross-Origin-Opener-Policy', direction: 'response', category: 'Security', meaning: 'Separates the page from cross-origin windows it opens or is opened by.', example: 'same-origin', spec: 'HTML' },
  { name: 'Cross-Origin-Embedder-Policy', direction: 'response', category: 'Security', meaning: 'Requires every embedded cross-origin resource to opt in to being loaded.', example: 'require-corp', spec: 'HTML' },
  { name: 'Cross-Origin-Resource-Policy', direction: 'response', category: 'Security', meaning: 'Says which sites may embed the resource with no-cors requests such as images and scripts.', example: 'same-site', spec: 'Fetch' },
  { name: 'Origin-Agent-Cluster', direction: 'response', category: 'Security', meaning: 'Asks the browser to isolate the page by origin rather than by site.', example: '?1', spec: 'HTML' },
  { name: 'Reporting-Endpoints', direction: 'response', category: 'Security', meaning: 'Names the URLs that CSP and other browser reports are sent to.', example: 'default="https://example.com/reports"', spec: 'Reporting API' },
  { name: 'Report-To', direction: 'response', category: 'Security', meaning: 'The earlier JSON form of Reporting-Endpoints, still needed for Network Error Logging.', example: '{"group":"default","max_age":10886400,"endpoints":[{"url":"https://example.com/reports"}]}', spec: 'Reporting API (earlier draft)', deprecated: true },
  { name: 'NEL', direction: 'response', category: 'Security', meaning: 'Asks the browser to report network errors, such as DNS or TLS failures, for the origin.', example: '{"report_to":"default","max_age":2592000}', spec: 'Network Error Logging' },
  { name: 'X-DNS-Prefetch-Control', direction: 'response', category: 'Security', meaning: 'Turns the DNS prefetching of links on the page on or off.', example: 'off', spec: 'Non-standard' },
  { name: 'X-XSS-Protection', direction: 'response', category: 'Security', meaning: 'Controlled the XSS filter in older browsers; the filter has been removed, so set it to 0 or leave it out and use CSP.', example: '0', spec: 'Non-standard', deprecated: true },
  { name: 'Expect-CT', direction: 'response', category: 'Security', meaning: 'Asked browsers to enforce Certificate Transparency, which they now enforce by default.', example: 'max-age=86400, enforce', spec: 'RFC 9163', deprecated: true },
  { name: 'Public-Key-Pins', direction: 'response', category: 'Security', meaning: 'Pinned the public keys a site may use (HPKP); browsers dropped it because a mistake could lock a site out.', example: 'pin-sha256="d6qzRu9zOECb90Uez27xWltNsj0e1Md7GkYYkVoZWmM="; max-age=5184000', spec: 'RFC 7469', deprecated: true },

  // Connection and transfer
  { name: 'Connection', direction: 'both', category: 'Connection and transfer', meaning: 'Options for the current connection and the headers that apply to it only; not allowed in HTTP/2 or HTTP/3.', example: 'keep-alive', spec: 'RFC 9110 §7.6.1' },
  { name: 'Keep-Alive', direction: 'both', category: 'Connection and transfer', meaning: 'Hints for how long and for how many requests an HTTP/1 connection is kept open.', example: 'timeout=5, max=100', spec: 'RFC 2068' },
  { name: 'Transfer-Encoding', direction: 'both', category: 'Connection and transfer', meaning: 'How the body is framed for transfer in HTTP/1.1, almost always chunked.', example: 'chunked', spec: 'RFC 9112 §6.1' },
  { name: 'TE', direction: 'request', category: 'Connection and transfer', meaning: 'The transfer codings the client accepts, and whether it accepts trailer fields.', example: 'trailers', spec: 'RFC 9110 §10.1.4' },
  { name: 'Trailer', direction: 'both', category: 'Connection and transfer', meaning: 'Names the fields that will be sent after the body, in the trailer section.', example: 'Server-Timing', spec: 'RFC 9110 §6.6.2' },
  { name: 'Upgrade', direction: 'both', category: 'Connection and transfer', meaning: 'Asks to switch an HTTP/1.1 connection to another protocol, or lists the protocols the server would switch to.', example: 'websocket', spec: 'RFC 9110 §7.8' },
  { name: 'Early-Data', direction: 'request', category: 'Connection and transfer', meaning: 'Added by an intermediary to say the request arrived in TLS early data and might be a replay.', example: '1', spec: 'RFC 8470' },

  // Proxies and forwarding
  { name: 'Forwarded', direction: 'request', category: 'Proxies and forwarding', meaning: 'The standard header for the client address, protocol and host that a proxy replaced.', example: 'for=192.0.2.60;proto=http;by=203.0.113.43', spec: 'RFC 7239' },
  { name: 'X-Forwarded-For', direction: 'request', category: 'Proxies and forwarding', meaning: 'The client IP address followed by each proxy the request passed through.', example: '203.0.113.195, 198.51.100.17', spec: 'Non-standard' },
  { name: 'X-Forwarded-Host', direction: 'request', category: 'Proxies and forwarding', meaning: 'The Host header the client originally sent, before a proxy rewrote it.', example: 'www.example.com', spec: 'Non-standard' },
  { name: 'X-Forwarded-Proto', direction: 'request', category: 'Proxies and forwarding', meaning: 'The scheme the client used to reach the proxy, http or https.', example: 'https', spec: 'Non-standard' },
  { name: 'X-Real-IP', direction: 'request', category: 'Proxies and forwarding', meaning: 'A single client IP address set by a reverse proxy, a convention that comes from nginx.', example: '203.0.113.195', spec: 'Non-standard' },
  { name: 'Via', direction: 'both', category: 'Proxies and forwarding', meaning: 'Added by each proxy or gateway to record the path the message took.', example: '1.1 proxy.example.com', spec: 'RFC 9110 §7.6.3' },
  { name: 'Max-Forwards', direction: 'request', category: 'Proxies and forwarding', meaning: 'Limits how many proxies a TRACE or OPTIONS request may pass through.', example: '10', spec: 'RFC 9110 §7.6.2' },
  { name: 'Proxy-Status', direction: 'response', category: 'Proxies and forwarding', meaning: 'Lets a proxy explain how it handled the response, including why it generated an error.', example: 'ExampleProxy; error=connection_timeout', spec: 'RFC 9209' },

  // Client hints
  { name: 'Accept-CH', direction: 'response', category: 'Client hints', meaning: 'Lists the client hint headers the server would like on later requests.', example: 'Sec-CH-UA-Platform-Version, Sec-CH-UA-Model', spec: 'RFC 8942' },
  { name: 'Critical-CH', direction: 'response', category: 'Client hints', meaning: 'Lists client hints important enough that the browser should retry the request with them.', example: 'Sec-CH-Prefers-Color-Scheme', spec: 'Client Hint Reliability (draft)' },
  { name: 'Sec-CH-UA', direction: 'request', category: 'Client hints', meaning: 'The browser brand and major version, as a list that includes a deliberately fake brand.', example: '"Chromium";v="131", "Google Chrome";v="131", "Not_A Brand";v="24"', spec: 'UA Client Hints' },
  { name: 'Sec-CH-UA-Mobile', direction: 'request', category: 'Client hints', meaning: 'Whether the browser wants a mobile layout: ?1 for yes, ?0 for no.', example: '?0', spec: 'UA Client Hints' },
  { name: 'Sec-CH-UA-Platform', direction: 'request', category: 'Client hints', meaning: 'The operating system the browser is running on.', example: '"macOS"', spec: 'UA Client Hints' },
  { name: 'Sec-CH-UA-Platform-Version', direction: 'request', category: 'Client hints', meaning: 'The operating system version; sent only when the server asks with Accept-CH.', example: '"15.1.0"', spec: 'UA Client Hints' },
  { name: 'Sec-CH-UA-Full-Version-List', direction: 'request', category: 'Client hints', meaning: 'Each browser brand with its full version number; sent only when asked for.', example: '"Chromium";v="131.0.6778.86", "Google Chrome";v="131.0.6778.86", "Not_A Brand";v="24.0.0.0"', spec: 'UA Client Hints' },
  { name: 'Sec-CH-UA-Arch', direction: 'request', category: 'Client hints', meaning: 'The CPU architecture, such as x86 or arm; sent only when asked for.', example: '"arm"', spec: 'UA Client Hints' },
  { name: 'Sec-CH-UA-Bitness', direction: 'request', category: 'Client hints', meaning: 'Whether the CPU architecture is 32 or 64 bit; sent only when asked for.', example: '"64"', spec: 'UA Client Hints' },
  { name: 'Sec-CH-UA-Model', direction: 'request', category: 'Client hints', meaning: 'The device model on mobile; sent only when asked for.', example: '"Pixel 9"', spec: 'UA Client Hints' },
  { name: 'Sec-CH-Prefers-Color-Scheme', direction: 'request', category: 'Client hints', meaning: 'The user preference for a light or dark colour scheme.', example: 'dark', spec: 'User Preference Media Features Client Hints' },
  { name: 'Sec-CH-Prefers-Reduced-Motion', direction: 'request', category: 'Client hints', meaning: 'The user preference for less animation.', example: 'reduce', spec: 'User Preference Media Features Client Hints' },
  { name: 'Save-Data', direction: 'request', category: 'Client hints', meaning: 'Set to on when the user has asked the browser to use less data.', example: 'on', spec: 'Save Data API' },
  { name: 'Device-Memory', direction: 'request', category: 'Client hints', meaning: 'The approximate amount of device RAM in gigabytes, rounded to a power of two.', example: '4', spec: 'Device Memory' },

  // Fetch metadata
  { name: 'Sec-Fetch-Site', direction: 'request', category: 'Fetch metadata', meaning: 'How the origin that made the request relates to the origin it is sent to.', example: 'same-origin', spec: 'Fetch Metadata' },
  { name: 'Sec-Fetch-Mode', direction: 'request', category: 'Fetch metadata', meaning: 'The mode of the request: navigate, cors, no-cors, same-origin or websocket.', example: 'cors', spec: 'Fetch Metadata' },
  { name: 'Sec-Fetch-Dest', direction: 'request', category: 'Fetch metadata', meaning: 'What the response will be used for, such as document, image, script or empty.', example: 'document', spec: 'Fetch Metadata' },
  { name: 'Sec-Fetch-User', direction: 'request', category: 'Fetch metadata', meaning: 'Sent as ?1 when a navigation was started by a user action such as a click.', example: '?1', spec: 'Fetch Metadata' },
  { name: 'Sec-Purpose', direction: 'request', category: 'Fetch metadata', meaning: 'Says the request is being made ahead of time, as a prefetch, rather than for immediate use.', example: 'prefetch', spec: 'Fetch' },
  { name: 'Sec-GPC', direction: 'request', category: 'Fetch metadata', meaning: 'Global Privacy Control: the user asks that their data is not sold or shared.', example: '1', spec: 'Global Privacy Control' },
  { name: 'DNT', direction: 'request', category: 'Fetch metadata', meaning: 'Do Not Track: asked sites not to track the user; the standard was abandoned and most sites ignored it.', example: '1', spec: 'Tracking Preference Expression (retired)', deprecated: true },

  // WebSocket
  { name: 'Sec-WebSocket-Key', direction: 'request', category: 'WebSocket', meaning: 'A random Base64 value the client sends to open a WebSocket handshake.', example: 'dGhlIHNhbXBsZSBub25jZQ==', spec: 'RFC 6455' },
  { name: 'Sec-WebSocket-Accept', direction: 'response', category: 'WebSocket', meaning: 'A hash of the client key, which proves the server understood the WebSocket handshake.', example: 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=', spec: 'RFC 6455' },
  { name: 'Sec-WebSocket-Version', direction: 'both', category: 'WebSocket', meaning: 'The WebSocket protocol version, which is 13; a server may reply with the versions it supports.', example: '13', spec: 'RFC 6455' },
  { name: 'Sec-WebSocket-Protocol', direction: 'both', category: 'WebSocket', meaning: 'The subprotocols the client offers, and the one the server chose.', example: 'graphql-transport-ws', spec: 'RFC 6455' },
  { name: 'Sec-WebSocket-Extensions', direction: 'both', category: 'WebSocket', meaning: 'The protocol extensions offered and accepted, such as per-message compression.', example: 'permessage-deflate; client_max_window_bits', spec: 'RFC 6455' },

  // Diagnostics and other
  { name: 'Server-Timing', direction: 'response', category: 'Diagnostics and other', meaning: 'Server-side timings for the request, which the browser shows in developer tools.', example: 'db;dur=53, app;dur=47.2', spec: 'Server Timing' },
  { name: 'traceparent', direction: 'request', category: 'Diagnostics and other', meaning: 'The trace ID, parent span ID and flags that link a request into a distributed trace.', example: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01', spec: 'W3C Trace Context' },
  { name: 'tracestate', direction: 'request', category: 'Diagnostics and other', meaning: 'Vendor-specific trace data that travels with traceparent.', example: 'congo=t61rcWkgMzE', spec: 'W3C Trace Context' },
  { name: 'X-Request-ID', direction: 'both', category: 'Diagnostics and other', meaning: 'An ID given to one request so it can be followed through logs; X-Correlation-ID is used the same way.', example: 'f058ebd6-02f7-4d3f-942e-904344e8cde5', spec: 'Non-standard' },
  { name: 'X-RateLimit-Limit', direction: 'response', category: 'Diagnostics and other', meaning: 'The number of requests allowed in the current window; the exact meaning varies between APIs.', example: '100', spec: 'Non-standard' },
  { name: 'X-RateLimit-Remaining', direction: 'response', category: 'Diagnostics and other', meaning: 'The number of requests left in the current window.', example: '42', spec: 'Non-standard' },
  { name: 'X-RateLimit-Reset', direction: 'response', category: 'Diagnostics and other', meaning: 'When the window resets: a Unix timestamp in some APIs and a number of seconds in others.', example: '1735689600', spec: 'Non-standard' },
];
