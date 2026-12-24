export const AI_CRAWLERS = [
  { agent: "OAI-SearchBot", label: "OAI-SearchBot", engine: "ChatGPT", purpose: "Search indexing" },
  { agent: "ChatGPT-User", label: "ChatGPT-User", engine: "ChatGPT", purpose: "Live browsing" },
  { agent: "GPTBot", label: "GPTBot", engine: "ChatGPT", purpose: "Model training" },
  { agent: "Claude-SearchBot", label: "Claude-SearchBot", engine: "Claude", purpose: "Search indexing" },
  { agent: "Claude-User", label: "Claude-User", engine: "Claude", purpose: "Live browsing" },
  { agent: "ClaudeBot", label: "ClaudeBot", engine: "Claude", purpose: "Model training" },
  { agent: "PerplexityBot", label: "PerplexityBot", engine: "Perplexity", purpose: "Search indexing" },
  { agent: "Googlebot", label: "Googlebot", engine: "Google AI / Gemini", purpose: "Search indexing" },
  { agent: "Google-Extended", label: "Google-Extended", engine: "Google AI / Gemini", purpose: "AI training/grounding" },
  { agent: "Bingbot", label: "Bingbot", engine: "Copilot", purpose: "Search indexing" },
  { agent: "Applebot-Extended", label: "Applebot-Extended", engine: "Apple Intelligence", purpose: "AI training/grounding" },
  { agent: "meta-externalagent", label: "meta-externalagent", engine: "Meta AI", purpose: "AI crawling" },
  { agent: "CCBot", label: "CCBot", engine: "Common Crawl", purpose: "Open dataset" }
];

export function parseRobotsRules(text, agent = "Googlebot") {
  const groups = [];
  let current = null;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.split("#", 1)[0].trim();
    const separator = line.indexOf(":");
    if (!line || separator < 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (key === "user-agent" && value) {
      if (!current || current.sawDirective) {
        current = { agents: [], rules: [], sawDirective: false };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && current) {
      current.sawDirective = true;
      current.rules.push({ allow: key === "allow", path: value });
    }
  }
  const target = String(agent || "Googlebot").toLowerCase();
  const exact = groups.filter(group => group.agents.includes(target));
  const selected = exact.length ? exact : groups.filter(group => group.agents.includes("*"));
  return selected.flatMap(group => group.rules);
}

export function robotsRuleMatches(pattern, path) {
  if (!pattern) return false;
  const terminal = pattern.endsWith("$");
  const value = terminal ? pattern.slice(0, -1) : pattern;
  const special = "\\.+?^${}()|[]";
  let expression = "^";
  for (const character of value) {
    if (character === "*") expression += ".*";
    else if (special.includes(character)) expression += "\\" + character;
    else expression += character;
  }
  if (terminal) expression += "$";
  try {
    return new RegExp(expression).test(path);
  } catch {
    return false;
  }
}

export function isRobotsAllowed(pathOrUrl, rules = []) {
  let path = "/";
  if (pathOrUrl && typeof pathOrUrl === "object" && "pathname" in pathOrUrl) {
    path = (pathOrUrl.pathname || "/") + (pathOrUrl.search || "");
  } else {
    const raw = String(pathOrUrl || "/");
    if (/^https?:\/\//i.test(raw)) {
      try {
        const parsed = new URL(raw);
        path = (parsed.pathname || "/") + (parsed.search || "");
      } catch {
        path = raw;
      }
    } else {
      path = raw.startsWith("/") ? raw : "/" + raw;
    }
  }
  let winner = null;
  for (const rule of rules) {
    if (!rule?.path) continue;
    if (!robotsRuleMatches(rule.path, path)) continue;
    const pattern = rule.path.endsWith("$") ? rule.path.slice(0, -1) : rule.path;
    const specificity = pattern.replace(/\*/g, "").length;
    if (!winner || specificity > winner.specificity || (specificity === winner.specificity && rule.allow && !winner.allow)) {
      winner = { ...rule, specificity };
    }
  }
  return !winner || winner.allow;
}

export function evaluateAiBotsMatrix(robotsText, targetPath = "/") {
  const text = String(robotsText || "");
  return AI_CRAWLERS.map(bot => {
    const rules = parseRobotsRules(text, bot.agent);
    const allowed = isRobotsAllowed(targetPath, rules);
    const hasSpecificGroup = new RegExp(`^\\s*user-agent\\s*:\\s*${bot.agent.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "im").test(text);
    return {
      ...bot,
      allowed,
      ruleSource: hasSpecificGroup ? "explicit" : rules.length ? "wildcard" : "default-allow",
      rulesCount: rules.length
    };
  });
}
