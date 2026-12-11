/**
 * Custom Report Generator for k6
 * Generates structured JSON results and human-readable Markdown summaries.
 */

/**
 * Generate human-readable Markdown summary report from k6 data
 * @param {object} data k6 handleSummary data object
 * @param {string} scenarioName name of scenario (e.g., 'Smoke Test')
 * @returns {string} Markdown text
 */
export function generateMarkdownReport(data, scenarioName = 'Load Test') {
  const metrics = data.metrics || {};
  const httpReqs = metrics.http_reqs ? metrics.http_reqs.values.count : 0;
  const httpRate = metrics.http_reqs ? (metrics.http_reqs.values.rate || 0).toFixed(2) : '0';
  const failedReqsRate = metrics.http_req_failed ? (metrics.http_req_failed.values.rate * 100).toFixed(2) : '0';
  
  const duration = metrics.http_req_duration ? metrics.http_req_duration.values : {};
  const avg = duration.avg ? duration.avg.toFixed(2) : '0';
  const med = duration.med ? duration.med.toFixed(2) : '0';
  const p90 = duration['p(90)'] ? duration['p(90)'].toFixed(2) : '0';
  const p95 = duration['p(95)'] ? duration['p(95)'].toFixed(2) : '0';
  const p99 = duration['p(99)'] ? duration['p(99)'].toFixed(2) : '0';
  const min = duration.min ? duration.min.toFixed(2) : '0';
  const max = duration.max ? duration.max.toFixed(2) : '0';

  const vus = metrics.vus ? metrics.vus.values.value : (metrics.vus_max ? metrics.vus_max.values.value : 'N/A');

  // Check thresholds
  let allThresholdsPassed = true;
  const thresholdRows = [];
  if (data.root_group && data.root_group.checks) {
    // Collect checks
  }

  for (const [key, metricObj] of Object.entries(metrics)) {
    if (metricObj.thresholds) {
      for (const [tName, tVal] of Object.entries(metricObj.thresholds)) {
        const passed = tVal.ok;
        if (!passed) allThresholdsPassed = false;
        thresholdRows.push(`| \`${key}\` | \`${tName}\` | **${passed ? 'PASSED' : 'FAILED'}** |`);
      }
    }
  }

  let md = `# Inbox Health HMS — ${scenarioName} Performance Report\n\n`;
  md += `**Execution Date:** ${new Date().toISOString()}\n`;
  md += `**Overall Status:** ${allThresholdsPassed ? '🟢 **PASSED**' : '🔴 **FAILED**'}\n\n`;

  md += `## Key Performance Metrics\n\n`;
  md += `| Metric | Value |\n`;
  md += `|---|:---:|\n`;
  md += `| **Scenario** | ${scenarioName} |\n`;
  md += `| **Virtual Users (VUs)** | ${vus} |\n`;
  md += `| **Total HTTP Requests** | **${httpReqs}** |\n`;
  md += `| **Throughput (Req/s)** | **${httpRate} req/s** |\n`;
  md += `| **HTTP Failure Rate** | **${failedReqsRate}%** |\n`;
  md += `| **Average Latency** | ${avg} ms |\n`;
  md += `| **Median (p50) Latency** | ${med} ms |\n`;
  md += `| **p90 Latency** | ${p90} ms |\n`;
  md += `| **p95 Latency** | **${p95} ms** |\n`;
  md += `| **p99 Latency** | **${p99} ms** |\n`;
  md += `| **Min / Max Latency** | ${min} ms / ${max} ms |\n\n`;

  if (thresholdRows.length > 0) {
    md += `## SLA Thresholds Evaluation\n\n`;
    md += `| Metric | Configured SLA | Status |\n`;
    md += `|---|---|:---:|\n`;
    md += thresholdRows.join('\n') + '\n\n';
  }

  md += `## Observations & Next Steps\n\n`;
  if (allThresholdsPassed) {
    md += `- All response times and error rate thresholds were satisfied within target parameters.\n`;
    md += `- System demonstrated stable throughput with no unhandled connection drops.\n`;
  } else {
    md += `- One or more SLA thresholds were breached. Review slow endpoints and failure rates in the detailed JSON log.\n`;
  }

  return md;
}

/**
 * Standard k6 summary handler
 */
export function createSummaryHandler(scenarioKey, scenarioTitle) {
  return function handleSummary(data) {
    const jsonPath = `load/results/${scenarioKey}-summary.json`;
    const mdPath = `load/reports/${scenarioKey}-report.md`;

    const result = {};
    result[jsonPath] = JSON.stringify(data, null, 2);
    result[mdPath] = generateMarkdownReport(data, scenarioTitle);
    result.stdout = `\n[LOAD TEST SUMMARY] Scenario: ${scenarioTitle}\n` +
      `Total Requests: ${data.metrics?.http_reqs?.values?.count || 0}\n` +
      `Failure Rate: ${((data.metrics?.http_req_failed?.values?.rate || 0) * 100).toFixed(2)}%\n` +
      `p95 Latency: ${(data.metrics?.http_req_duration?.values?.['p(95)'] || 0).toFixed(2)}ms\n` +
      `Results saved to ${jsonPath} and ${mdPath}\n`;

    return result;
  };
}

