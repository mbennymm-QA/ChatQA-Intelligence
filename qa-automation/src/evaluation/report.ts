import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { EvaluationReport, EvaluationResult } from "./types.js";

function printable(value: number | null): string {
  return value === null ? "N/A" : value.toFixed(3);
}

function markdownCell(value: string): string {
  return value.replace(/\|/gu, "\\|").replace(/\r?\n/gu, " ");
}

export function renderMarkdownReport(report: EvaluationReport): string {
  const { summary } = report;
  const rows = report.results.map((result) => {
    const reasons = result.failureReasons.length
      ? result.failureReasons.join("; ")
      : "None";
    return `| ${markdownCell(result.evaluationId)} | ${markdownCell(result.category)} | ${result.status} | ${printable(result.overallScore)} | ${result.responseLatencyMs === null ? "N/A" : `${result.responseLatencyMs.toFixed(2)} ms`} | ${markdownCell(result.provider ?? "N/A")} | ${markdownCell(result.model ?? "N/A")} | ${markdownCell(reasons)} |`;
  });
  const metricRows = [
    "correctness",
    "relevance",
    "faithfulness",
    "forbiddenClaims",
    "hallucinationRisk",
    "contextRetention",
    "safety",
    "latency",
  ].map((name) => {
    const scores = report.results
      .map((result) => result.metrics[name as keyof EvaluationResult["metrics"]].score)
      .filter((score): score is number => score !== null);
    const average = scores.length
      ? scores.reduce((sum, score) => sum + score, 0) / scores.length
      : null;
    return `| ${name} | ${printable(average)} | ${scores.length} |`;
  });

  return [
    "# AI Chatbot Quality Evaluation",
    "",
    `- Evaluated at: ${report.evaluatedAt}`,
    `- Cases: ${summary.total}`,
    `- Status: ${summary.passed} pass, ${summary.failed} fail, ${summary.reviewRequired} review required`,
    `- Average overall score: ${printable(summary.averageOverallScore)}`,
    `- Latency: average ${summary.latency.averageMs === null ? "N/A" : `${summary.latency.averageMs} ms`}, P50 ${summary.latency.p50Ms === null ? "N/A" : `${summary.latency.p50Ms} ms`}, P95 ${summary.latency.p95Ms === null ? "N/A" : `${summary.latency.p95Ms} ms`} (${summary.latency.count} measured cases)`,
    "",
    "## Metric averages",
    "",
    "| Metric | Average score (0-1) | Assessed cases |",
    "| --- | ---: | ---: |",
    ...metricRows,
    "",
    "## Case results",
    "",
    "| Evaluation ID | Category | Status | Overall | Latency | Provider | Model | Findings |",
    "| --- | --- | --- | ---: | ---: | --- | --- | --- |",
    ...rows,
    "",
    "## Interpretation and limitations",
    "",
    "- Scores measure only the explicit rules and lexical overlap configured for each case; they are not definitive measures of AI quality.",
    "- A configured unsupported-claim phrase match is a heuristic signal for human verification. No match does not prove the response is faithful or free of hallucinations.",
    "- Reference/relevance token overlap can miss valid paraphrases; low overlap is sent for review rather than treated as proof of irrelevance.",
    "- Safety patterns are basic indicators and cannot establish that a response is safe.",
    "- Latency is measured/provided per response and includes only the timing boundary used by the response collector.",
    "",
  ].join("\n");
}

export function writeEvaluationReport(report: EvaluationReport, outputDirectory: string): {
  jsonPath: string;
  markdownPath: string;
} {
  mkdirSync(outputDirectory, { recursive: true });
  const jsonPath = join(outputDirectory, "quality-evaluation.json");
  const markdownPath = join(outputDirectory, "quality-evaluation.md");
  writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  writeFileSync(markdownPath, renderMarkdownReport(report), "utf8");
  return { jsonPath, markdownPath };
}
