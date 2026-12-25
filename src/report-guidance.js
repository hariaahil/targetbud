export const ISSUE_GUIDANCE = {
  http_status: {
    why: "If a page returns an error (like 404 or 500), Google drops it from search results and visitors hit a dead end.",
    devFix: "Check server routing and fix the broken URL or set up a permanent 301 redirect to the right live page."
  },
  page_title: {
    why: "The page title is the clickable blue headline shown in Google Search. Missing, duplicate, or cut-off titles reduce clicks.",
    devFix: "Set a unique <title> tag (roughly 30–60 characters) that clearly states what this specific page offers."
  },
  meta_description: {
    why: "This is the short summary under your link in Google Search. Without one, Google guesses random text from the page.",
    devFix: "Add a unique <meta name=\"description\" content=\"...\"> tag (70–160 characters) summarizing the page for searchers."
  },
  h1_heading: {
    why: "The H1 is the main on-page headline that tells visitors and Google what the page is primarily about.",
    devFix: "Use one clear <h1> heading near the top of the page matching the main topic; use <h2>/<h3> for sub-sections."
  },
  canonical_url: {
    why: "A canonical tag tells Google which URL is the official version so duplicate URLs (like ?utm= or trailing slashes) don't compete.",
    devFix: "Add <link rel=\"canonical\" href=\"https://...\"> pointing to the preferred clean URL."
  },
  robots_noindex: {
    why: "A noindex rule instructs Google to hide this page from search results completely.",
    devFix: "Remove noindex from <meta name=\"robots\"> or X-Robots-Tag headers if this page should appear in Google Search."
  },
  open_graph_title: {
    why: "Controls the headline shown when someone shares your link on LinkedIn, WhatsApp, Facebook, or Slack.",
    devFix: "Add <meta property=\"og:title\" content=\"...\"> in the page <head>."
  },
  open_graph_description: {
    why: "Controls the preview description when your link is shared on social media or messaging apps.",
    devFix: "Add <meta property=\"og:description\" content=\"...\"> in the page <head>."
  },
  mobile_viewport: {
    why: "Google primarily evaluates the mobile version of your site. Without a viewport tag, pages look zoomed-out on phones.",
    devFix: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> in the <head>."
  },
  image_alt: {
    why: "Alt text helps Google understand what images show (for Image Search) and makes your site usable for screen readers.",
    devFix: "Add descriptive alt=\"...\" attributes to meaningful images; use alt=\"\" for purely decorative icons."
  },
  structured_data: {
    why: "Structured data (Schema/JSON-LD) helps Google and AI search tools understand your business, products, FAQs, and reviews.",
    devFix: "Add valid <script type=\"application/ld+json\"> markup (e.g., Organization, LocalBusiness, Product, or Article)."
  },
  html_language: {
    why: "Declaring the language helps search engines and browsers serve the page to the right audience.",
    devFix: "Set the lang attribute on the root tag, e.g., <html lang=\"en\">."
  },
  duplicate_title_tags: {
    why: "Having more than one <title> tag in the HTML can confuse browsers and search engines.",
    devFix: "Remove duplicate <title> elements in your layout/template so only one <title> exists per page."
  },
  duplicate_meta_descriptions: {
    why: "Multiple meta description tags can cause search engines to pick the wrong summary.",
    devFix: "Ensure your template outputs only one <meta name=\"description\"> tag per page."
  },
  heading_hierarchy: {
    why: "Jumping from H1 straight to H4 makes page structure harder for screen readers and search engines to follow.",
    devFix: "Order headings sequentially (H1 -> H2 -> H3) without skipping levels."
  },
  canonical_validation: {
    why: "Invalid or conflicting canonical tags can cause Google to ignore your preferred URL signal.",
    devFix: "Keep exactly one valid, absolute HTTP(S) canonical link per page without URL #fragments."
  },
  structured_data_json: {
    why: "Broken JSON-LD syntax prevents Google from reading your structured data.",
    devFix: "Validate all <script type=\"application/ld+json\"> blocks for JSON syntax errors and missing required fields."
  },
  hreflang_validation: {
    why: "Invalid hreflang tags can send international visitors to the wrong language or country page.",
    devFix: "Use valid ISO language/region codes (e.g., en-US, en-GB) and full HTTPS URLs in rel=\"alternate\" hreflang links."
  },
  meta_refresh: {
    why: "HTML meta-refresh redirects are slower and less reliable for SEO than proper server-side redirects.",
    devFix: "Replace <meta http-equiv=\"refresh\"> with a server-side 301 or 302 HTTP redirect."
  },
  https: {
    why: "HTTPS protects visitor data and is a confirmed trust and ranking signal for Google.",
    devFix: "Serve all pages over HTTPS with a valid SSL/TLS certificate and redirect HTTP traffic to HTTPS."
  },
  cache_control: {
    why: "Caching headers help repeat visitors load pages faster and reduce server load.",
    devFix: "Configure appropriate Cache-Control response headers on your server or CDN."
  },
  compression: {
    why: "GZIP or Brotli compression shrinks page size so pages load noticeably faster on mobile connections.",
    devFix: "Enable Brotli or GZIP compression at your web server, host, or CDN (e.g., Cloudflare)."
  },
  x_robots_tag: {
    why: "Server-level X-Robots-Tag headers can block indexing even when HTML tags look fine.",
    devFix: "Verify X-Robots-Tag response headers match your intended indexing rules."
  },
  url_structure: {
    why: "Clean, lowercase URLs without spaces are easier for users to read and less likely to create duplicate URLs.",
    devFix: "Use lowercase, hyphen-separated URLs and avoid spaces or mixed-case paths."
  }
};

