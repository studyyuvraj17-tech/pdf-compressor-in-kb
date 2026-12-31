import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("inline JavaScript parses without executing browser code", () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const executable = scripts.filter(([, attrs, body]) =>
    !/\bsrc\s*=/.test(attrs) &&
    !/application\/ld\+json/i.test(attrs) &&
    body.trim().length > 0
  );
  assert.ok(executable.length > 0, "expected at least one inline JavaScript block");
  for (const [, attrs, body] of executable) {
    assert.doesNotThrow(() => new Function(body), `inline script should parse (attributes: ${attrs})`);
  }
});

test("homepage exposes 300 KB and 400 KB presets and explains maximum-size targets", () => {
  for (const size of [20, 50, 100, 200, 300, 400, 500, 1024]) {
    assert.match(html, new RegExp(`data-kb="${size}"`), `expected ${size} KB preset`);
  }
  assert.match(html, /maximum file-size limits, not exact output sizes/i);
  assert.match(html, /Within your size limit/);
});

test("target size has matching HTML and JavaScript bounds", () => {
  assert.match(html, /id="kb"[^>]*min="10"[^>]*max="100000"[^>]*step="1"/);
  assert.match(html, /kb<10\|\|kb>100000/);
  assert.match(html, /file\.size>100\*1024\*1024/);
});

test("compression validates the PDF and limits browser workload", () => {
  assert.match(html, /invalid-pdf/);
  assert.match(html, /encrypted-pdf/);
  assert.match(html, /pdf\.numPages>150/);
  assert.match(html, /maxPixels=8000000/);
  assert.match(html, /isEvalSupported:false/);
});

test("lossless save is attempted without pretending encryption is ignored", () => {
  assert.match(html, /PDFDocument\.load\(bytes,\{updateMetadata:false\}\)/);
  assert.doesNotMatch(html, /ignoreEncryption\s*:\s*true/);
  assert.match(html, /Target reached using image-based compression/);
});

test("download object URLs are revoked when replaced and on page unload", () => {
  assert.match(html, /URL\.revokeObjectURL\(activeObjectUrl\)/);
  assert.match(html, /beforeunload/);
});

test("the page reports the measured output size and whether the target was met", () => {
  assert.match(html, /var under=result\.size<=target/);
  assert.match(html, /result\.size>target/);
  assert.match(html, /Target not reached/);
});

test("canonical and sitemap metadata use the production host consistently", async () => {
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
  assert.ok(canonical, "homepage should declare a canonical URL");
  const host = new URL(canonical).host;
  assert.equal(host, "www.pdfcompressinkb.com");
  const sitemap = await readFile(new URL("../sitemap.xml", import.meta.url), "utf8");
  const urls = sitemap.split("<loc>").slice(1).map((part) => part.split("</loc>")[0]);
  assert.ok(urls.length > 0, "sitemap should contain URLs");
  assert.ok(urls.every((url) => new URL(url).host === host), "sitemap URLs should use the canonical host");
});

test("Vercel deployment defines baseline security headers and permits required assets", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  const apexRedirect = config.redirects?.find((rule) =>
    rule.source === "/:path*" &&
    rule.destination === "https://www.pdfcompressinkb.com/:path*" &&
    rule.permanent === true
  );
  assert.ok(apexRedirect, "Vercel should permanently redirect the apex host to the canonical www host");
  assert.deepEqual(apexRedirect.has, [{ type: "host", value: "pdfcompressinkb.com" }]);
  const headers = config.headers?.[0]?.headers ?? [];
  const values = Object.fromEntries(headers.map(({ key, value }) => [key.toLowerCase(), value]));
  assert.equal(values["x-content-type-options"], "nosniff");
  assert.equal(values["x-frame-options"], "DENY");
  assert.match(values["content-security-policy"] ?? "", /object-src 'none'/);
  assert.match(values["content-security-policy"] ?? "", /https:\/\/cdnjs\.cloudflare\.com/);
  assert.match(values["content-security-policy"] ?? "", /worker-src 'self' blob:/);
});


test("robots.txt advertises the sitemap on the canonical host", async () => {
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
  assert.ok(canonical, "homepage should declare a canonical URL");
  const canonicalOrigin = new URL(canonical).origin;
  const robots = await readFile(new URL("../robots.txt", import.meta.url), "utf8");
  const sitemapUrl = robots.match(/^Sitemap:\s*(\S+)\s*$/im)?.[1];
  assert.ok(sitemapUrl, "robots.txt should advertise a sitemap");
  assert.equal(new URL(sitemapUrl).origin, canonicalOrigin, "robots sitemap should use the canonical origin");
});

