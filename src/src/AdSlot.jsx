import React, { useEffect, useRef } from "react";
import "./targetbud-ads.css";

const enabled = import.meta.env.VITE_ADSENSE_ENABLED === "true";
const client = import.meta.env.VITE_ADSENSE_CLIENT || "";
const slots = {
  tools: import.meta.env.VITE_ADSENSE_TOOLS_SLOT || "",
};

function loadAdSense() {
  if (document.querySelector("script[data-targetbud-adsense]")) return;
  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.dataset.targetbudAdsense = "true";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  document.head.appendChild(script);
}

export default function AdSlot({ placement = "tools" }) {
  const pushed = useRef(false);
  const slot = slots[placement];

  useEffect(() => {
    if (!enabled || !client || !slot || pushed.current) return;
    loadAdSense();
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushed.current = true;
    } catch (error) {
      console.warn("TargetBud AdSense slot could not be initialized.", error);
    }
  }, [slot]);

  if (!enabled || !client || !slot) return null;

  return (
    <aside className="targetbud-ad-slot" aria-label="Advertisement">
      <span className="targetbud-ad-label">Advertisement</span>
      <ins
        className="adsbygoogle"
        style={{ display: "block", minHeight: 90 }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