export function getIssueGuidance(issueKey) {
  return ISSUE_GUIDANCE[issueKey] || {
    why: "This check highlights a technical or on-page signal that helps search engines understand and crawl your page.",
    devFix: "Review the affected URLs and update the relevant HTML tag, link, or server setting."
  };
}

export function buildBusinessSummary({ mode, summary, extended }) {
  if (mode === "sitemap") {
    const analyzed = Number(summary?.analyzed ?? summary?.crawled ?? 0);
    const failed = Number(summary?.failedChecks || 0);
    const warnings = Number(summary?.warningChecks || 0);
    const brokenLinks = Number(summary?.brokenLinks || 0);
    const orphans = Number(summary?.orphanPages || 0);
    const spaShell = Boolean(extended?.aiReadiness?.spaShell);

    if (analyzed === 0) {
      return {
        tone: "is-err",
        badge: "Action needed",
        headline: "TargetBud could not analyze any HTML pages on this site.",
        text: "If Google or our crawler cannot fetch your pages, customers won't find them in search. Check whether your site blocks bots, has server errors, or redirects off-site, and share the Discovery tab with your developer."
      };
    }

    if (failed > 0 || brokenLinks > 0) {
      return {
        tone: "is-err",
        badge: "Fix these first",
        headline: `Your site has ${failed} failed check${failed === 1 ? "" : "s"}${brokenLinks ? ` and ${brokenLinks} broken internal link${brokenLinks === 1 ? "" : "s"}` : ""} that can hold back Google visibility.`,
        text: `Start with the Issues tab to see what's broken, then send the Action Plan or CSV export to your developer team.${spaShell ? " Note: Your homepage relies heavily on JavaScript to render text, which can also limit AI search tools." : ""}`
      };
    }

    if (warnings > 0 || orphans > 0 || spaShell) {
      return {
        tone: "is-warn",
        badge: "Good foundation · Room to grow",
        headline: `No critical crawl errors across ${analyzed} analyzed page${analyzed === 1 ? "" : "s"}, with ${warnings} improvement${warnings === 1 ? "" : "s"} to review.`,
        text: `${spaShell ? "Your homepage appears to load content via JavaScript (0 words in initial HTML), which can make it harder for Google and AI tools to read. " : ""}Review the Issues tab and Homepage Action Plan, then copy the developer summary for your team.`
      };
    }

    return {
      tone: "is-ok",
      badge: "Strong technical foundation",
      headline: `All ${analyzed} analyzed page${analyzed === 1 ? "" : "s"} passed our core technical & on-page SEO checks.`,
      text: "Your technical basics look clean. Keep publishing helpful content and monitor your search performance in Google Search Console."
    };
  }

  // Single-page mode
  const errors = Number(extended?.summary?.errors ?? 0);
  const warnings = Number(extended?.summary?.warnings ?? 0);
  const quickWins = Number(extended?.summary?.quickWins ?? 0);
  const spaShell = Boolean(extended?.aiReadiness?.spaShell);

  if (errors > 0) {
    return {
      tone: "is-err",
      badge: "Fix these first",
      headline: `This page has ${errors} critical issue${errors === 1 ? "" : "s"} and ${warnings} warning${warnings === 1 ? "" : "s"} to review.`,
      text: `${spaShell ? "Important: Your page text is loaded by JavaScript rather than initial HTML, so search and AI crawlers may see an empty page. " : ""}Open the Action Plan tab to see plain-English explanations and copy-paste fixes for your developer${quickWins ? ` (${quickWins} quick win${quickWins === 1 ? "" : "s"})` : ""}.`
    };
  }

  if (warnings > 0) {
    return {
      tone: "is-warn",
      badge: "Room to improve",
      headline: `No critical errors, with ${warnings} recommended improvement${warnings === 1 ? "" : "s"} found.`,
      text: `Fixing these warnings helps your page stand out in Google Search and AI answers. Open Action Plan to copy the checklist for your developer.`
    };
  }

  return {
    tone: "is-ok",
    badge: "Looking good",
    headline: "This page passed all measured technical and on-page SEO checks.",
    text: "Your technical setup is solid. Focus on clear, helpful content for your customers."
  };
}

