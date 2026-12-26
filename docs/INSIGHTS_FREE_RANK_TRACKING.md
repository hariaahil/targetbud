# TargetBud Insights — Free Position Tracking

## Data source

Use the authenticated Google Search Console property already mapped to the selected Insights project. The Search Analytics API supplies real query-level clicks, impressions, CTR and average position, plus daily performance rows. The workspace compares the selected period with the preceding period of equal length.

## Reporting behavior

- Supported periods: 7, 28 and 90 days.
- Exclude the latest three days because Search Console's finalized reporting data is delayed.
- Show query, average position, position change, clicks, impressions and CTR.
- Show the latest 14 daily rows from the selected period.
- Export the filtered query table to CSV.
- If the user has no connected Search Console account or no property mapped to the active project, show a connect/configure state.
- All requests are authenticated with the user's TargetBud session and use the existing server-side encrypted Google OAuth grant. Refresh tokens are never sent to the browser.

## Data integrity

Search Console average position is an aggregate metric, not an exact live Google result position. Position change is calculated as previous-period average position minus current-period average position; positive values indicate improvement. Do not fill missing query/position values with estimates.

Google Search Console already retains the daily history and updates it automatically. The workspace fetches that history on demand, so it does not need a paid SERP API, a custom daily cron, or a duplicate rank-history table.

## Production boundary

Deploy this feature only to a dedicated Worker verified to serve `insights.targetbud.com`. Do not deploy to `targetbud1`, which also serves `targetbud.com` and `www.targetbud.com`.
