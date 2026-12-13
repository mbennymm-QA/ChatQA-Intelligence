import type { TestInfo } from "@playwright/test";

export interface SourceTrace {
  storyId: string;
  caseId: string;
  scenarioId?: string;
  preconditions: string;
  testData: string;
}

export function recordSourceTrace(testInfo: TestInfo, source: SourceTrace): void {
  testInfo.annotations.push(
    { type: "jira-story", description: source.storyId },
    { type: "manual-test-case", description: source.caseId },
    { type: "preconditions", description: source.preconditions },
    { type: "test-data", description: source.testData },
  );
  if (source.scenarioId) {
    testInfo.annotations.push({ type: "test-scenario", description: source.scenarioId });
  }
}
