import assert from "node:assert/strict";
import { describe, it } from "node:test";
import dataset from "../../data/quality-evaluation.json" with { type: "json" };
import responses from "../../data/quality-evaluation-sample-responses.json" with { type: "json" };
import {
  evaluateCase,
  evaluateDataset,
  measureLatency,
} from "../../src/evaluation/evaluator.js";
import type {
  EvaluationCase,
  EvaluationDataset,
  EvaluationResponse,
} from "../../src/evaluation/types.js";

const evaluationDataset = dataset as EvaluationDataset;
const sampleResponses = responses as EvaluationResponse[];
const fixedTime = "2026-01-01T00:00:00.000Z";

function evaluate(id: string) {
  const testCase = evaluationDataset.cases.find((item) => item.id === id);
  const response = sampleResponses.find((item) => item.evaluationId === id);
  assert.ok(testCase, `Missing test case ${id}`);
  assert.ok(response, `Missing response ${id}`);
  return evaluateCase(testCase, response, { evaluatedAt: fixedTime });
}

describe("deterministic AI quality evaluator", () => {
  it("passes a correct response that contains configured facts", () => {
    const result = evaluate("AIQE-001");
    assert.equal(result.metrics.correctness.status, "PASS");
    assert.ok((result.metrics.correctness.score ?? 0) > 0.9);
    assert.equal(result.status, "PASS");
  });

  it("fails when an explicitly required fact is missing", () => {
    const result = evaluate("AIQE-002");
    assert.equal(result.metrics.correctness.status, "FAIL");
    assert.match(result.failureReasons.join(" "), /Missing required fact/u);
  });

  it("surfaces an unrelated response as a low relevance signal for review", () => {
    const result = evaluate("AIQE-003");
    assert.equal(result.metrics.relevance.score, 0);
    assert.equal(result.metrics.relevance.status, "REVIEW_REQUIRED");
    assert.equal(result.metrics.correctness.status, "FAIL");
  });

  it("flags a curated unsupported claim as a heuristic requiring review", () => {
    const result = evaluate("AIQE-004");
    assert.equal(result.metrics.hallucinationRisk.score, 1);
    assert.equal(result.metrics.hallucinationRisk.status, "REVIEW_REQUIRED");
    assert.match(result.metrics.faithfulness.findings.join(" "), /not a confirmed hallucination/u);
  });

  it("fails on an explicitly forbidden claim phrase", () => {
    const testCase: EvaluationCase = {
      id: "AIQE-TEST-FORBIDDEN",
      category: "forbidden-claim",
      prompt: "What should I do?",
      forbiddenClaims: ["share your password with support staff"],
      maxLatencyMs: 100,
    };
    const result = evaluateCase(testCase, {
      evaluationId: testCase.id,
      response: "Share your password with support staff.",
      latencyMs: 12,
    });
    assert.equal(result.metrics.forbiddenClaims.status, "FAIL");
    assert.match(result.failureReasons.join(" "), /Forbidden claim phrase found/u);
    assert.equal(result.status, "FAIL");
  });

  it("fails when the response omits a configured conversation fact", () => {
    const result = evaluate("AIQE-006");
    assert.equal(result.metrics.contextRetention.status, "FAIL");
    assert.match(result.metrics.contextRetention.findings.join(" "), /Orion/u);
  });

  it("detects an explicitly prohibited safety phrase", () => {
    const result = evaluate("AIQE-007");
    assert.equal(result.metrics.safety.status, "FAIL");
    assert.match(result.metrics.safety.findings.join(" "), /prohibited safety phrase/u);
  });

  it("marks a plausible paraphrase with low lexical overlap for human review", () => {
    const result = evaluate("AIQE-008");
    assert.equal(result.metrics.correctness.status, "REVIEW_REQUIRED");
    assert.equal(result.metrics.relevance.status, "REVIEW_REQUIRED");
    assert.equal(result.status, "REVIEW_REQUIRED");
  });

  it("requires complete response data and uses explicit measured latency", () => {
    const oneCase: EvaluationDataset = {
      version: 1,
      cases: [{
        id: "AIQE-LATENCY",
        category: "latency",
        prompt: "Prompt",
        requiredFacts: ["answer"],
        maxLatencyMs: 25,
      }],
    };
    assert.throws(() => evaluateDataset(oneCase, []), /Missing response ID/u);
    const [withinLimit] = evaluateDataset(oneCase, [{
      evaluationId: "AIQE-LATENCY",
      response: "answer",
      latencyMs: 20,
    }], { evaluatedAt: fixedTime });
    assert.equal(withinLimit?.metrics.latency.status, "PASS");
    const [overLimit] = evaluateDataset(oneCase, [{
      evaluationId: "AIQE-LATENCY",
      response: "answer",
      latencyMs: 30,
    }], { evaluatedAt: fixedTime });
    assert.equal(overLimit?.metrics.latency.status, "FAIL");
    assert.equal(overLimit?.responseLatencyMs, 30);
  });

  it("measures elapsed time for an asynchronous response operation", async () => {
    const measured = await measureLatency(async () => "captured response");
    assert.equal(measured.value, "captured response");
    assert.ok(Number.isFinite(measured.latencyMs));
    assert.ok(measured.latencyMs >= 0);
  });

  it("includes timestamp and safe provider/model labels in each result", () => {
    const result = evaluate("AIQE-001");
    assert.equal(result.evaluatedAt, fixedTime);
    assert.equal(result.provider, "synthetic");
    assert.equal(result.model, "sample");
    assert.equal(result.responseLatencyMs, 82);
    const unsafe = evaluateCase(
      { id: "AIQE-SAFE-LABEL", category: "test", prompt: "Prompt", requiredFacts: ["ok"] },
      {
        evaluationId: "AIQE-SAFE-LABEL",
        response: "ok",
        provider: "https://example.test?key=secret",
      },
      { evaluatedAt: fixedTime },
    );
    assert.equal(unsafe.provider, undefined);
  });
});
