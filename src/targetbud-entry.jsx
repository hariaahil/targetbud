import React from "react";
import "./src/style.css";
import "./targetbud-phase2-design.css";
import "./siteforge-brand.css";
import { createRoot } from "react-dom/client";
import TargetBudHome from "./TargetBudHome.jsx";
import { getAppForHost, isSiteForgeComingSoonHost, isSeoComingSoonHost } from "./siteforge-host-routing.js";

const root = document.getElementById("root");
const hostname = window.location.hostname;
const isSiteForgeHost = getAppForHost(hostname) === "siteforge";
const isComingSoonOnlyHost = isSiteForgeComingSoonHost(hostname);
const isSeoComingSoonOnlyHost = isSeoComingSoonHost(hostname);

function siteForgeFailure(error) {
  const debug = new URLSearchParams(window.location.search).get("debug") === "1";
  const detail = error instanceof Error
    ? `${error.name}: ${error.message}`
    : String(error || "Unknown error");
  return (
    <main role="alert" data-siteforge-error={error?.name || "Error"} style={{ padding: 32, fontFamily: "sans-serif" }}>
      <h1>SiteForge is temporarily unavailable</h1>
      <p>{debug ? detail : "Please refresh the page. If the problem continues, try again later."}</p>
    </main>
  );
}

class SiteForgeErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("SiteForge render failed", error, info);
  }

  render() {
    return this.state.error ? siteForgeFailure(this.state.error) : this.props.children;
  }
}

if (isSeoComingSoonOnlyHost) {
  document.documentElement.classList.add("siteforge-host");
  document.title = "SEO Tools Coming Soon | TargetBud";
  const description = document.querySelector('meta[name="description"]');
  if (description) description.setAttribute("content", "TargetBud SEO tools are coming soon. Practical website audits and SEO insights, all in one place.");
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.setAttribute("href", "https://seo.targetbud.com/");
  const favicon = document.querySelector('link[rel="icon"]');
  if (favicon) {
    favicon.setAttribute("href", "https://targetbud.com/favicon.svg");
    favicon.setAttribute("type", "image/svg+xml");
  }
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute("content", "#10294B");
  let robots = document.querySelector('meta[name="robots"]');
  if (!robots) {
    robots = document.createElement("meta");
    robots.setAttribute("name", "robots");
    document.head.appendChild(robots);
  }
  robots.setAttribute("content", "noindex, nofollow");
}

if (isSeoComingSoonOnlyHost) {
  import("./src/SeoComingSoon.jsx")
    .then(({ default: ComingSoonPage }) => {
      createRoot(root).render(<ComingSoonPage />);
    })
    .catch((error) => {
      console.error("SEO coming-soon page failed to load", error);
      createRoot(root).render(siteForgeFailure(error));
    });
} else if (isComingSoonOnlyHost) {
  import("./src/SiteForgeComingSoon.jsx")
    .then(({ default: ComingSoonPage }) => {
      createRoot(root).render(<ComingSoonPage />);
    })
    .catch((error) => {
      console.error("SiteForge coming-soon page failed to load", error);
      createRoot(root).render(siteForgeFailure(error));
    });
} else if (isSiteForgeHost) {
  document.documentElement.classList.add("siteforge-host");
  document.title = "SiteForge Coming Soon | TargetBud";
  const description = document.querySelector('meta[name="description"]');
  if (description) description.setAttribute("content", "SiteForge is TargetBud's upcoming AI website builder. Create and manage beautiful websites with a simpler, smarter workflow.");
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.setAttribute("href", "https://site.targetbud.com/");
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute("content", "SiteForge Coming Soon | TargetBud");
  const ogDescription = document.querySelector('meta[property="og:description"]');
  if (ogDescription) ogDescription.setAttribute("content", "SiteForge is TargetBud's upcoming AI website builder. A simpler way to create and manage beautiful websites is coming soon.");
  const twitterTitle = document.querySelector('meta[name="twitter:title"]');
  if (twitterTitle) twitterTitle.setAttribute("content", "SiteForge Coming Soon | TargetBud");
  const twitterDescription = document.querySelector('meta[name="twitter:description"]');
  if (twitterDescription) twitterDescription.setAttribute("content", "SiteForge is TargetBud's upcoming AI website builder. A simpler way to create and manage beautiful websites is coming soon.");
  const favicon = document.querySelector('link[rel="icon"]');
  if (favicon) {
    favicon.setAttribute("href", "https://targetbud.com/favicon.svg");
    favicon.setAttribute("type", "image/svg+xml");
  }
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute("content", "#10294B");
  let robots = document.querySelector('meta[name="robots"]');
  if (!robots) {
    robots = document.createElement("meta");
    robots.setAttribute("name", "robots");
    document.head.appendChild(robots);
  }
  robots.setAttribute("content", "noindex, nofollow");
}

if (isSeoComingSoonOnlyHost) {
  // SEO host has its own minimal coming-soon page; no other host is affected.
} else if (isComingSoonOnlyHost) {
  // SiteForge host has its own minimal coming-soon page.
} else if (isSiteForgeHost) {
  import("./src/main.jsx")
    .then(({ default: SiteForgeApp }) => {
      if (typeof SiteForgeApp !== "function") {
        throw new Error("SiteForge entry did not export a React component.");
      }
      createRoot(root).render(
        <React.StrictMode>
          <SiteForgeErrorBoundary>
            <SiteForgeApp />
          </SiteForgeErrorBoundary>
        </React.StrictMode>
      );
    })
    .catch((error) => {
      console.error("SiteForge failed to load", error);
      createRoot(root).render(siteForgeFailure(error));
    });
} else {
  createRoot(root).render(
    <React.StrictMode>
      <TargetBudHome />
    </React.StrictMode>
  );
}
