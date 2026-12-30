"""
Unit tests for the LLM Analyzer module.
"""
from pathlib import Path
import pytest
from src.drift_detector import DriftDetector
from src.drift_model import LLMProposalStatus, RiskLevel
from src.llm_analyzer import LLMAnalyzer

FIXTURES_DIR = Path(__file__).parent / "fixtures"


def test_mock_llm_analysis_update_drift():
    plan_file = FIXTURES_DIR / "update_plan.json"
    report = DriftDetector.detect_drift(plan_file)

    analyzer = LLMAnalyzer(provider="mock")
    proposal = analyzer.analyze_drift(report)

    assert proposal.status == LLMProposalStatus.PROPOSED
    assert proposal.risk == RiskLevel.LOW
    assert proposal.confidence >= 0.90
    assert proposal.requires_human_review is True
    assert len(proposal.files_to_modify) > 0
    assert "Environment" in proposal.summary


def test_mock_llm_analysis_critical_drift():
    plan_file = FIXTURES_DIR / "delete_plan.json"
    report = DriftDetector.detect_drift(plan_file)

    analyzer = LLMAnalyzer(provider="mock")
    proposal = analyzer.analyze_drift(report)

    assert proposal.status == LLMProposalStatus.NEEDS_HUMAN_REVIEW
    assert proposal.risk == RiskLevel.CRITICAL
    assert proposal.requires_human_review is True


def test_mock_llm_analysis_no_drift():
    plan_file = FIXTURES_DIR / "no_drift_plan.json"
    report = DriftDetector.detect_drift(plan_file)

    analyzer = LLMAnalyzer(provider="mock")
    proposal = analyzer.analyze_drift(report)

    assert proposal.status == LLMProposalStatus.INSUFFICIENT_CONTEXT
    assert proposal.requires_human_review is False


def test_response_validation_with_markdown_fences():
    analyzer = LLMAnalyzer(provider="mock")
    raw_markdown_json = """```json
    {
      "status": "PROPOSED",
      "summary": "Fix tag drift.",
      "root_cause_hypothesis": "Manual change.",
      "risk": "LOW",
      "recommended_action": "Apply tag.",
      "files_to_modify": ["terraform/main.tf"],
      "patch": "Environment = \\"development\\"",
      "confidence": 0.98,
      "requires_human_review": true
    }
    ```"""
    parsed = analyzer._parse_and_validate_response(raw_markdown_json)
    assert parsed.status == LLMProposalStatus.PROPOSED
    assert parsed.confidence == 0.98


def test_mock_llm_builds_patch_from_actual_and_desired_values():
    custom_plan = {
        "format_version": "1.2",
        "terraform_version": "1.7.0",
        "resource_changes": [
            {
                "address": "aws_s3_bucket.logs",
                "mode": "managed",
                "type": "aws_s3_bucket",
                "name": "logs",
                "change": {
                    "actions": ["update"],
                    "before": {"tags": {"Owner": "alice", "Tier": "gold"}},
                    "after": {"tags": {"Owner": "platform", "Tier": "platinum"}},
                },
            }
        ],
    }
    report = DriftDetector.detect_drift(custom_plan)
    proposal = LLMAnalyzer(provider="mock").analyze_drift(report)

    assert proposal.status == LLMProposalStatus.PROPOSED
    assert "Environment" not in proposal.patch
    assert '-    Owner = "alice"' in proposal.patch
    assert '+    Owner = "platform"' in proposal.patch
    assert '-    Tier = "gold"' in proposal.patch
    assert '+    Tier = "platinum"' in proposal.patch
    assert "aws_s3_bucket.logs" in proposal.summary


def test_mock_llm_includes_all_resources_for_multiple_changes():
    plan_file = FIXTURES_DIR / "multiple_changes_plan.json"
    report = DriftDetector.detect_drift(plan_file)
    proposal = LLMAnalyzer(provider="mock").analyze_drift(report)

    assert proposal.risk == RiskLevel.HIGH
    assert proposal.status == LLMProposalStatus.NEEDS_HUMAN_REVIEW
    assert "aws_s3_bucket.meridian_demo" in proposal.summary
    assert "aws_security_group.allow_tls" in proposal.summary
    assert "ingress" in proposal.patch
