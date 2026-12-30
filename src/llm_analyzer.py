"""
LLM Analyzer module for MERIDIAN.
Generates human-readable drift explanations, root-cause hypotheses, and candidate patches.
Supports Google Gemini, OpenAI, and a deterministic Mock engine for testing.
"""
from __future__ import annotations
import json
import re
from pathlib import Path
from typing import Any, Dict, Optional
from src.config import Config
from src.drift_model import (
    DriftReport,
    LLMProposalStatus,
    LLMRemediationProposal,
    RiskLevel,
)
from src.exceptions import LLMAnalysisError
from src.audit_logger import audit_logger


class LLMAnalyzer:
    """Invokes LLM to explain drift and propose candidate Terraform remediation patches."""

    def __init__(
        self,
        provider: Optional[str] = None,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        prompt_template_path: Optional[Path] = None,
    ):
        self.provider = (provider or Config.LLM_PROVIDER).lower()
        self.api_key = api_key or (Config.GEMINI_API_KEY if self.provider == "gemini" else Config.OPENAI_API_KEY)
        self.model = model or Config.LLM_MODEL
        self.prompt_template_path = prompt_template_path or (Config.PROMPTS_DIR / "drift_remediation.txt")
        self._prompt_template = self._load_prompt_template()

    def _load_prompt_template(self) -> str:
        """Load prompt template from file or fallback to embedded prompt."""
        if self.prompt_template_path.exists():
            return self.prompt_template_path.read_text(encoding="utf-8")
        return (
            "You are MERIDIAN IaC Assistant. Given the drift report and relevant Terraform config, "
            "explain the drift and propose a minimal remediation patch conforming to the JSON schema."
        )

    def analyze_drift(self, report: DriftReport, relevant_terraform_code: str = "") -> LLMRemediationProposal:
        """
        Analyze a DriftReport and produce a validated LLMRemediationProposal.
        """
        if not report.has_drift or not report.resources:
            return LLMRemediationProposal(
                status=LLMProposalStatus.INSUFFICIENT_CONTEXT,
                summary="No infrastructure drift detected in the provided report.",
                root_cause_hypothesis="Cloud infrastructure is aligned with Terraform desired state.",
                risk=RiskLevel.LOW,
                recommended_action="No remediation needed.",
                files_to_modify=[],
                patch="",
                confidence=1.0,
                requires_human_review=False,
            )

        # Build prompt payload
        user_message = self._build_prompt_payload(report, relevant_terraform_code)

        raw_response = ""
        try:
            if self.provider == "mock" or not self.api_key:
                raw_response = self._generate_mock_response(report, relevant_terraform_code)
            elif self.provider == "gemini":
                raw_response = self._call_gemini(user_message)
            elif self.provider == "openai":
                raw_response = self._call_openai(user_message)
            else:
                raise LLMAnalysisError(f"Unsupported LLM provider: {self.provider}")

            # Parse and validate against Pydantic schema
            proposal = self._parse_and_validate_response(raw_response)

            audit_logger.log_event("LLM_ANALYSIS_COMPLETED", {
                "status": proposal.status.value,
                "risk": proposal.risk.value,
                "confidence": proposal.confidence,
                "summary": proposal.summary,
            })

            return proposal

        except Exception as e:
            audit_logger.log_event("LLM_ANALYSIS_FAILED", {
                "error": str(e),
                "provider": self.provider,
            }, level="ERROR")
            # Fallback safe response so pipeline doesn't crash silently
            return LLMRemediationProposal(
                status=LLMProposalStatus.NEEDS_HUMAN_REVIEW,
                summary=f"Automated AI analysis encountered an issue: {str(e)}",
                root_cause_hypothesis="Drift detected but automated reasoning requires manual human triage.",
                risk=report.overall_risk,
                recommended_action="Manually inspect the Terraform plan and apply necessary corrections.",
                files_to_modify=["terraform/main.tf"],
                patch="",
                confidence=0.0,
                requires_human_review=True,
            )

    def _build_prompt_payload(self, report: DriftReport, relevant_terraform_code: str) -> str:
        """Construct user message combining drift details and existing HCL."""
        drift_summary = []
        for r in report.resources:
            drift_summary.append({
                "resource": r.address,
                "type": r.resource_type,
                "actions": r.actions,
                "risk": r.risk.value,
                "differences": [{"attribute": d.attribute, "desired": d.desired, "actual": d.actual} for d in r.differences]
            })

        return (
            f"{self._prompt_template}\n\n"
            f"=== DETECTED DRIFT REPORT ===\n"
            f"{json.dumps(drift_summary, indent=2)}\n\n"
            f"=== CURRENT TERRAFORM CODE ===\n"
            f"{relevant_terraform_code or '# No local terraform code provided'}\n\n"
            f"Generate strictly the JSON response conforming to the schema:"
        )

    def _call_gemini(self, prompt: str) -> str:
        """Call Google Gemini API."""
        try:
            from google import genai
            client = genai.Client(api_key=self.api_key)
            response = client.models.generate_content(
                model=self.model,
                contents=prompt,
            )
            return response.text or ""
        except Exception as e:
            raise LLMAnalysisError(f"Gemini API request failed: {e}")

    def _call_openai(self, prompt: str) -> str:
        """Call OpenAI API."""
        try:
            from openai import OpenAI
            client = OpenAI(api_key=self.api_key)
            response = client.chat.completions.create(
                model=self.model if "gpt" in self.model else "gpt-4o-mini",
                messages=[
                    {"role": "system", "content": self._prompt_template},
                    {"role": "user", "content": prompt}
                ],
                temperature=Config.LLM_TEMPERATURE,
            )
            return response.choices[0].message.content or ""
        except Exception as e:
            raise LLMAnalysisError(f"OpenAI API request failed: {e}")

    def _format_hcl_value(self, value: Any) -> str:
        """Format a Python value as an HCL-friendly literal."""
        if value is None:
            return "null"
        if isinstance(value, bool):
            return "true" if value else "false"
        if isinstance(value, (int, float)):
            return str(value)
        if isinstance(value, str):
            escaped = value.replace("\\", "\\\\").replace('"', '\\"')
            return f'"{escaped}"'
        return json.dumps(value)

    def _build_dynamic_mock_patch(self, resources: list[Any]) -> str:
        """Build a unified diff dynamically from actual vs desired attribute differences."""
        hunks: list[str] = [
            "--- a/terraform/main.tf",
            "+++ b/terraform/main.tf",
        ]
        line_cursor = 1
        for res in resources:
            if not res.differences:
                continue
            diff_lines: list[str] = []
            for d in res.differences:
                attr_key = d.attribute.split(".")[-1]
                actual_val = self._format_hcl_value(d.actual)
                desired_val = self._format_hcl_value(d.desired)
                diff_lines.append(f"-    {attr_key} = {actual_val}")
                diff_lines.append(f"+    {attr_key} = {desired_val}")
            count = max(1, len(res.differences))
            hunks.append(f"@@ -{line_cursor},{count} +{line_cursor},{count} @@ {res.address}")
            hunks.extend(diff_lines)
            line_cursor += count + 2

        if len(hunks) <= 2:
            return ""
        return "\n".join(hunks) + "\n"

    def _generate_mock_response(self, report: DriftReport, relevant_terraform_code: str) -> str:
        """Deterministic mock response generator for offline and CI testing."""
        if not report.resources:
            return json.dumps({
                "status": "INSUFFICIENT_CONTEXT",
                "summary": "No resource drift found.",
                "root_cause_hypothesis": "Infrastructure in sync.",
                "risk": "LOW",
                "recommended_action": "None",
                "files_to_modify": [],
                "patch": "",
                "confidence": 1.0,
                "requires_human_review": False
            })

        destructive = [
            r for r in report.resources
            if r.risk == RiskLevel.CRITICAL or "delete" in r.actions or "replace" in r.actions
        ]
        if destructive or report.overall_risk == RiskLevel.CRITICAL:
            addresses = ", ".join(r.address for r in (destructive or report.resources))
            return json.dumps({
                "status": "NEEDS_HUMAN_REVIEW",
                "summary": f"[Simulated] Destructive change detected on {addresses}.",
                "root_cause_hypothesis": "One or more resources were deleted or marked for destructive replacement in the live environment.",
                "risk": "CRITICAL",
                "recommended_action": "Manual review is strictly required before restoring or deleting infrastructure.",
                "files_to_modify": [],
                "patch": "",
                "confidence": 0.99,
                "requires_human_review": True
            })

        # Build summary and unified diff dynamically across ALL drifted resources
        resource_summaries = []
        for r in report.resources:
            if r.differences:
                diff_desc = ", ".join(
                    f"{d.attribute}: {self._format_hcl_value(d.actual)} -> {self._format_hcl_value(d.desired)}"
                    for d in r.differences
                )
            else:
                diff_desc = f"actions={','.join(r.actions)}"
            resource_summaries.append(f"{r.address} ({diff_desc})")

        diff_patch = self._build_dynamic_mock_patch(report.resources)
        has_high_risk = any(r.risk == RiskLevel.HIGH for r in report.resources)
        status = "NEEDS_HUMAN_REVIEW" if has_high_risk else "PROPOSED"

        return json.dumps({
            "status": status,
            "summary": f"[Simulated] Configuration drift detected on {len(report.resources)} resource(s): {'; '.join(resource_summaries)}.",
            "root_cause_hypothesis": "Live cloud configuration differs from Terraform desired state (likely modified outside Terraform).",
            "risk": report.overall_risk.value,
            "recommended_action": (
                f"High-risk resource drift requires human review before reconciling: {'; '.join(r.address for r in report.resources if r.risk == RiskLevel.HIGH)}."
                if has_high_risk
                else f"Review and restore Terraform desired state for {', '.join(r.address for r in report.resources)}."
            ),
            "files_to_modify": ["terraform/main.tf"] if diff_patch else [],
            "patch": diff_patch,
            "confidence": 0.95 if diff_patch else 0.5,
            "requires_human_review": True
        })

    def _parse_and_validate_response(self, raw_text: str) -> LLMRemediationProposal:
        """Extract and validate JSON matching the LLMRemediationProposal schema."""
        cleaned = raw_text.strip()
        # Strip markdown code fencing if returned by model
        if cleaned.startswith("```"):
            cleaned = re.sub(r"^```[a-zA-Z]*\n", "", cleaned)
            cleaned = re.sub(r"\n```$", "", cleaned)
            cleaned = cleaned.strip()

        # Find JSON object boundaries if preamble exists
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end != -1:
            cleaned = cleaned[start:end+1]

        try:
            data = json.loads(cleaned)
            return LLMRemediationProposal.model_validate(data)
        except Exception as e:
            raise LLMAnalysisError(f"Failed to validate LLM response schema: {e}\nRaw: {raw_text[:200]}")
