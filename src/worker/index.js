import { handleSeoApi } from "./seo-api.js";
import siteForgeAiHandler from "../server/api/siteforge-ai.js";

const MAIN_HOST = "targetbud.com";
// Insights is the only hostname that serves the SEO Analyzer.
const SEO_HOSTS = new Set(["insights.targetbud.com"]);
const SITEFORGE_HOSTS = new Set(["siteforge.targetbud.com", "siteforge-branding-preview-targetbud1.thari6262.workers.dev"]);
const WORKERS_DEV_HOST = "targetbud1.thari6262.workers.dev";

const NOINDEX_PUBLIC_PATHS = new Set(["/privacy-policy", "/terms", "/disclaimer", "/cookie-policy", "/browser-mcp"]);
const PUBLIC_SITEMAP_PATHS = [
  "/",
  "/about",
  "/contact",
  "/blog",
  "/blog/seo-audit-checklist-for-small-business-websites",
  "/blog/how-to-write-seo-friendly-blog-posts",
  "/blog/title-tags-meta-descriptions-headings-guide",
  "/free-tools",
  "/free-tools/roi-calculator",
  "/free-tools/organic-keyword-explorer",
  "/free-tools/meta-tag-checker",
  "/free-tools/keyword-density-checker",
  "/free-tools/serp-snippet-preview",
  "/free-tools/robots-txt-tester",
  "/free-tools/sitemap-generator",
  "/free-tools/heading-analyzer",
  "/free-tools/canonical-checker",
  "/free-tools/internal-link-analyzer",
  "/free-tools/redirect-checker",
  "/free-tools/schema-generator"
];

const PUBLIC_PAGE_META = {
  "/": {
    title: "Free Website SEO Audit & SEO Checker | TargetBud",
    description: "Run a free website SEO audit with TargetBud. Check page titles, meta descriptions, headings, redirects, canonical tags, sitemaps and broken links. No signup."
  },
  "/about": {
    title: "About TargetBud | Free Website SEO Audit",
    description: "Learn about TargetBud, a free website SEO audit tool for checking technical and on-page SEO issues."
  },
  "/contact": {
    title: "Contact TargetBud | Support and Feedback",
    description: "Contact TargetBud with questions, feedback or suggestions about the free website SEO audit tool."
  },
  "/privacy-policy": {
    title: "Privacy Policy | TargetBud",
    description: "Read the TargetBud privacy policy and learn how information is handled when you visit the website or use its tools."
  },
  "/terms": {
    title: "Terms of Service | TargetBud",
    description: "Read the terms for using TargetBud's free website SEO audit tools and services."
  },
  "/disclaimer": {
    title: "Disclaimer | TargetBud",
    description: "Understand the limitations of TargetBud SEO audit scores, recommendations and third-party data."
  },
  "/cookie-policy": {
    title: "Cookie Policy | TargetBud",
    description: "Learn how TargetBud uses essential, analytics and advertising cookies and how to manage your choices."
  },
  "/browser-mcp": {
    title: "Browser MCP | TargetBud",
    description: "TargetBud Browser MCP utility."
  },
  "/free-tools": {
    title: "Free SEO & Marketing Tools | TargetBud",
    description: "Explore free TargetBud SEO and marketing tools: meta tag checker, SERP snippet preview, robots.txt tester, sitemap generator, redirect checker, schema generator and more."
  },
  "/free-tools/roi-calculator": {
    title: "Free Marketing ROI Calculator | TargetBud",
    description: "Calculate marketing return on investment with simple ROI and campaign estimates using ad spend, leads, conversion rate and average sale value."
  },
  "/free-tools/organic-keyword-explorer": {
    title: "Organic Keyword Explorer | TargetBud",
    description: "Discover keywords where any website ranks in Google's organic search results. Free public tool, no login required."
  },
  "/organic-keyword-explorer": {
    title: "Organic Keyword Explorer | TargetBud",
    description: "Discover keywords where any website ranks in Google's organic search results. Free public tool, no login required."
  },
  "/free-tools/meta-tag-checker": {
    title: "Free Meta Tag Checker | TargetBud",
    description: "Analyze title tags, meta descriptions, robots directives, canonical links, Open Graph and Twitter Card tags on any public webpage."
  },
  "/free-tools/keyword-density-checker": {
    title: "Free Keyword Density Checker | TargetBud",
    description: "Analyze 1-word, 2-word and 3-word keyword frequency and density from any webpage URL or pasted text."
  },
  "/free-tools/serp-snippet-preview": {
    title: "Free SERP Snippet Preview Tool | TargetBud",
    description: "Preview how your title tag, URL and meta description appear on desktop and mobile Google search results."
  },
  "/free-tools/robots-txt-tester": {
    title: "Free Robots.txt Tester | TargetBud",
    description: "Test and validate robots.txt rules for Googlebot, Bingbot and AI crawlers against any path."
  },
  "/free-tools/sitemap-generator": {
    title: "Free XML Sitemap Generator | TargetBud",
    description: "Generate a valid XML sitemap by crawling a public website or converting a list of URLs."
  },
  "/free-tools/heading-analyzer": {
    title: "Free Heading Analyzer (H1–H6) | TargetBud",
    description: "Inspect H1–H6 heading hierarchy, structure, skipped levels and word counts on any webpage."
  },
  "/free-tools/canonical-checker": {
    title: "Free Canonical URL Checker | TargetBud",
    description: "Detect HTML canonical link tags and HTTP Link canonical headers, self-referencing status and conflicts."
  },
  "/free-tools/internal-link-analyzer": {
    title: "Free Internal Link Analyzer | TargetBud",
    description: "Analyze internal and external links, anchor text distribution and rel=nofollow attributes on any webpage."
  },
  "/free-tools/redirect-checker": {
    title: "Free Redirect Chain Checker | TargetBud",
    description: "Trace HTTP 301, 302, 307 and 308 redirect chains, hop counts, cross-domain redirects and loops."
  },
  "/free-tools/schema-generator": {
    title: "Free JSON-LD Schema Generator | TargetBud",
    description: "Generate valid JSON-LD structured data markup for Article, FAQPage, Product, LocalBusiness, Organization and BreadcrumbList."
  },
  "/blog": {
    title: "SEO Blog: Practical SEO Guides and Tutorials | TargetBud",
    description: "Learn practical SEO with TargetBud guides on website audits, technical SEO, content writing, titles, meta descriptions and headings."
  },
  "/blog/seo-audit-checklist-for-small-business-websites": {
    title: "SEO Audit Checklist for Small Business Websites: 15 Checks That Matter | TargetBud",
    description: "A practical website SEO audit checklist covering indexing, titles, headings, links, sitemaps, mobile usability and content quality—with clear fixes."
  },
  "/blog/how-to-write-seo-friendly-blog-posts": {
    title: "How to Write SEO-Friendly Blog Posts: A Practical Step-by-Step Guide | TargetBud",
    description: "Learn how to plan, structure and publish useful SEO blog posts with search intent, titles, headings, internal links, original examples and on-page checks."
  },
  "/blog/title-tags-meta-descriptions-headings-guide": {
    title: "Title Tags, Meta Descriptions and Headings: How to Optimise Them Correctly | TargetBud",
    description: "A clear guide to SEO title tags, meta descriptions and H1–H3 headings: practical examples, common mistakes and a simple quality-control checklist."
  }
};

