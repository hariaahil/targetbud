import React, { useEffect, useState } from "react";

export const ADSTERRA_KEYS = {
  leaderboard: "45e8d70ff721166ab007a0579d5ffe70",
  mobile: "6654b798bd3f492d6eb36790e0bed79a",
  rectangle: "7436fc51ca0c19f58b0046ad8c45a2be",
  skyscraper: "394f1079540496856af96ae41087924d"
};

export const isDisplayAdsEnabled = () =>
  typeof import.meta === "undefined" || import.meta.env?.VITE_ENABLE_DISPLAY_ADS !== "false";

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
 * Renders a 728x90 horizontal leaderboard on desktop (>760px) or a 320x50
 * mobile banner on narrow viewports (<=760px).
 */
export function ResponsiveAdBand({ placement, className = "tb-tools-ad-band", slotClassName = "tb-ad-slot", labelClassName = "tb-ad-label" }) {
  const isMobile = useMediaMatches("(max-width: 760px)");
  if (!isDisplayAdsEnabled()) return null;
  return (
    <div className={className} aria-label="Advertisement">
      {isMobile ? (
        <AdFrame
          placement={`${placement}-mobile`}
          width={320}
          height={50}
          adKey={ADSTERRA_KEYS.mobile}
          className={slotClassName}
          labelClassName={labelClassName}
        />
      ) : (
        <AdFrame
          placement={`${placement}-leaderboard`}
          width={728}
          height={90}
          adKey={ADSTERRA_KEYS.leaderboard}
          className={slotClassName}
          labelClassName={labelClassName}
        />
      )}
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
