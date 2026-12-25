import React, { useEffect, useState } from "react";

export const isDisplayAdsEnabled = () =>
  typeof import.meta !== "undefined" && import.meta.env?.VITE_ENABLE_DISPLAY_ADS === "true";

/**
 * Sandboxed advertisement frame that isolates third-party ad scripts from the
 * TargetBud origin (no allow-same-origin, no top-level navigation).
 */
export function AdFrame({ placement, width, height, adKey, className = "tb-ad-slot", labelClassName = "tb-ad-label" }) {
  if (!isDisplayAdsEnabled()) return null;
  const srcDoc = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;display:flex;justify-content:center;align-items:center;overflow:hidden"><script data-cfasync="false">atOptions={key:'${adKey}',format:'iframe',height:${height},width:${width},params:{}};<\/script><script data-cfasync="false" src="https://bauval.org/22/${adKey}"><\/script></body></html>`;
  return (
    <div className={className} data-ad-placement={placement} aria-label="Advertisement">
      <span className={labelClassName}>ADVERTISEMENT</span>
      <iframe
        title={`Advertisement ${width} by ${height}`}
        width={width}
        height={height}
        loading="lazy"
        sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="strict-origin-when-cross-origin"
        srcDoc={srcDoc}
      />
    </div>
  );
}

/**
 * Returns whether the current viewport matches a media query so off-screen
 * desktop/mobile ad slots are not mounted or fetched needlessly.
 */
export function useMediaMatches(query) {
  const [matches, setMatches] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(query).matches
      : false
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(query);
    setMatches(mq.matches);
    const listener = event => setMatches(event.matches);
    if (mq.addEventListener) mq.addEventListener("change", listener);
    else mq.addListener(listener);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", listener);
      else mq.removeListener(listener);
    };
  }, [query]);
  return matches;
}
