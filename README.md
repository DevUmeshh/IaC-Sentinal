# IaC Sentinal

**AI-assisted Terraform drift detection and human-approved remediation.**

> **Design principle:** The LLM proposes. Validation checks. GitHub reviews. A human approves.

IaC Sentinal parses Terraform plan JSON (`terraform show -json`), classifies risk deterministically, asks an LLM (**Google Gemini**, **OpenAI**, or an offline **Simulated mock**) for an explanation and patch, stages the candidate change in an isolated temporary directory, runs validation and destructive-change guardrails, and creates (or simulates in dry-run mode) a GitHub Pull Request for human review. It **never** runs `terraform apply`.

---

## Screenshots (After Redesign)

### Overview — Light theme (default)
![Overview light theme](assets/after/01-overview-light.png)

### Overview — Dark theme
![Overview dark theme](assets/after/06-overview-dark.png)

### Run scan — 3-step flow & 6-stage stepper
![Run scan page](assets/after/02-run-scan-light.png)

### Run detail — Code vs Cloud & validation checks
![Run detail page](assets/after/04-run-detail-light.png)

### Run history & Settings
| Run history | Settings |
| :---: | :---: |
| ![Run history](assets/after/03-run-history-light.png) | ![Settings](assets/after/05-settings-light.png) |

---

## What Is Real vs Simulated

| Feature | Real behavior | Fallback / Simulated behavior |
| :--- | :--- | :--- |
| Plan JSON parsing | Real (`src/plan_parser.py`) — maps `change.before` (live cloud) vs `change.after` (desired Terraform) | Sample fixtures in `tests/fixtures/` are simulated plans |
| Risk scoring & fingerprinting | Real deterministic rules + 16-char SHA-256 fingerprint (`src/drift_detector.py`) | — |
| LLM reasoning | Real when `GEMINI_API_KEY` or `OPENAI_API_KEY` is configured | Falls back to deterministic `[Simulated]` mock when `provider=mock` or key is missing |
| Failed LLM guardrail | Halts as `NEEDS_HUMAN_REVIEW` and blocks PR creation | — |
| Sandbox patching | Real temporary directory copy with path-traversal check (`src/patch_generator.py`) | — |
| Validation (`fmt` / `validate`) | Uses `terraform` CLI when installed and providers are initialized | Falls back to static HCL checks and explicitly reports `validation_mode: static_fallback` |
| Validation (`terraform plan`) | **Not run** inside the uninitialized sandbox | Explicitly reported as `Not run` (`plan_pass: null`) — never faked as pass |
| GitHub PR creation | Real via GitHub REST API when `dry_run=false` and token + repo are set | Returns `SIMULATED_PR` when `dry_run=true` (default) or credentials are missing |
| Live AWS scan | Runs `terraform init/plan/show` in an allowlisted server directory | Requires Terraform CLI, AWS credentials, and `MERIDIAN_TERRAFORM_DIR` |

---

## Architecture

- **`frontend/`**: Next.js 16, React 19, Tailwind CSS 4, self-hosted IBM Plex Sans & IBM Plex Mono (`next/font/local`).
- **`api/`**: FastAPI + WebSocket server + SQLite WAL store (`logs/iac_sentinal.db`).
- **`src/`**: Standalone Python 6-stage engine (`main.py`, `plan_parser.py`, `drift_detector.py`, `llm_analyzer.py`, `patch_generator.py`, `validator.py`, `github_manager.py`, `audit_logger.py`).
- **`tests/`**: Automated unit, API, security, and end-to-end tests (`pytest`).

See [ANALYSIS.md](ANALYSIS.md) for the Mermaid architecture diagram, stage sequence diagram, endpoint inventory, data model, and viva Q&A.

---

## Security Controls

- **Admin authentication**: `POST /api/config`, `DELETE /api/reports/{id}`, `DELETE /api/pipeline/runs/{id}`, `POST /api/pipeline/scan-target`, and non-dry-run `POST /api/drift/create-pr` verify `X-Admin-Key` when `ADMIN_API_KEY` is set (otherwise restricted to localhost callers).
- **CORS allowlist**: Configured via `CORS_ALLOWED_ORIGINS` (defaults to `http://localhost:3000,http://127.0.0.1:3000`).
- **Path allowlists**: `plan_json_path` and `terraform_dir` are resolved and checked against `ALLOWED_PLAN_DIRS` and `ALLOWED_TERRAFORM_DIRS` / `MERIDIAN_TERRAFORM_DIR`.
- **Dry run by default**: Both API (`ScanTargetRequest.dry_run=True`) and UI default to dry-run mode.
- **Secrets handling**: `GET /api/config` returns only boolean flags; the UI displays only `Configured` or `Not set`.
- **GitHub Actions safety**: `.github/workflows/meridian-drift.yml` runs only via manual `workflow_dispatch` with `dry_run` defaulting to `true`.

---

## Quick Start

### Prerequisites
- Python 3.11+
- Node.js 20+ and npm
- Optional: Terraform CLI (for CLI `fmt`/`validate` and live scans)

### Setup

Copy `.env.example` to `.env` and fill in only the values you need:

```powershell
Copy-Item .env.example .env
```

Install dependencies (Windows PowerShell):

```powershell
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
npm --prefix frontend install
```

*(macOS / Linux: use `python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt`.)*

### Run locally

**Terminal 1 — FastAPI backend (`http://localhost:8000`):**
```powershell
.\.venv\Scripts\uvicorn.exe api.main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — Next.js frontend (`http://localhost:3000`):**
```powershell
npm run build
npm run start
```

*(For hot-reloading UI during development, run `npm run dev` instead.)*

- Web UI: `http://localhost:3000`
- API docs: `http://localhost:8000/docs`

### Verification commands

```powershell
.\.venv\Scripts\pytest.exe -q
npm run lint
npm run build
```

---

## CLI Usage

```powershell
.\.venv\Scripts\python.exe src/main.py --plan-json tests/fixtures/update_plan.json --dry-run --llm-provider mock
.\.venv\Scripts\python.exe src/main.py --plan-json tests/fixtures/delete_plan.json --dry-run --llm-provider mock
```

---

## License

MIT — see [LICENSE](LICENSE).
