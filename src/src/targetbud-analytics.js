let initialized = false;
let lastPageLocation = "";

export function initializeAnalytics() {
  const measurementId = import.meta.env.VITE_GA4_MEASUREMENT_ID;
  if (!measurementId || initialized || typeof window === "undefined") return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", measurementId, { send_page_view: false });

  if (!document.querySelector("script[data-targetbud-ga4]")) {
    const script = document.createElement("script");
    script.async = true;
    script.dataset.targetbudGa4 = "true";
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.appendChild(script);
  }
  initialized = true;
}

export function trackPageView() {
  const measurementId = import.meta.env.VITE_GA4_MEASUREMENT_ID;
  if (!measurementId || typeof window === "undefined") return;
  initializeAnalytics();

  const pageLocation = window.location.href;
  if (pageLocation === lastPageLocation) return;
  lastPageLocation = pageLocation;
  window.gtag("event", "page_view", {
    page_title: document.title,
    page_location: pageLocation,
    page_path: window.location.pathname,
  });
}

export function trackEvent(eventName, parameters = {}) {
  if (!import.meta.env.VITE_GA4_MEASUREMENT_ID || typeof window === "undefined") return;
  initializeAnalytics();
  window.gtag("event", eventName, parameters);
}
