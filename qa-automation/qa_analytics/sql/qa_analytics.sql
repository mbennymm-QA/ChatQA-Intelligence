-- query: test_execution_summary
SELECT
    COUNT(*) AS total_tests,
    SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END) AS passed,
    SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
    SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END) AS skipped,
    SUM(CASE WHEN flaky = 1 THEN 1 ELSE 0 END) AS flaky,
    ROUND(
        100.0 * SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END)
        / NULLIF(SUM(CASE WHEN status != 'skipped' THEN 1 ELSE 0 END), 0),
        2
    ) AS pass_percentage
FROM playwright_tests;

-- query: module_failure_summary
SELECT
    module,
    COUNT(*) AS total_tests,
    SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
    SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END) AS passed,
    SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END) AS skipped
FROM playwright_tests
GROUP BY module
ORDER BY failed DESC, module;

-- query: module_historical_comparison
SELECT
    run_id,
    executed_at,
    module,
    COUNT(*) AS total_tests,
    SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END) AS passed,
    SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
    SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END) AS skipped
FROM playwright_tests
GROUP BY run_id, executed_at, module
ORDER BY executed_at, run_id, module;

-- query: failure_categories
SELECT failure_category, COUNT(*) AS failures
FROM playwright_tests
WHERE status = 'failed' AND failure_category IS NOT NULL
GROUP BY failure_category
ORDER BY failures DESC, failure_category;

-- query: defect_severity_distribution
SELECT severity, COUNT(*) AS defects
FROM defects
GROUP BY severity
ORDER BY severity;

-- query: defect_trends
SELECT
    strftime('%Y-%m', created_at) AS month,
    COUNT(*) AS defects
FROM defects
WHERE created_at IS NOT NULL
GROUP BY month
ORDER BY month;

-- query: evaluation_score_summary
SELECT
    category,
    COUNT(*) AS evaluations,
    ROUND(AVG(overall_score), 4) AS average_overall_score,
    SUM(CASE WHEN status = 'PASS' THEN 1 ELSE 0 END) AS passed,
    SUM(CASE WHEN status = 'FAIL' THEN 1 ELSE 0 END) AS failed,
    SUM(CASE WHEN status = 'REVIEW_REQUIRED' THEN 1 ELSE 0 END) AS review_required,
    SUM(is_synthetic) AS synthetic_records
FROM evaluations
GROUP BY category
ORDER BY category;

-- query: evaluation_latency_summary
SELECT
    is_synthetic,
    COUNT(response_latency_ms) AS measured_responses,
    ROUND(AVG(response_latency_ms), 2) AS average_latency_ms,
    MIN(response_latency_ms) AS minimum_latency_ms,
    MAX(response_latency_ms) AS maximum_latency_ms
FROM evaluations
GROUP BY is_synthetic
ORDER BY is_synthetic;

-- query: historical_evaluation_comparison
SELECT
    source,
    evaluated_at,
    COUNT(*) AS evaluations,
    ROUND(AVG(overall_score), 4) AS average_overall_score,
    ROUND(AVG(response_latency_ms), 2) AS average_response_latency_ms,
    SUM(CASE WHEN status = 'PASS' THEN 1 ELSE 0 END) AS passed,
    SUM(CASE WHEN status = 'FAIL' THEN 1 ELSE 0 END) AS failed,
    SUM(CASE WHEN status = 'REVIEW_REQUIRED' THEN 1 ELSE 0 END) AS review_required
FROM evaluations
GROUP BY source, evaluated_at
ORDER BY evaluated_at, source;

-- query: historical_test_run_comparison
SELECT
    run_id,
    executed_at,
    COUNT(*) AS total_tests,
    SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END) AS passed,
    SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
    SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END) AS skipped,
    ROUND(
        100.0 * SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END)
        / NULLIF(SUM(CASE WHEN status != 'skipped' THEN 1 ELSE 0 END), 0),
        2
    ) AS pass_percentage
FROM playwright_tests
GROUP BY run_id, executed_at
ORDER BY executed_at, run_id;

-- query: traceability_classifications_by_module
SELECT
    module,
    execution_classification,
    COUNT(*) AS cases
FROM traceability
GROUP BY module, execution_classification
ORDER BY module, execution_classification;
