# Run Playwright Automation and Generate Analytics

These steps run the Playwright suite, save its JSON results, and generate the QA analytics reports.

## One-time setup

Run these commands from PowerShell:

```powershell
Set-Location "C:\Users\USER\ChatQA Intelligence\qa-automation"

npm install
npx playwright install chromium
```

If `.env` does not already exist, create it from the example:

```powershell
Copy-Item .env.example .env
```

Install the analytics dependencies in a separate Python environment:

```powershell
py -m venv .venv-analytics
.\.venv-analytics\Scripts\Activate.ps1
python -m pip install -r requirements-analytics.txt
```

## Run tests and generate reports

Run these commands whenever you want a fresh test run and analytics report:

```powershell
Set-Location "C:\Users\USER\ChatQA Intelligence\qa-automation"

New-Item -ItemType Directory -Force .artifacts | Out-Null
npx playwright test --reporter=json | Out-File -Encoding utf8 .artifacts\playwright-analytics-run.json

.\.venv-analytics\Scripts\Activate.ps1
python -m qa_analytics.cli --playwright .artifacts\playwright-analytics-run.json
```

The Playwright configuration starts an isolated test frontend and backend, so the application does not need to be started manually. The Playwright reporter output is redirected to the JSON file and may not appear in the terminal.

## Output files

The analytics command writes its outputs to `reports\analytics\`, including:

- `analytics-report.md` — readable summary
- `analytics-summary.json` — machine-readable summary
- `analytics-summary.csv` — metrics in CSV format
- Normalized input CSVs and charts

To open the Markdown report in the terminal:

```powershell
Get-Content .\reports\analytics\analytics-report.md
```

The current quality-evaluation report and demonstration defect records are synthetic. Do not interpret them as live chatbot evaluations or Jira defects.
