# IaC Sentinal — Architecture & Baseline Analysis

> Generated in Phase 2 from direct inspection of the codebase and baseline test/lint/build runs.

## Baseline Verification Results (Before Fixes)

| Check | Command | Result |
| :--- | :--- | :--- |
| Backend tests | `pytest -q` | **41 passed** in 14.55s |
| Frontend lint | `npm run lint` | **FAILED** — 19 errors, 11 warnings (`@typescript-eslint/no-explicit-any`, `react-hooks/set-state-in-effect`, unused imports) |
| Frontend build | `npm run build` | Passed online (failed offline because `next/font/google` fetches Geist from Google Fonts) |
| Terraform CLI | `terraform --version` | Not installed in this local environment (validator falls back to static HCL checks) |
| Git status | `Test-Path .git` | Initially had **no local `.git`** (parent directory `C:\Users\UMESH JADHAV\.git` was picked up); initialized cleanly in Phase 1 |
| Secret scan | Regex scan for `ghp_`, `github_pat_`, `AIza`, `sk-`, `AKIA`, private keys | No real secrets found (only placeholder test strings like `ghp_test`, `ghp_updated_token` in tests and input placeholder `ghp_...` in Settings) |

---

## 1. System Architecture

```mermaid
flowchart LR
    UI["Next.js 16 Frontend\n(React 19, Tailwind 4)\nfrontend/"]
    API["FastAPI Backend\n(REST + WebSocket)\napi/main.py"]
    DB[("SQLite WAL Store\nlogs/iac_sentinal.db")]
    AUDIT[("JSONL Audit Log\nlogs/meridian_audit.jsonl")]
    ENGINE["Python Remediation Engine\nsrc/"]
    LLM["LLM Provider\nGemini / OpenAI / Mock"]
    TF["Sandbox Workspace\n(temp dir + static/CLI checks)"]
    GH["GitHub REST API\nBranch / Commit / PR"]

    UI <-->|"HTTP JSON + WS"| API
    API <--> DB
    API --> ENGINE
    ENGINE --> AUDIT
    ENGINE --> LLM
    ENGINE --> TF
    ENGINE --> GH
```

---

## 2. Six-Stage Pipeline Request Flow

```mermaid
sequenceDiagram
    participant U as User / UI
    participant A as FastAPI (/api/pipeline/run)
    participant P as PlanParser & DriftDetector
    participant L as LLMAnalyzer
    participant S as PatchGenerator
    participant V as TerraformValidator
    participant G as GitHubManager
    participant D as SQLite Store

    U->>A: POST plan source (sample / upload / live)
    A->>D: Save record (QUEUED -> RUNNING)
    A->>P: Stage 1: Parse terraform show -json
    A->>P: Stage 2: Score risk & compute SHA-256 fingerprint
    P-->>A: DriftReport
    alt No drift detected
        A->>D: Save status = NO_DRIFT
        A-->>U: WS/Poll update (no remediation needed)
    else Drift detected
        A->>L: Stage 3: Analyze drift + HCL context
        L-->>A: LLMRemediationProposal
        A->>S: Stage 4: Copy TF files to temp dir & apply patch
        S-->>A: Modified files list
        A->>V: Stage 5: fmt, validate, plan status, destroy guardrail
        V-->>A: ValidationResult
        alt Unexpected destroy / CRITICAL or invalid
            A->>D: Save status = QUARANTINED / FAILED
            A-->>U: Block PR creation & escalate to human review
        else Valid
            A->>G: Stage 6: Duplicate PR check + create/simulate PR
            G-->>A: PR result (SIMULATED_PR / CREATED_PR / SUPPRESSED_DUPLICATE)
            A->>D: Save status = SUCCESS
        end
    end
```

### Stage-by-stage breakdown

