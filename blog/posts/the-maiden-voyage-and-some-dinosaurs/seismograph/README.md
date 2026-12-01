# Real observed seismograph — newsletter draft

Self-contained, dependency-free browser widget with one small locally vendored seismic decoder. This directory is an unpublished draft. No cloud service, account, API key, paid API, proxy, background job or schedule was created. No geolocation permission was requested during development.

## Use / embed

Serve this directory over HTTPS (localhost also works); open `index.html`. No build step. A `file://` URL cannot reliably fetch ES modules or the bundled catalog.

```html
<iframe src="./seismograph/index.html"
  title="Observed ground-motion waveform from a public seismic station"
  allow="geolocation" loading="lazy"
  style="width:100%;min-height:820px;border:0"></iframe>
```

If the parent origin differs, explicitly allow the iframe origin in the parent's `Permissions-Policy: geolocation` response header. Without that permission the manual station selector remains usable. Do not loosen unrelated permissions. This widget never asks for location on load. The parent can explicitly stop the widget when hiding/removing it with `iframe.contentWindow.postMessage('seismograph-stop', location.origin)` when same-origin; page exit, document hiding and IntersectionObserver offscreen detection also stop the stream. No automatic resume.

IBM Plex Mono and Space Grotesk font stacks are specified, with local system fallbacks. No fonts are fetched. The parent may later bundle licensed local fonts and add local `@font-face` rules. This iframe does not inherit fonts loaded by its parent.

## Data contract and provenance

