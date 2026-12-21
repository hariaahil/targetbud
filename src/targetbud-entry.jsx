import React from "react";
import "./src/style.css";
import "./targetbud-phase2-design.css";
import { createRoot } from "react-dom/client";
import TargetBudHome from "./TargetBudHome.jsx";
import { getAppForHost } from "./siteforge-host-routing.js";

const root = document.getElementById("root");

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

if (getAppForHost(window.location.hostname) === "siteforge") {
  document.documentElement.classList.add("siteforge-host");
  document.title = "SiteForge — AI Website Builder | TargetBud";
  const description = document.querySelector('meta[name="description"]');
  if (description) description.setAttribute("content", "Create and manage websites with SiteForge's AI-powered website builder.");
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.setAttribute("href", "https://site.targetbud.com/");
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute("content", "SiteForge — AI Website Builder");
  const ogDescription = document.querySelector('meta[property="og:description"]');
  if (ogDescription) ogDescription.setAttribute("content", "Create and manage websites with SiteForge's AI-powered website builder.");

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