1. **Plan Ingestion (`src/plan_parser.py`)**: Reads `terraform show -json` output, skips `no-op` and `read` resources, and recursively diffs `change.before` (live cloud state after refresh) against `change.after` (desired Terraform state).
2. **Risk Scoring (`src/drift_detector.py`)**: Maps Terraform actions to `DriftType`, applies deterministic risk rules (`delete`/`replace` → `CRITICAL`; high-risk types like IAM/SG/RDS → `HIGH`; metadata/tags only → `LOW`; other attributes → `MEDIUM`), and computes a 16-char SHA-256 fingerprint for idempotent PR deduplication.
3. **AI Reasoning (`src/llm_analyzer.py`)**: Calls Gemini, OpenAI, or the deterministic offline mock engine and validates the JSON response against `LLMRemediationProposal`.
4. **Sandbox Staging (`src/patch_generator.py`)**: Copies target `.tf` files into an isolated temporary directory (`meridian_tf_*`), blocks path-traversal escapes (`../`), and applies the candidate unified diff or HCL block.
5. **Deterministic Validation (`src/validator.py`)**: Blocks `CRITICAL` proposals as unexpected destroys, runs `terraform fmt`/`validate` when the Terraform binary is installed (or falls back to static brace/quote/block checks when unavailable or uninitialized), and reports validation results.
6. **GitHub PR Automation (`src/github_manager.py`)**: Checks open PRs for `[<fingerprint>]` to suppress duplicates; in dry-run mode returns a simulated PR payload without network calls; in live mode creates a branch, commits patched files via Contents API, and opens a Pull Request.

---

## 3. API Endpoint Inventory

| Method | Path | Purpose | Baseline Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Health probe | None |
| `GET` | `/api/config` | Read non-secret config + boolean flags for secrets | None |
| `POST` | `/api/config` | Mutate runtime LLM provider, model, repo, and API tokens in memory | **None (risk)** |
| `POST` | `/api/pipeline/run` | Queue 6-stage run from fixture, uploaded JSON, or path | None |
| `POST` | `/api/pipeline/scan-target` | Run live `terraform init/plan/show` and queue pipeline | **None (risk)** |
| `GET` | `/api/pipeline/runs` | List all pipeline runs | None |
| `GET` | `/api/pipeline/runs/{run_id}` | Get one pipeline run | None |
| `DELETE` | `/api/pipeline/runs/{run_id}` | Delete a run record | **None (risk)** |
| `GET` | `/api/reports` | Alias for listing runs | None |
| `GET` | `/api/reports/stats` | Aggregate counts + uptime | None |
| `GET` | `/api/reports/{run_id}` | Get one report | None |
| `DELETE` | `/api/reports/{run_id}` | Delete one report | **None (risk)** |
| `POST` | `/api/upload/plan` | Validate and parse uploaded `.json` plan file | None |
| `GET` | `/api/upload/fixtures` | List bundled sample plans in `tests/fixtures/` | None |
| `POST` | `/api/drift/detect` | Standalone Stage 1–2 detection | None |
| `POST` | `/api/drift/analyze` | Standalone Stage 3 LLM analysis | None |
| `POST` | `/api/drift/validate` | Standalone Stage 4–5 validation | None |
| `POST` | `/api/drift/create-pr` | Standalone Stage 6 PR action | **None (risk)** |
| `WS` | `/ws/pipeline/{run_id}` | Real-time stage updates for a run | None |
| `WS` | `/ws/telemetry` | Global telemetry socket | None |

---

## 4. Data Model

### SQLite Table (`pipeline_runs` in `logs/iac_sentinal.db`)
- `id` (TEXT PK), `status` (TEXT), `created_at` (TEXT), `completed_at` (TEXT nullable)
- `plan_name` (TEXT), `llm_provider` (TEXT), `dry_run` (INTEGER)
- `fingerprint` (TEXT nullable), `drifted_resources_count` (INTEGER), `overall_risk` (TEXT nullable), `pr_action` (TEXT nullable)
- `record_json` (TEXT) — full serialized `PipelineRunRecord`
- Indexed on `created_at DESC` with `PRAGMA journal_mode=WAL`.

### Core Pydantic Models (`src/drift_model.py`, `api/schemas.py`)
- `AttributeDifference`: `attribute`, `desired`, `actual`
- `ResourceDrift`: `address`, `resource_type`, `name`, `actions`, `drift_type`, `risk`, `differences`, `before_state`, `after_state`
- `DriftReport`: `timestamp`, `terraform_version`, `format_version`, `has_drift`, `total_resources_drifted`, `overall_risk`, `resources`, `fingerprint`
- `LLMRemediationProposal`: `status`, `summary`, `root_cause_hypothesis`, `risk`, `recommended_action`, `files_to_modify`, `patch`, `confidence`, `requires_human_review`
- `ValidationResult`: `format_pass`, `validate_pass`, `plan_pass`, `unexpected_destroy`, `details`, `errors` (+ `is_valid`)
- `PipelineRunRecord`: `id`, `status`, `created_at`, `completed_at`, `plan_name`, `llm_provider`, `dry_run`, `drift_report`, `proposal`, `validation`, `pr_result`, `logs`, `error`