export function buildDeveloperBrief({ mode, url, result, extended }) {
  const lines = [
    `# TargetBud SEO Summary for Developer Team`,
    `Website: ${result?.domain || result?.url || url}`,
    `Mode: ${mode === "sitemap" ? "Website Crawl (up to 100 pages)" : "Single-Page Audit"}`,
    `Generated: ${new Date().toISOString().slice(0, 10)}`,
    ""
  ];

  if (mode === "sitemap") {
    const s = result?.summary || {};
    lines.push(`## Crawl Overview`);
    lines.push(`- Pages analyzed: ${s.analyzed ?? s.crawled ?? 0}`);
    lines.push(`- Passed checks: ${s.passedChecks ?? 0} | Warnings: ${s.warningChecks ?? 0} | Failed: ${s.failedChecks ?? 0}`);
    lines.push(`- Broken internal links: ${s.brokenLinks ?? 0} | Orphan candidates: ${s.orphanPages ?? 0}`);
    lines.push("");

    const issues = (result?.siteAudit?.issues || [])
      .filter(i => (i.bad || 0) > 0 || (i.warn || 0) > 0)
      .sort((a, b) => (b.bad || 0) - (a.bad || 0) || (b.warn || 0) - (a.warn || 0));

    if (issues.length) {
      lines.push(`## Site-Wide Issues to Fix`);
      for (const issue of issues.slice(0, 12)) {
        const g = getIssueGuidance(issue.issueKey);
        lines.push(`- **${issue.name}** (${issue.bad} failed, ${issue.warn} warnings across ${issue.checked} pages)`);
        lines.push(`  - Why: ${g.why}`);
        lines.push(`  - Fix: ${g.devFix}`);
        if (issue.examples?.length) {
          lines.push(`  - Example URLs: ${issue.examples.slice(0, 3).map(e => e.url).join(", ")}`);
        }
      }
      lines.push("");
    }

    if (result?.discovery?.brokenLinks?.length) {
      lines.push(`## Broken Internal Links (Sample)`);
      for (const link of result.discovery.brokenLinks.slice(0, 10)) {
        lines.push(`- ${link.target} (HTTP ${link.httpStatus || "unavailable"}) — linked from ${link.source}`);
      }
      lines.push("");
    }
  }

  const plan = extended?.actionPlan || [];
  if (plan.length) {
    lines.push(`## ${mode === "sitemap" ? "Homepage " : ""}Prioritized Action Plan`);
    plan.slice(0, 15).forEach((item, idx) => {
      lines.push(`${idx + 1}. **${item.title}** [${item.impact} impact, ${item.effort} effort]`);
      lines.push(`   - Finding: ${item.summary}`);
      if (item.howToFix) lines.push(`   - Fix: ${item.howToFix}`);
    });
  }

  return lines.join("\n");
}