const PUBLIC_PAGE_H1 = {
  "/": "Free Website SEO Audit. Find Issues. Know What to Fix.",
  "/about": "A straightforward website SEO audit.",
  "/contact": "We'd love to hear from you.",
  "/privacy-policy": "Privacy policy.",
  "/terms": "Terms of service.",
  "/disclaimer": "Important disclaimer.",
  "/cookie-policy": "Cookie policy.",
  "/free-tools": "Practical SEO & marketing tools. Free to use.",
  "/free-tools/roi-calculator": "Marketing ROI Calculator",
  "/free-tools/organic-keyword-explorer": "Organic Keyword Explorer",
  "/organic-keyword-explorer": "Organic Keyword Explorer",
  "/free-tools/meta-tag-checker": "Meta Tag Checker",
  "/free-tools/keyword-density-checker": "Keyword Density Checker",
  "/free-tools/serp-snippet-preview": "SERP Snippet Preview",
  "/free-tools/robots-txt-tester": "Robots.txt Tester",
  "/free-tools/sitemap-generator": "XML Sitemap Generator",
  "/free-tools/heading-analyzer": "Heading Analyzer (H1–H6)",
  "/free-tools/canonical-checker": "Canonical URL Checker",
  "/free-tools/internal-link-analyzer": "Internal Link Analyzer",
  "/free-tools/redirect-checker": "Redirect Chain Checker",
  "/free-tools/schema-generator": "JSON-LD Schema Generator",
  "/blog": "Practical SEO guides to help your website grow.",
  "/blog/seo-audit-checklist-for-small-business-websites": "SEO Audit Checklist for Small Business Websites: 15 Checks That Matter",
  "/blog/how-to-write-seo-friendly-blog-posts": "How to Write SEO-Friendly Blog Posts: A Practical Step-by-Step Guide",
  "/blog/title-tags-meta-descriptions-headings-guide": "Title Tags, Meta Descriptions and Headings: How to Optimise Them Correctly"
};

