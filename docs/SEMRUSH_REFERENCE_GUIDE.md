# Semrush Reference Screenshots — TargetBud Insights

These references were supplied by the product owner on 16 December 2026. They are the visual and workflow baseline for TargetBud Insights. The original screenshot files are retained in the ChatGPT project file library; this guide records their meaning so future implementation sessions preserve the intent.

## Reference A — Projects dashboard (full workspace)
Source image: `image(20261216-105324).webp`

Observed structure:
- Full Semrush-style workspace with a persistent left navigation rail and tool navigation.
- Top-level website/keyword search with an Analyze action.
- Project context header showing the selected domain and project controls.
- A compact project setup/checklist area near the top.
- Summary metric cards for Organic Traffic, Authority Score, AI Visibility, Mentions, and Site Health.
- Trend/chart area below the summary cards.
- A lower site-performance area with Position Tracking and Site Audit modules.
- The screen is dense but organized into clear modules; avoid adding unrelated marketing content around it.

## Reference B — Projects dashboard, lower/expanded overview
Source image: `image(20261216-100119).webp`

Observed structure:
- Same left navigation, domain search, project identity and summary cards.
- Main chart is prominent and spans the content width.
- Site Performance section appears beneath the chart, including Position Tracking and Site Audit summaries.
- Project dashboard should prioritize actionable project data and audit status, not generic promotional copy.
- Only display metrics that have a real data source. If a metric is unavailable in the free product, show a clearly labelled unavailable/connection state; never invent values.

## Reference C — Start optimizing / add project
Source images: `image(20261216-105320).webp` and `image(20261216-105315).webp`

Observed structure:
- Persistent Semrush left navigation remains visible.
- Minimal central empty-state screen with heading: “Start optimizing your online presence”.
- One domain/website input and one primary “Start now” action.
- Soft, subtle abstract wave background behind the central content.
- Very little extra text or clutter.
- After domain entry, continue into a real project setup/dashboard flow; do not leave the user on a decorative input-only page.

## Product journey to implement

1. Empty Projects state: match Reference C.
2. Add/select domain: validate and create or select a persistent project.
3. Project dashboard: match the information hierarchy in References A and B.
4. Site Audit and Position Tracking modules: show actual free data and useful empty/connection states.
5. Project navigation and history: preserve the selected domain and let users return to the project dashboard.
6. Every visible control must navigate or perform its stated action. Do not render placeholder links as completed tools.

## Fidelity and data rules

- Keep the compact left navigation and clear workspace hierarchy.
- Use one primary domain search/action per screen; avoid duplicate search bars.
- Prefer compact metric cards, meaningful charts and action-focused site-performance modules.
- Do not copy Semrush branding, logos, proprietary text, or imply affiliation. Use TargetBud branding and original UI implementation.
- Do not fabricate Organic Traffic, Authority Score, AI Visibility, Mentions, Site Health, keyword, backlink, or ranking metrics. Clearly identify connected sources, sample sizes, and unavailable metrics.
- Reference screenshots are design guidance, not permission to copy proprietary assets.
