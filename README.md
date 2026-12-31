# PDFCompressInKB

A static, browser-based PDF compressor that attempts a lossless PDF re-save first, then uses image-based compression when needed.

## How compression works

1. The browser validates the PDF signature and input limits.
2. The tool tries to re-save the original PDF without image conversion.
3. If that does not reach the target, it tests a bounded set of page-rendering scales and JPEG quality levels.
4. Each candidate is serialized as a PDF and measured by its actual byte size.
5. The tool reports whether the requested limit was reached. Image-based compression may remove selectable text, links, form fields, bookmarks, tags and other document features.

A target size is not guaranteed for every document. Always inspect the downloaded PDF before submitting it to a portal.

## Browser limits

- Input file limit: 100 MiB.
- Page limit for image-based compression: 150 pages.
- Maximum rendered canvas area per page: 8 million pixels.
- Compression tries up to eleven ordered scale and JPEG quality combinations. This bounds the amount of browser work, but complex PDFs may still take time.

These limits are deliberate safeguards for browser memory and responsiveness. The workflow runs locally in the browser; analytics and external library requests are separate website requests.

## Development checks

No package installation is required for the static regression checks. With Node.js 22 or later, run:

```sh
node --test tests/review-checks.mjs
```

GitHub Actions runs these checks for pull requests and pushes to `main` or `fix/**`.

## Deployment / SEO checks

The homepage canonical URL and sitemap currently use `https://www.pdfcompressinkb.com/`. Before deployment, verify that this is the production hostname, HTTPS works, and redirects consistently resolve to the canonical host. If the production hostname changes, update canonical URLs, hreflang links, structured data and sitemap entries together.

## December 2026 release

- Optional text-preservation mode avoids rendering pages to images. It can return an over-limit output; a structural re-save is not a guarantee that digital signatures remain valid.
- Synthetic sample PDF generation runs locally and lets users test real output sizes without personal documents. Sample custom compression analytics events are excluded.
- Exact output bytes and difference from the limit are displayed.
- Ownership verification uses the existing AdSense publisher ID in a meta tag and ads.txt. Do not enable ads until the site is approved, a Google-certified CMP is configured where required, deployment CSP is updated for the actual approved advertising integration, and ad placement and privacy settings are reviewed. Do not use the analytics-only consent banner for ad consent.

## Indexing policy (31 December 2026)

The sitemap contains the maintained English resources, five fully functional size-target tools and 36 localized compressor homepages. The language alternates are reciprocal only among the main language homepages. Repetitive size-range pages, localized size funnels, outdated localized support/legal copies and the mixed-language Dzongkha page remain accessible but carry HTML noindex. Vercel and Cloudflare no longer suppress all language or exact-size routes. The original English support pages remain canonical.

The full target tools share assets/target-compressor.js and assets/target-planner.js, derived from the homepage compressor; localized and range pages share assets/compact-compressor.js. When changing compression behavior, review both implementations and the homepage, then run the regression suite.