---

## 5. What Is Real vs What Is Simulated

| Capability | Status in Codebase |
| :--- | :--- |
| Terraform plan JSON parsing (`change.before` vs `change.after`) | **Real** |
| Deterministic risk matrix & SHA-256 fingerprinting | **Real** |
| SQLite WAL persistence & JSONL audit trail | **Real** |
| FastAPI REST API + WebSocket streaming + polling fallback | **Real** |
| Isolated temp sandbox copying & path-traversal check | **Real** |
| `terraform fmt` / `terraform validate` | **Conditional** — real when `terraform` CLI is installed and providers are initialized; otherwise **static HCL fallback** (brace/quote/top-level block checks) |
| `terraform plan` inside Stage 5 validator | **Not implemented** — baseline hardcoded `plan_pass = True` |
| LLM reasoning | **Real** for Gemini/OpenAI when API keys are set; **Simulated** in `mock` mode (or when API key is missing) |
| GitHub PR creation & duplicate suppression | **Real** when `dry_run=False` with token + repo configured; **Simulated** when `dry_run=True` or unconfigured |
| Live AWS scan (`/api/pipeline/scan-target`) | **Real** subprocess call to `terraform init/plan/show`, requires local Terraform CLI + AWS credentials + initialized target directory |
| Sample plans in `tests/fixtures/` | **Simulated** JSON plans representing no drift, update, multiple changes, delete, and replace scenarios |

---

## 6. Verified Bugs & Correctness Issues (To Fix in Phase 3)

1. **Hardcoded mock patch (`src/llm_analyzer.py:187-194`)**: Regardless of which resource or attribute drifted, `_generate_mock_response` always returns a patch changing `Environment = "production"` → `Environment = "development"`. It also ignores every resource after `report.resources[0]`, so `multiple_changes_plan.json` drops the `aws_security_group.allow_tls` drift from the mock proposal.
   - Confirmed `before`/`after` semantics in `src/plan_parser.py:105-110`: in `terraform show -json`, `change.before` is prior/live AWS state (`actual`) and `change.after` is planned Terraform desired state (`desired`). `plan_parser.py` maps them accurately.
2. **LLM failure can pass validation (`src/llm_analyzer.py:92-104`, `api/routes/pipeline.py:183-244`)**: When LLM analysis raises an error, it returns `status="NEEDS_HUMAN_REVIEW"` with `patch=""`, yet the pipeline continues to Stage 4 (skips empty patch), Stage 5 (validates the *unchanged* workspace → passes!), and Stage 6 (creates/simulates a PR with `status="SUCCESS"`).
3. **`plan_pass` hardcoded to `True` (`src/validator.py:55-60`)**: Both CLI and static code paths unconditionally set `plan_pass = True` even though no `terraform plan` is executed in the sandbox. Also, when `terraform validate` falls back to static checking because providers aren't initialized, the UI has no field telling the user whether validation was CLI, static fallback, or how often fallback occurred.
4. **Hardcoded personal paths & target repo**: `frontend/app/page.tsx` and `frontend/app/pipeline/page.tsx` hardcode `DevRushi-engg/vaultdrop` and `/home/rushi/Desktop/vaultdrop-saas/terraform`; `frontend/app/settings/page.tsx` uses `DevRushi-engg/IaC-Sentinal`; `README.md` contains hardcoded third-party live URLs (`iac-sentinal.vercel.app`, `52.73.115.124.sslip.io`, `DevRushi-engg/vaultdrop`, `/opt/vaultdrop-saas/terraform`).
5. **Security vulnerabilities**:
   - `POST /api/config` has no authentication and can overwrite `GITHUB_TOKEN`, `TARGET_GITHUB_TOKEN`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, and `GITHUB_REPOSITORY`.
   - `DELETE /api/pipeline/runs/{id}` and `DELETE /api/reports/{id}` and `POST /api/pipeline/scan-target` have no admin auth.
   - `CORSMiddleware` uses `allow_origins=["*"]` with `allow_credentials=True`.
   - `plan_json_path` and `terraform_dir` accept arbitrary server paths (path traversal / local file read / arbitrary directory execution risk).
   - `ScanTargetRequest.dry_run` defaults to `False` (and frontend switches live mode to `dry_run=false`).
