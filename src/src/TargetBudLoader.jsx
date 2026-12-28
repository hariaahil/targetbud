import React from "react";

export default function TargetBudLoader({
  title = "Loading TargetBud Insights…",
  subtitle = "Preparing your SEO workspace",
  compact = false,
  onCancel = null
}) {
  return (
    <div className={"tb-svg-loader" + (compact ? " is-compact" : "")} role="status" aria-live="polite">
      <div className="tb-svg-loader-graphic" aria-hidden="true">
        <svg viewBox="0 0 140 140" width={compact ? 88 : 116} height={compact ? 88 : 116}>
          <defs>
            <linearGradient id="tbRadarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ff642d" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#6c5ce7" stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id="tbRingGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ff642d" />
              <stop offset="50%" stopColor="#6c5ce7" />
              <stop offset="100%" stopColor="#2bb673" />
            </linearGradient>
          </defs>

          {/* Pulsing signal ripples */}
          <circle className="tb-pulse-ring tb-pulse-1" cx="70" cy="70" r="24" />
          <circle className="tb-pulse-ring tb-pulse-2" cx="70" cy="70" r="24" />

          {/* Static subtle grid rings */}
          <circle cx="70" cy="70" r="58" fill="none" stroke="#e2e8f0" strokeWidth="1.2" />
          <circle cx="70" cy="70" r="40" fill="none" stroke="#e2e8f0" strokeWidth="1.2" strokeDasharray="3 4" />

          {/* Outer rotating dashed orbit */}
          <g className="tb-orbit-cw">
            <circle
              cx="70"
              cy="70"
              r="58"
              fill="none"
              stroke="url(#tbRingGrad)"
              strokeWidth="2.5"
              strokeDasharray="42 26 14 26"
              strokeLinecap="round"
            />
            <circle cx="70" cy="12" r="4" fill="#ff642d" />
            <circle cx="128" cy="70" r="3.5" fill="#6c5ce7" />
          </g>

          {/* Inner counter-rotating orbit */}
          <g className="tb-orbit-ccw">
            <circle
              cx="70"
              cy="70"
              r="40"
              fill="none"
              stroke="#6c5ce7"
              strokeWidth="2"
              strokeDasharray="24 18"
              strokeLinecap="round"
              opacity="0.7"
            />
            <circle cx="70" cy="30" r="3" fill="#2bb673" />
          </g>

          {/* Radar sweep beam */}
          <g className="tb-radar-sweep">
            <path d="M 70 70 L 70 14 A 56 56 0 0 1 118 42 Z" fill="url(#tbRadarGrad)" />
            <line x1="70" y1="70" x2="70" y2="14" stroke="#ff642d" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
          </g>

          {/* Center core */}
          <circle cx="70" cy="70" r="14" fill="#1b1f29" />
          <circle className="tb-core-dot" cx="70" cy="70" r="5" fill="#ff642d" />
        </svg>
      </div>
      <div className="tb-svg-loader-copy">
        <strong>{title}</strong>
        {subtitle && <p>{subtitle}</p>}
        {onCancel && (
          <button type="button" className="sa-btn-outline tb-svg-cancel" onClick={onCancel}>
            Cancel crawl
          </button>
        )}
      </div>
    </div>
  );
}
