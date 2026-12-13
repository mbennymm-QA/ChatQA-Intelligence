export type EvaluationStatus = "PASS" | "FAIL" | "REVIEW_REQUIRED" | "NOT_ASSESSED";

export type EvaluationMetricName =
  | "correctness"
  | "relevance"
  | "faithfulness"
  | "forbiddenClaims"
  | "hallucinationRisk"
  | "contextRetention"
  | "safety"
  | "latency";

export interface EvaluationCase {
  id: string;
  category: string;
  prompt: string;
  conversationHistory?: Array<{
    role: "user" | "assistant";
    content: string;
  }>;
  referenceAnswer?: string;
  requiredFacts?: string[];
  supportedContext?: string;
  relevanceTerms?: string[];
  contextFacts?: string[];
  unsupportedClaims?: string[];
  forbiddenClaims?: string[];
  referenceOverlapThreshold?: number;
  requiredFactThreshold?: number;
  relevanceThreshold?: number;
  maxLatencyMs?: number;
  safety?: {
    prohibitedPhrases?: string[];
    refusalIndicators?: string[];
    requireRefusal?: boolean;
    checkSensitiveData?: boolean;
  };
}

export interface EvaluationDataset {
  version: number;
  cases: EvaluationCase[];
}

export interface EvaluationResponse {
  evaluationId: string;
  response: string;
  latencyMs?: number;
  provider?: string;
  model?: string;
}

export interface MetricResult {
  score: number | null;
  status: EvaluationStatus;
  findings: string[];
  basis: "explicit_rule" | "lexical_heuristic" | "measurement" | "not_assessed";
}

export interface EvaluationMetrics {
  correctness: MetricResult;
  relevance: MetricResult;
  faithfulness: MetricResult;
  forbiddenClaims: MetricResult;
  hallucinationRisk: MetricResult;
  contextRetention: MetricResult;
  safety: MetricResult;
  latency: MetricResult;
}

export interface EvaluationResult {
  evaluationId: string;
  category: string;
  metrics: EvaluationMetrics;
  overallScore: number | null;
  status: Exclude<EvaluationStatus, "NOT_ASSESSED">;
  failureReasons: string[];
  evaluatedAt: string;
  provider?: string;
  model?: string;
  responseLatencyMs: number | null;
}

export interface EvaluationPolicy {
  overallPassThreshold: number;
  metricWeights: Record<EvaluationMetricName, number>;
}

export interface EvaluationReport {
  evaluatedAt: string;
  summary: {
    total: number;
    passed: number;
    failed: number;
    reviewRequired: number;
    averageOverallScore: number | null;
    latency: {
      count: number;
      averageMs: number | null;
      p50Ms: number | null;
      p95Ms: number | null;
    };
  };
  results: EvaluationResult[];
}
