const SEVERITY_WEIGHTS = Object.freeze({ error: 12, warning: 4 });
const SEVERITY_ORDER = Object.freeze({ notice: 0, unavailable: 0, warning: 1, error: 2 });

function severityFor(check) {
  if (check?.status === "good") return null;
  const value = String(check?.severity || "").toLowerCase();
  if (value in SEVERITY_ORDER) return value;
  if (check?.status === "bad") return "error";
  if (check?.status === "warn") return "warning";
  return "unavailable";
}
function affectedPageCount(check) {
  if (Array.isArray(check?.affectedUrls)) return Math.max(1, new Set(check.affectedUrls.map(String)).size);
  const value = Number(check?.affectedPageCount ?? check?.affectedCount ?? 1);
  return Number.isFinite(value) ? Math.max(1, value) : 1;
}
export function summarizeAudit(checks = [], totalPages = 1) {
  const rows = Array.isArray(checks) ? checks : [];
  const pageCount = Math.max(1, Number(totalPages) || 1);
  const groups = new Map();
  let passedChecks = 0;
  for (const check of rows) {
    if (check?.status === "good") { passedChecks += 1; continue; }
    const severity = severityFor(check);
    const key = String(check?.issueKey || check?.name || "unclassified_issue");
    if (!groups.has(key)) groups.set(key, { key, severity, affectedPageCount: affectedPageCount(check) });
    else {
      const group = groups.get(key);
      if ((SEVERITY_ORDER[severity] ?? -1) > (SEVERITY_ORDER[group.severity] ?? -1)) group.severity = severity;
      group.affectedPageCount = Math.max(group.affectedPageCount, affectedPageCount(check));
    }
  }
  const issues = [...groups.values()];
  const errors = issues.filter(x => x.severity === "error");
  const warnings = issues.filter(x => x.severity === "warning");
  const notices = issues.filter(x => x.severity === "notice");
  const notMeasured = issues.filter(x => x.severity === "unavailable");
  const penalty = [...errors, ...warnings].reduce((sum, issue) => {
    const prevalence = Math.min(1, issue.affectedPageCount / pageCount);
    return sum + SEVERITY_WEIGHTS[issue.severity] * (0.5 + 0.5 * prevalence);
  }, 0);
  return {
    score: Math.max(0, Math.min(100, Math.round(100 - penalty))),
    totalPages: pageCount, totalChecks: rows.length, passedChecks,
    errors: errors.length, warnings: warnings.length, notices: notices.length,
    notMeasured: notMeasured.length, scoredIssueTypes: errors.length + warnings.length,
    scoreMethod: "Unique issue types are weighted by severity and affected-page coverage. Notices and unavailable checks do not reduce the score."
  };
}
export function scoreAudit(audit) {
  const checks = Array.isArray(audit) ? audit : audit?.checks;
  const pages = Array.isArray(audit) ? 1 : audit?.crawl?.pageCount ?? audit?.deep?.crawl?.pageCount ?? 1;
  return summarizeAudit(checks, pages).score;
}