- Official supported live endpoint: `wss://rtserve.earthscope.org/seedlink`, WebSocket subprotocol `SeedLink3.1`.
- Protocol: `HELLO`, `STATION <station> <network>`, `SELECT <location>BHZ.D`, `TIME <UTC start about two minutes ago>`, `END`; each command is one WebSocket frame. This requests observed MiniSEED v2 packets, not earthquake catalog events or synthetic signals.
- Official [EarthScope streaming documentation](https://docs.earthscope.org/service/seedlink) documents WSS on port 443, v3/v4 support, at most 5 concurrent connections, and no continuity/latency guarantee. This implementation uses one connection and sends no heartbeat.
- Current [FDSN dataselect documentation](https://service.earthscope.org/fdsnws/dataselect/1/) explicitly forbids continuous real-time polling. Therefore no 30-second archive refresh loop is implemented. The legacy `https://service.iris.edu/irisws/timeseries/1/` ASCII service returned HTTP 404 on December 1, 2026. WSS is the current live solution.
- Public metadata are from [FDSN station](https://service.earthscope.org/fdsnws/station/1/), intersected once at build time with [EarthScope stream IDs](https://rtserve.earthscope.org/streamids). Exact query URLs, response SHA256 hashes and UTC retrieval time are in `catalog.json`; the metadata response is retained in `catalog-source.txt`.
- The bundled catalog contains 88 public BHZ stations from **BK, IU and II only**, as exposed at catalog acquisition. It is not every global station. Current availability is checked by an actual fresh packet, not inferred from metadata. A nearby search tries at most three candidates, closest first, then stops. It may be far from the reader.
- Default: **BK.CMB.00.BHZ**, public station at **38.03455, −120.386513**, 40 samples/s in the verified capture. This was the closest included catalog station to the San Francisco Bay starting point at acquisition. The UI always names the selected station and shows its public coordinates, source and non-tracking external map link.
- No instrument response is removed. Units are **uncalibrated instrument counts**, not mm/s, acceleration, earthquake magnitude or shaking at a reader's location. Samples are not detrended, smoothed or cosmetically normalized. The vertical extent auto-fits raw values and is labeled numerically. Paths break at data gaps; the horizontal extent is 120 seconds ending at the latest observed sample, not a pretend moving 'now' axis.
- `snapshot.seedlink` contains actual received binary packets with SeedLink headers. `snapshot.json` contains decoded counts and sample times. `snapshot.svg` is a static email/browser preview of those exact samples. `receipt.json` records source, UTC capture times, sample count, rate, latency, packet count and SHA256 hashes.
- Verified capture: 6 packets, 2,520 samples, **2026-12-01T06:50:15.894Z–06:51:18.869Z**, captured **06:52:21.093Z**; most recent plotted sample was approximately **62 seconds old** at capture. UTC is explicit for scientific sample times; local user-facing narrative can convert to America/Chicago (December 1, 00:52 CST capture).

## Privacy / safety / limits

Only clicking “Find a nearby station” calls browser geolocation, with high accuracy disabled and an 8-second timeout. Exact coordinates are passed only into a local rounding function, rounded to 0.1° before local distance ranking, then discarded. No location or station preferences are persisted. Browser/OS geolocation providers have their own behavior. EarthScope receives the user's IP and chosen public station code, which can imply a broad region. The widget has no analytics, cookies, tracking map embed, third-party font requests or browser storage.

Start opens one stream. Pause and Stop close it. A hidden tab, offscreen iframe/widget, page exit or explicit parent stop closes it. Start is required again. Failure closes it without a reconnect loop. The 25-second idle limit applies during handshake and between packets. A first packet must end within the last 5 minutes (and no more than 30 seconds into the future); otherwise the connection fails closed. The bounded nearby search may advance through its remaining candidates after failure; no more than three are tried. No station claims to be online until a genuine recent packet arrives.

Runtime bounds: binary WebSocket frame ≤65,544 bytes, MiniSEED sample count ≤20,000 per record, rate ≤1,000 Hz, ≤32 blockettes without cycles, strictly validated codes/timestamps/byte order/encoding/amplitude, buffer ≤24,000 points/120 seconds. Header timestamp support is standard big-endian MiniSEED v2, encodings 1/3/4/5/10/11; unsupported formats fail closed. No MiniSEED v3 support. A limit is applied after receipt of a browser WebSocket frame because browser APIs do not offer streaming frame-size rejection; processing and retained memory are bounded.

The bundled same-origin catalog has an 8-second fetch timeout and a streaming 300 KB body limit; catalog generation has a 20-second timeout and 1.5 MB limit per response. Dynamic strings are rendered with `textContent`/safe SVG DOM APIs; the static SVG renderer XML-escapes labels. A restrictive CSP allows only local assets plus the exact WSS origin. The UI uses native buttons/select, visible focus, live status text, SVG title/description, keyboard controls and no animated waveform tween. Reduced-motion limits redraw frequency to once per second. No proxy or CORS bypass is used.

This is educational only, **not earthquake early warning**. Internet/provider outages, metadata drift, sparse coverage and data gaps are expected. If direct WSS is blocked, the widget stays offline and keeps any existing real plot with its timestamps; it never substitutes fake data. A future approved same-origin relay would need a fixed provider/station allowlist, connection/concurrency/time/byte limits, no coordinate inputs, no credentials in the browser and explicit operational approval; none was created here.

## Verification

Run from this directory with Node 24+:

```powershell
npm test
npm run smoke
```

`npm test` is the full standalone widget suite: local nearest-station calculation using synthetic coordinates, chart axes/gaps, MiniSEED integer parsing and rejection, buffering, safe SVG escaping, start/stop/pause lifecycle, hidden/destroy behavior, three-candidate bound, no auto-reconnect, timeout, timer cleanup and bounded UTF-8 body handling. No location permissions are used by tests.

`npm run smoke` makes one bounded, read-only real provider connection, parses actual packets and regenerates the timestamped scientific snapshot and receipt. It exits on ≥60 seconds of observed samples or within 30 seconds on failure. It is an on-demand verification command, not a schedule or worker. `npm run catalog` refreshes the fixed public catalog on demand; it never receives visitor coordinates.

Network evidence on December 1, 2026: Node native WebSocket successfully received/decoded actual MiniSEED from the exact WSS endpoint. A separate HTTPS Upgrade handshake with `Origin: https://abhikhur.com` returned **101 Switching Protocols**, `Sec-WebSocket-Protocol: SeedLink3.1`, and `Access-Control-Allow-Origin: *`. Curl's subsequent 3-second timeout was intentional after the successful upgrade, with no streaming command sent. WSS uses an Origin handshake rather than HTTP fetch CORS; the browser does not need a direct station metadata fetch because the catalog is bundled. An FDSN no-data HTTP response separately exposed `Access-Control-Allow-Origin: *`.

**Rendered browser/mobile/keyboard QA is not claimed by this subtask.** Parent integration owns that check, including the real browser's WebSocket handshake, geolocation denial, iframe Permissions-Policy and visibility behavior. The source was syntax-checked and unit/integration-tested; a Node transport check is not equivalent to rendered browser QA.

`email-preview.html` is a static browser preview. Email cannot execute this JS. Most email clients also lack reliable SVG support: rasterize `snapshot.svg` to PNG and host/embed that image, with a timestamp and an approved absolute “Open live view” link before any actual email send. No live URL is published by this task.

## Vendored decoder

Only `seedcodec.mjs` from **seisplotjs 3.2.7** is vendored, under MIT (`vendor/LICENSE-seisplotjs.txt`). Upstream author: Philip Crotwell, University of South Carolina. Source package: `https://unpkg.com/seisplotjs@3.2.7/dist/seedcodec.mjs`; upstream [project/documentation](https://crotwell.github.io/seisplotjs/). Exact SHA256: `e0bce78053749fe88236ea3ba13642ef0dfa96e889680afd6b00653cf5377527`. No runtime CDN imports or NPM dependencies. The bounded MiniSEED header/transport/chart/controller code is local and uses this decoder for standard integer/float/Steim samples.

The skills used were test-driven-development (red/green core, lifecycle and security-edge tests), frontend-design (the brief's instrument-like palette/type and single-chart restraint), security-review (location/network/input/DOM trust boundaries), and verification-before-completion (actual API receipts and explicit browser-QA limitation). Firecrawl CLI was not available; bounded official-source browsing and direct public endpoint checks were used instead, without installing/authenticating a research service.
