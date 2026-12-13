import { readFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createEvaluationReport,
  evaluateDataset,
} from "../src/evaluation/evaluator.js";
import { writeEvaluationReport } from "../src/evaluation/report.js";
import type { EvaluationDataset, EvaluationResponse } from "../src/evaluation/types.js";

const automationRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

function parseArguments(args: string[]): {
  datasetPath: string;
  responsesPath: string;
  outputDirectory: string;
} {
  const options = new Map<string, string>();
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--help") {
      console.log("Usage: node run-quality-evaluation.js [--dataset path] [--responses path] [--output-dir path]");
      process.exit(0);
    }
    if (!argument?.startsWith("--")) throw new Error(`Unexpected argument: ${argument}`);
    if (!["--dataset", "--responses", "--output-dir"].includes(argument)) {
      throw new Error(`Unknown option: ${argument}`);
    }
    const value = args[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for ${argument}`);
    if (options.has(argument)) throw new Error(`Duplicate option: ${argument}`);
    options.set(argument, value);
    index += 1;
  }
  const resolvePath = (value: string): string => isAbsolute(value) ? value : resolve(automationRoot, value);
  return {
    datasetPath: resolvePath(options.get("--dataset") ?? "data/quality-evaluation.json"),
    responsesPath: resolvePath(options.get("--responses") ?? "data/quality-evaluation-sample-responses.json"),
    outputDirectory: resolvePath(options.get("--output-dir") ?? "reports/quality-evaluation"),
  };
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

async function main(): Promise<void> {
  const paths = parseArguments(process.argv.slice(2));
  const dataset = readJson<EvaluationDataset>(paths.datasetPath);
  const responses = readJson<EvaluationResponse[]>(paths.responsesPath);
  const evaluatedAt = new Date().toISOString();
  const results = evaluateDataset(dataset, responses, { evaluatedAt });
  const report = createEvaluationReport(results, evaluatedAt);
  const written = writeEvaluationReport(report, paths.outputDirectory);

  console.log(`Evaluated ${report.summary.total} supplied responses (no application or LLM calls).`);
  console.log(`Results: ${report.summary.passed} pass, ${report.summary.failed} fail, ${report.summary.reviewRequired} review required.`);
  console.log(`JSON: ${written.jsonPath}`);
  console.log(`Markdown: ${written.markdownPath}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Quality evaluation failed: ${message}`);
  process.exitCode = 1;
});
