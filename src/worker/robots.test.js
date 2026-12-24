import test from "node:test";
import assert from "node:assert/strict";
import { parseRobotsRules, isRobotsAllowed, evaluateAiBotsMatrix, AI_CRAWLERS } from "./robots.js";

test("empty Disallow in exact User-agent group does not merge with following User-agent", () => {
  const robots = [
    "User-agent: Googlebot",
    "Disallow:",
    "",
    "User-agent: Bingbot",
    "Disallow: /"
  ].join("\n");
  const googleRules = parseRobotsRules(robots, "Googlebot");
  const bingRules = parseRobotsRules(robots, "Bingbot");
  assert.equal(isRobotsAllowed("/page", googleRules), true);
  assert.equal(isRobotsAllowed("/page", bingRules), false);
});

test("evaluateAiBotsMatrix scores all 13 AI and search bots accurately", () => {
  const robots = [
    "User-agent: GPTBot",
    "Disallow: /",
    "",
    "User-agent: OAI-SearchBot",
    "Allow: /",
    "",
    "User-agent: *",
    "Allow: /"
  ].join("\n");
  const matrix = evaluateAiBotsMatrix(robots, "/");
  assert.equal(matrix.length, AI_CRAWLERS.length);
  assert.equal(matrix.length, 13);
  const byAgent = Object.fromEntries(matrix.map(b => [b.agent, b]));
  assert.equal(byAgent.GPTBot.allowed, false);
  assert.equal(byAgent.GPTBot.ruleSource, "explicit");
  assert.equal(byAgent["OAI-SearchBot"].allowed, true);
  assert.equal(byAgent.ClaudeBot.allowed, true);
  assert.equal(byAgent.ClaudeBot.ruleSource, "wildcard");
});