6. **Dashboard mixes old runs into current drift (`frontend/app/page.tsx:193-199`)**: `driftedResources` flattens resources from ALL historical runs, so resolved or old sample runs pollute the current drift table.
7. **ESLint errors**: 19 errors and 11 warnings (`any` types, synchronous `setState` in `useEffect`, unused imports).
8. **Misleading README claims**: Claims `terraform plan` validation, live production deployment URLs belonging to another repo/server, and omits that `mock` / static fallback are simulated when CLI/keys are absent.

---

## 7. 15 Likely Viva Questions & Short Answers

1. **What problem does IaC Sentinal solve?**
   Out-of-band cloud drift—when someone edits AWS manually in the console so live infrastructure diverges from Terraform code in Git.
2. **Why not let the AI run `terraform apply` automatically?**
   LLMs can hallucinate or misjudge blast radius. Our rule is: *the LLM proposes, Terraform validates, GitHub reviews, and a human approves*.
3. **What do `before` and `after` mean in `terraform show -json`?**
   `change.before` is the prior/live cloud state after refresh (`actual`); `change.after` is the planned desired state defined by Terraform (`desired`).
4. **How does risk scoring work?**
   Deterministically in `src/drift_detector.py` (never delegated to the LLM): `delete`/`replace` → `CRITICAL`; IAM/SG/RDS/KMS → `HIGH`; tags/metadata only → `LOW`; other attributes → `MEDIUM`.
5. **How do you prevent duplicate PR spam?**
   Every `DriftReport` computes a deterministic 16-char SHA-256 fingerprint of sorted addresses, actions, and diffs. Before opening a PR, `GitHubManager` checks open PR bodies for `[<fingerprint>]`.
6. **What happens when a plan deletes or replaces a resource?**
   It is classified `CRITICAL`, the validator guardrail sets `unexpected_destroy=True`, PR creation is blocked, and the run ends as `QUARANTINED` for human review.
7. **What happens if the LLM fails or returns malformed JSON?**
   It never crashes silently or opens an empty PR—it returns `NEEDS_HUMAN_REVIEW` with `confidence=0.0` and the pipeline halts at human review instead of reporting `SUCCESS`.
8. **Does the LLM get AWS credentials?**
   No. The LLM only receives the sanitized drift summary JSON and relevant `.tf` text.
9. **How does sandbox isolation work?**
   `PatchGenerator` copies `.tf` files into a temporary directory, strips `../` path escapes by resolving absolute paths inside the sandbox boundary, validates there, and cleans up in `finally`.
10. **What if the Terraform CLI or AWS providers aren't installed?**
    The validator transparently falls back to static HCL checks (brace/quote balance and top-level block keywords) and clearly labels `plan_pass` as **Not run** and validation mode as **Static fallback**—never faking a CLI pass.
11. **Why SQLite with WAL mode?**
    Zero external database dependency for local/single-node deployment, plus WAL mode allows concurrent reads while background pipeline stages write progress updates.
12. **Why combine WebSockets with polling fallback?**
    WebSockets stream real-time stage updates on persistent servers (local/EC2), while polling ensures serverless or flaky connections still reach the final run state.
13. **What security controls protect write endpoints?**
    Optional admin key header (`X-Admin-Key`) for config updates and destructive/live actions, strict CORS origin allowlist, allowed-directory validation for `terraform_dir` and `plan_json_path`, and `dry_run=True` by default everywhere.
14. **How are secrets handled in the UI?**
    `GET /api/config` returns only boolean flags (`has_github_token`, `has_gemini_key`, `has_openai_key`). The UI displays only "Configured" or "Not set" and never sends raw keys back.
15. **What is the difference between `src/main.py` and `api/main.py`?**
    `src/main.py` is the standalone CLI orchestrator (ideal for CI/CD like GitHub Actions); `api/main.py` wraps the same 6-stage engine in FastAPI + WebSockets + SQLite for the web UI.