test("sitemap contains the maintained English pages, size tools and localized homepages", async () => {
  const origin = "https://www.pdfcompressinkb.com";
  const sitemap = await readFile(new URL("../sitemap.xml", import.meta.url), "utf8");
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  const base = ["/", "/about/", "/contact/", "/how-it-works/", "/privacy-policy/", "/terms/", "/disclaimer/", "/guides/", "/guides/pdf-size-budget/", "/guides/compression-test-guide/", "/guides/compression-troubleshooting/"];
  const sizes = ["50kb", "100kb", "200kb", "500kb", "1mb"].map(x => "/compress-pdf-to-" + x + "/");
  const languages = "ar az bg bs cs da de el es fa fa-af fi fr he hr hu id it ja km ko lt mn ms nl no pl pt ro ru sr sv th tr zh-cn zh-tw".split(" ").map(x => "/" + x + "/");
  assert.deepEqual(urls.sort(), [...base, ...sizes, ...languages].map(x => origin + x).sort());
  const cloudflareHeaders = await readFile(new URL("../_headers", import.meta.url), "utf8");
  assert.match(cloudflareHeaders, /X-Robots-Tag: noindex, follow/);
  assert.match(cloudflareHeaders, /\/compress-pdf-between-\*/);
  assert.doesNotMatch(cloudflareHeaders, /\/compress-pdf-to-\*/);
});

test("PDF processing libraries are lazy-loaded only when compression is requested", () => {
  assert.equal(html.includes('src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"'), false,
    "PDF.js should not be parser-loaded during the initial page load");
  assert.equal(html.includes('src="https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"'), false,
    "pdf-lib should not be parser-loaded during the initial page load");
  assert.ok(html.includes("function loadPdfLibraries()"));
  assert.ok(html.includes("await loadPdfLibraries()"));
  assert.ok(html.includes("GlobalWorkerOptions.workerSrc"));
  assert.ok(html.includes("libraries-unavailable"));
});

test("homepage retains the site-wide design stylesheet and shared homepage styles", async () => {
  assert.ok(html.includes('href="/assets/site-system.css?v=2"'),
    "homepage should retain its current shared stylesheet");
  assert.ok(html.includes("box-sizing:border-box"), "critical box sizing should remain inline");
  assert.ok(html.includes("body{"), "critical body reset should remain inline");
  const consent = await readFile(new URL("../assets/consent.js", import.meta.url), "utf8");
  assert.ok(consent.includes('if (!document.querySelector(\'link[rel="stylesheet"][href^="/assets/site-system.css"]\'))'),
    "consent script should not inject a second copy of the shared stylesheet");
});


test("compression results provide a before-download PDF preview and method disclosure", () => {
  assert.match(html, /function addPreview\(card,result,sourceFile,method\)/);
  assert.match(html, /Image-based compression/);
  assert.match(html, /Lossless/);
  assert.match(html, /Text may be flattened into images/);
  assert.match(html, /Preview before download/);
  assert.match(html, /Download compressed PDF/);
});

test("preview is bounded to three pages and supports comparison and zoom", () => {
  assert.match(html, /Math\.min\(3,docs\[0\]\.numPages,docs\[1\]\.numPages\)/);
  assert.match(html, /previewState\.mode="both"/);
  assert.match(html, /previewState\.zoom=Math\.min\(2\.2,previewState\.zoom\+\.15\)/);
  assert.match(html, /previewState\.zoom=Math\.max\(\.65,previewState\.zoom-\.15\)/);
  assert.match(html, /Try a softer quality/);
  assert.match(html, /Adjust target size/);
});


test("privacy consent script is syntactically valid", async () => {
  const consent = await readFile(new URL("../assets/consent.js", import.meta.url), "utf8");
  assert.doesNotThrow(() => new Function(consent));
});

test("all maintained pages agree with the redirect destination and sitemap", async () => {
  const sitemap = await readFile(new URL("../sitemap.xml", import.meta.url), "utf8");
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]));
  for (const url of urls) {
    assert.equal(url.origin, "https://www.pdfcompressinkb.com");
    const file = await readFile(new URL(".." + url.pathname + "index.html", import.meta.url), "utf8");
    assert.equal(file.match(/<link rel="canonical" href="([^"]+)"/i)?.[1], url.href);
  }
});