const PUBLIC_PAGE_LINKS = [
  ["/", "Home"],
  ["/about", "About"],
  ["/contact", "Contact"],
  ["/blog", "Blogs"],
  ["/free-tools", "Free tools"],
  ["/free-tools/roi-calculator", "ROI calculator"],
  ["/free-tools/organic-keyword-explorer", "Organic Keyword Explorer"],
  ["/free-tools/meta-tag-checker", "Meta Tag Checker"],
  ["/free-tools/keyword-density-checker", "Keyword Density Checker"],
  ["/free-tools/serp-snippet-preview", "SERP Snippet Preview"],
  ["/free-tools/robots-txt-tester", "Robots.txt Tester"],
  ["/free-tools/sitemap-generator", "Sitemap Generator"],
  ["/free-tools/heading-analyzer", "Heading Analyzer"],
  ["/free-tools/canonical-checker", "Canonical Checker"],
  ["/free-tools/internal-link-analyzer", "Internal Link Analyzer"],
  ["/free-tools/redirect-checker", "Redirect Checker"],
  ["/free-tools/schema-generator", "Schema Generator"],
  ["/privacy-policy", "Privacy Policy"],
  ["/terms", "Terms"],
  ["/disclaimer", "Disclaimer"],
  ["/cookie-policy", "Cookie Policy"]
];

const KNOWN_MAIN_PATHS = new Set([
  ...PUBLIC_SITEMAP_PATHS,
  ...NOINDEX_PUBLIC_PATHS,
  "/organic-keyword-explorer",
  "/report",
  "/tools"
]);

