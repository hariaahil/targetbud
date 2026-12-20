export function csvCell(value) {
  const text = String(value ?? "");
  const safe = /^[\\s]*[=+\\-@]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function buildCsv(rows) {
  return rows.map(row => row.map(csvCell).join(",")).join("\\r\\n");
}