test("homepage provides a synthetic test file, preservation mode and exact byte results", () => {
  assert.match(html, /id="sample-pdf"/);
  assert.match(html, /id="preserve-text"/);
  assert.match(html, /if\(!result&&preserve\)/);
  assert.match(html, /Exact output bytes/);
  assert.match(html, /!sampleSelected&&window\.__pdfkbAnalyticsAllowed===true/);
});

test("AdSense ownership verification matches the seller record without premature ad loading", async () => {
  const ads = await readFile(new URL("../ads.txt", import.meta.url), "utf8");
  const id = html.match(/name="google-adsense-account" content="ca-(pub-\d+)"/)?.[1];
  assert.ok(id);
  assert.ok(ads.includes("google.com, " + id + ", DIRECT"));
  assert.doesNotMatch(html, /<script[^>]*src="https:\/\/pagead2\.googlesyndication\.com/);
});

test("sitemap includes every indexable directory route and only canonical, non-redirect pages", async () => {
  const root = new URL("../", import.meta.url);
  const origin = "https://www.pdfcompressinkb.com";
  const config = JSON.parse(await readFile(new URL("vercel.json", root), "utf8"));
  const sitemap = await readFile(new URL("sitemap.xml", root), "utf8");
  const sitemapURLs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.equal(new Set(sitemapURLs).size, sitemapURLs.length, "duplicate sitemap URL");
  const excludedRoots = config.headers
    .filter(rule => rule.headers.some(h => h.key.toLowerCase() === "x-robots-tag" && /\bnoindex\b/i.test(h.value)))
    .map(rule => {
      assert.ok(rule.source.endsWith("/:path*"), "update sitemap audit for new noindex rule syntax");
      return rule.source.slice(0, -":path*".length);
    });

  async function collectRoutes(directory, prefix = "/") {
    const routes = [];
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules") {
        routes.push(...await collectRoutes(new URL(entry.name + "/", directory), prefix + entry.name + "/"));
      } else if (entry.isFile() && entry.name === "index.html") {
        routes.push([prefix, await readFile(new URL(entry.name, directory), "utf8")]);
      }
    }
    return routes;
  }

  const routes = new Map(await collectRoutes(root));
  const expectedURLs = [];
  for (const [path, page] of routes) {
    const canonical = page.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
    const metaNoindex = /<meta\b(?=[^>]*\bname=["'](?:robots|googlebot)["'])(?=[^>]*\bnoindex\b)[^>]*>/i.test(page);
    const redirect = /<meta\b(?=[^>]*\bhttp-equiv=["']refresh["'])[^>]*>/i.test(page);
    if (redirect) {
      assert.ok(canonical, `redirect should name its canonical destination: ${path}`);
      const target = new URL(canonical);
      assert.equal(target.origin, origin);
      const destination = routes.get(target.pathname);
      assert.ok(destination, `redirect target should exist: ${path}`);
      assert.doesNotMatch(destination, /<meta\b(?=[^>]*\bhttp-equiv=["']refresh["'])[^>]*>/i);
      assert.equal(destination.match(/<link rel="canonical" href="([^"]+)"/i)?.[1], canonical,
        `redirect target should name itself as canonical: ${path}`);
    }
    if (metaNoindex || redirect || excludedRoots.some(prefix => path.startsWith(prefix))) continue;
    assert.equal(canonical, origin + path, `indexable route must be self-canonical: ${path}`);
    expectedURLs.push(canonical);
  }
  assert.deepEqual(sitemapURLs.sort(), expectedURLs.sort());
});

test("new preset pages have the full tool, a real preselected target and useful guide", async () => {
  for (const [slug, kb] of [["50kb",50],["100kb",100],["200kb",200],["500kb",500],["1mb",1024]]) {
    const page = await readFile(new URL("../compress-pdf-to-" + slug + "/index.html",import.meta.url),"utf8");
    assert.match(page,new RegExp('id="kb"[^>]*value="'+kb+'"'));
    assert.match(page,new RegExp('data-kb="'+kb+'" class="active" aria-pressed="true"'));
    assert.match(page,/id="preserve-text"/);
    assert.match(page,/id="sample-pdf"/);
    assert.match(page,/id="home-plan-output"/);
    assert.match(page,/src="\/assets\/target-compressor.js/);
    assert.match(page,/src="\/assets\/target-planner.js/);
    assert.doesNotMatch(page,/<meta[^>]*name="robots"[^>]*noindex/i);
  }
});
test("localized homepages use safe shared actual-byte compression and reciprocal hreflang", async () => {
  const links = page => [...page.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map(m=>[m[1],m[2]]);
  const cluster = links(html);
  assert.equal(cluster.length,38);
  for(const [locale,url] of cluster){
    if(locale==="x-default"||locale==="en")continue;
    const page=await readFile(new URL(".."+new URL(url).pathname+"index.html",import.meta.url),"utf8");
    assert.deepEqual(links(page),cluster);
    assert.match(page,/src="\/assets\/compact-compressor.js/);
    const config=JSON.parse(page.match(/<script type="application\/json" id="compact-config">([\s\S]*?)<\/script>/)[1]);
    for(const key of ["invalid","target","error","loading","download","image","original","resave","over","check"]) assert.ok(config[key],url+" missing "+key);
    for(const id of ["file","kb","go","bar","out","drop","fname","fsize"])assert.equal([...page.matchAll(new RegExp('id="'+id+'"','g'))].length,1,url+" "+id);
    assert.doesNotMatch(page,/ignoreEncryption\s*:\s*true/);
  }
  for(const asset of ["compact-compressor.js","target-compressor.js","target-planner.js"]){
    const js=await readFile(new URL("../assets/"+asset,import.meta.url),"utf8");assert.doesNotThrow(()=>new Function(js));
    if(asset.includes("compressor")){assert.match(js,/isEvalSupported:false/);assert.match(js,/maxPixels=8000000/);assert.doesNotMatch(js,/ignoreEncryption\s*:\s*true/);}
  }
});
test("unreviewed translated intermediary and support pages use portable noindex and no hreflang", async () => {
  for(const locale of "de es fr it ja ko no pt".split(" ")){
    const folder=new URL("../"+locale+"/",import.meta.url);
    for(const entry of await readdir(folder,{withFileTypes:true})){
      if(!entry.isDirectory())continue;
      const page=await readFile(new URL(entry.name+"/index.html",folder),"utf8");
      assert.match(page,/<meta name="robots" content="noindex,follow">/);
      assert.doesNotMatch(page,/<link[^>]*hreflang=/);
    }
  }
  const dz=await readFile(new URL("../dz/index.html",import.meta.url),"utf8");
  assert.match(dz,/<meta name="robots" content="noindex,follow">/);
});

test("compact compressor validates a selected file, reports exact bytes, and rejects invalid PDFs", async () => {
  const { runInNewContext } = await import("node:vm");
  const js = await readFile(new URL("../assets/compact-compressor.js",import.meta.url),"utf8");
  const page = await readFile(new URL("../es/index.html",import.meta.url),"utf8");
  const config=page.match(/<script type="application\/json" id="compact-config">([\s\S]*?)<\/script>/)[1];
  function element(){
    return { textContent:"",value:"",disabled:false,children:[],listeners:{},style:{},
      classList:{add(){},remove(){}},setAttribute(){},addEventListener(name,fn){this.listeners[name]=fn;},
      append(...nodes){this.children.push(...nodes);},replaceChildren(){this.children=[];} };
  }
  const ids=Object.fromEntries(["compact-config","file","kb","go","out","drop","fname","fsize","bar"].map(id=>[id,element()]));
  ids["compact-config"].textContent=config;ids.kb.value="100";ids.bar.firstElementChild=element();
  let callbacks={},revoked=0,created=0;
  const globals={document:{documentElement:{lang:"es"},getElementById:id=>ids[id],
      createElement:()=>element(),querySelectorAll:()=>[]},
    URLSearchParams,location:{search:"?size=50"},Intl,Blob,Uint8Array,URL:{createObjectURL(){created++;return "blob:mock";},revokeObjectURL(){revoked++;}},
    window:{addEventListener(name,fn){callbacks[name]=fn;}},console};
  runInNewContext(js,globals);
  assert.equal(ids.kb.value,"50");
  const sample=new Blob(["%PDF-1.7\nsynthetic test"],{type:"application/pdf"});sample.name="sample.pdf";
  ids.file.listeners.change({target:{files:[sample]}});
  await ids.go.listeners.click();
  assert.equal(created,1);
  assert.match(ids.out.children.map(e=>e.textContent).join(" "),/≤/);
  assert.equal(ids.out.children.at(-1).download,"sample-compressed.pdf");
  const bad=new Blob(["not a valid PDF"],{type:"application/pdf"});bad.name="bad.pdf";
  ids.file.listeners.change({target:{files:[bad]}});
  await ids.go.listeners.click();
  assert.equal(ids.out.children[0].className,"err");
  assert.equal(created,1);assert.equal(revoked,1);
});