function isKnownMainPath(pathname) {
  const normalized = pathname !== "/" && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return KNOWN_MAIN_PATHS.has(normalized) || normalized.startsWith("/tools/");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function addPublicPageSeo(html, pathname) {
  const normalized = pathname !== "/" && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  const meta = PUBLIC_PAGE_META[normalized];
  if (!meta || !/<head\b/i.test(html)) return html;

  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  const canonical = `https://targetbud.com${normalized === "/" ? "/" : normalized}`;
  let output = html
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, `<title>${title}</title>`)
    .replace(/<meta\s+name=["']description["'][^>]*>/i, `<meta name="description" content="${description}" />`)
    .replace(/<link\s+rel=["']canonical["'][^>]*>/i, `<link rel="canonical" href="${canonical}" />`)
    .replace(/<meta\s+property=["']og:title["'][^>]*>/i, `<meta property="og:title" content="${title}" />`)
    .replace(/<meta\s+property=["']og:description["'][^>]*>/i, `<meta property="og:description" content="${description}" />`)
    .replace(/<meta\s+property=["']og:url["'][^>]*>/i, `<meta property="og:url" content="${canonical}" />`)
    .replace(/<meta\s+name=["']twitter:title["'][^>]*>/i, `<meta name="twitter:title" content="${title}" />`)
    .replace(/<meta\s+name=["']twitter:description["'][^>]*>/i, `<meta name="twitter:description" content="${description}" />`);

  if (NOINDEX_PUBLIC_PATHS.has(normalized) || normalized === "/report") {
    output = output
      .replace(/<meta\s+name=["']robots["'][^>]*>/i, "")
      .replace(/<\/head>/i, '<meta name="robots" content="noindex, nofollow" /></head>');
  }

  const crawlableLinks = PUBLIC_PAGE_LINKS
    .map(([href, label]) => `<a href="${href}">${label}</a>`)
    .join(" ");
  const heading = escapeHtml(PUBLIC_PAGE_H1[normalized] || meta.title);
  const noscriptNav = `<noscript><main><h1>${heading}</h1><p>${description}</p><nav aria-label="TargetBud pages">${crawlableLinks}</nav></main></noscript>`;
  return output.replace(/<body\b[^>]*>/i, (bodyTag) => bodyTag + noscriptNav);
}


function isSiteForgeHostname(hostname) {
  return SITEFORGE_HOSTS.has(hostname);
}

// Cloudflare Workers Builds preview URLs use an eight-character build hash
// followed by this exact Worker hostname. Keep the match narrow: do not allow
// arbitrary workers.dev hosts or expose the marketing app on preview URLs.
function isInsightsPreviewHostname(hostname) {
  return /^[a-f0-9]{8}-targetbud1\.thari6262\.workers\.dev$/.test(hostname);
}

function isAllowedHost(hostname, env = {}) {
  return hostname === MAIN_HOST || hostname === "www.targetbud.com" ||
    SEO_HOSTS.has(hostname) || isSiteForgeHostname(hostname) ||
    hostname === WORKERS_DEV_HOST ||
    hostname === "feat-premium-report-experience-targetbud1.thari6262.workers.dev" ||
    hostname === "seo-homepage-search-intent-refresh-2026-12-targetbud1.thari6262.workers.dev";
}

function withIndexingPolicy(response, hostname) {
  if (hostname === MAIN_HOST || hostname === "www.targetbud.com") return response;
  const headers = new Headers(response.headers);
  headers.set("x-robots-tag", "noindex, nofollow");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

function isDocumentNavigation(request) {
  return request.method === "GET" &&
    (request.headers.get("accept") || "").includes("text/html");
}

async function handleSiteForgeAi(request, env) {
  const headers = Object.fromEntries(request.headers.entries());
  let body = {};
  if (request.method !== "GET" && request.method !== "HEAD") {
    try {
      body = await request.json();
    } catch {
      return json({ error: "Request body must be valid JSON." }, 400);
    }
  }

  let statusCode = 200;
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(value) {
      return json(value, statusCode);
    }
  };

  return siteForgeAiHandler({
    method: request.method,
    headers,
    body,
    url: request.url
  }, response, env);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const hostname = url.hostname.toLowerCase();
    if (!isAllowedHost(hostname, env)) return new Response("Unknown TargetBud host", { status: 404 });

    // Keep search-engine discovery on the canonical apex domain only.
    // Every TargetBud subdomain remains usable by people, but is excluded from crawling.
    if (url.pathname === "/robots.txt" && hostname !== MAIN_HOST) {
      return withIndexingPolicy(new Response("User-agent: *\nAllow: /\n", {
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" }
      }), hostname);
    }

    if ((hostname === MAIN_HOST || hostname === "www.targetbud.com") && url.pathname === "/sitemap.xml") {
      const entries = PUBLIC_SITEMAP_PATHS.map((path) =>
        `  <url><loc>https://targetbud.com${path}</loc></url>`
      ).join("\n");
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
      return new Response(request.method === "HEAD" ? null : xml, {
        headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" }
      });
    }
    const isSiteForgeHost = isSiteForgeHostname(hostname, env);

    if (url.pathname === "/health") {
      if (isSiteForgeHost) {
        return withIndexingPolicy(json({
          ok: true,
          service: "siteforge",
          runtime: "cloudflare-workers",
          assetsConfigured: Boolean(env.ASSETS),
          supabaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
          aiProviderConfigured: Boolean(env.OPENROUTER_API_KEY)
        }), hostname);
      }
      // Phase 1's public SEO crawler has no Supabase or AI-provider dependency.
      // Keep this health check scoped to the Worker runtime and static asset binding.
      return withIndexingPolicy(json({
        ok: true,
        ready: Boolean(env.ASSETS && typeof env.ASSETS.fetch === "function"),
        missingSecrets: [],
        service: "targetbud-edge",
        release: "cloudflare-seo-worker"
      }), hostname);
    }

    if (url.pathname === "/api/siteforge-ai") {
      if (!isSiteForgeHost) return json({ error: "Not found." }, 404);
      return withIndexingPolicy(await handleSiteForgeAi(request, env), hostname);
    }

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      if (isSiteForgeHost) return withIndexingPolicy(json({ error: "SiteForge API route not found." }, 404), hostname);
      return withIndexingPolicy(await handleSeoApi(request, env, ctx), hostname);
    }

    if (!env.ASSETS || typeof env.ASSETS.fetch !== "function") {
      return withIndexingPolicy(json({ error: "static_assets_binding_missing" }, 503), hostname);
    }

    // Cloudflare Static Assets applies clean-URL redirects for HTML files.
    // Never rewrite "/" to "/index.html" or "/seo-analyzer" to
    // "/seo-analyzer.html", or the redirect returns to the same path forever.
    const isSeoHost = hostname === "insights.targetbud.com";
    const isMainSiteHost = hostname === MAIN_HOST || hostname === "www.targetbud.com";
    const assetUrl = new URL(request.url);
    const isUnknownMainRoute = isDocumentNavigation(request) && isMainSiteHost &&
      assetUrl.pathname !== "/" &&
      !assetUrl.pathname.split("/").pop().includes(".") &&
      !isKnownMainPath(assetUrl.pathname);
    if (isDocumentNavigation(request) && isSeoHost && assetUrl.pathname === "/") {
      assetUrl.pathname = "/seo-analyzer";
    } else if (
      isDocumentNavigation(request) &&
      !isSeoHost &&
      assetUrl.pathname !== "/" &&
      !assetUrl.pathname.split("/").pop().includes(".")
    ) {
      // TargetBud and SiteForge are client-routed React apps. Serve the shared
      // entry HTML while the browser retains its original route and hostname.
      assetUrl.pathname = "/";
    }

    const assetRequest = new Request(assetUrl, request);
    const response = await env.ASSETS.fetch(assetRequest);
    const headers = new Headers(response.headers);
    headers.set("x-content-type-options", "nosniff");
    headers.set("referrer-policy", "strict-origin-when-cross-origin");
    headers.set("x-frame-options", "SAMEORIGIN");
    headers.set("strict-transport-security", "max-age=31536000; includeSubDomains");
    headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
    const normalizedPath = url.pathname !== "/" && url.pathname.endsWith("/") ? url.pathname.slice(0, -1) : url.pathname;
    if (isMainSiteHost && NOINDEX_PUBLIC_PATHS.has(normalizedPath)) {
      // Legal pages remain available to visitors but must never appear in search results.
      headers.set("x-robots-tag", "noindex, nofollow");
    }
    if (isMainSiteHost && normalizedPath === "/report") {
      // Reports contain user-submitted URLs and audit output; keep generated reports out of search indexes.
      headers.set("x-robots-tag", "noindex, nofollow");
    }
    if (isUnknownMainRoute) {
      headers.set("x-robots-tag", "noindex, nofollow");
    }
    if (isDocumentNavigation(request)) headers.set("cache-control", "no-cache");
    const finalStatus = isUnknownMainRoute && response.status === 200 ? 404 : response.status;
    const finalStatusText = isUnknownMainRoute && response.status === 200 ? "Not Found" : response.statusText;
    if (
      request.method === "GET" &&
      response.status === 200 &&
      isMainSiteHost &&
      (headers.get("content-type") || "").includes("text/html")
    ) {
      const html = await response.text();
      const transformedHeaders = new Headers(headers);
      // The transformed HTML has a different byte length and representation.
      transformedHeaders.delete("content-length");
      transformedHeaders.delete("content-encoding");
      transformedHeaders.delete("etag");
      return withIndexingPolicy(new Response(addPublicPageSeo(html, url.pathname), {
        status: finalStatus,
        statusText: finalStatusText,
        headers: transformedHeaders
      }), hostname);
    }
    if (
      request.method === "GET" &&
      response.status === 200 &&
      isSeoHost &&
      (headers.get("content-type") || "").includes("text/html")
    ) {
      const publicSupabaseUrl = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").trim();
      const publicSupabaseKey = String(
        env.SUPABASE_PUBLISHABLE_KEY ||
        env.SUPABASE_ANON_KEY ||
        env.VITE_SUPABASE_PUBLISHABLE_KEY ||
        env.VITE_SUPABASE_ANON_KEY ||
        ""
      ).trim();
      if (publicSupabaseUrl && publicSupabaseKey) {
        const html = await response.text();
        if (/<\/head>/i.test(html)) {
          const safeConfig = JSON.stringify({
            supabaseUrl: publicSupabaseUrl,
            supabaseAnonKey: publicSupabaseKey
          }).replace(/</g, "\\u003c");
          const injected = html.replace(
            /<\/head>/i,
            `<script>window.__TARGETBUD_AUTH_CONFIG__=${safeConfig};</script></head>`
          );
          const transformedHeaders = new Headers(headers);
          transformedHeaders.delete("content-length");
          transformedHeaders.delete("content-encoding");
          transformedHeaders.delete("etag");
          return withIndexingPolicy(new Response(injected, {
            status: finalStatus,
            statusText: finalStatusText,
            headers: transformedHeaders
          }), hostname);
        }
        const transformedHeaders = new Headers(headers);
        transformedHeaders.delete("content-length");
        transformedHeaders.delete("content-encoding");
        transformedHeaders.delete("etag");
        return withIndexingPolicy(new Response(html, {
          status: finalStatus,
          statusText: finalStatusText,
          headers: transformedHeaders
        }), hostname);
      }
    }
    return withIndexingPolicy(new Response(response.body, {
      status: finalStatus,
      statusText: finalStatusText,
      headers
    }), hostname);
  }
};
