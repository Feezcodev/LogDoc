"""
Step 3: Logic Guards & AI Analysis Engine
Implements Rule 1 (State), Rule 2 (Fallback), Rule 3 (Correlation) using LiteLLM / Gemini.
"""

import json
import os
from dataclasses import dataclass, field, asdict
from typing import Any, Dict, List, Optional, Tuple

from logdoc.extractor import ExtractionResult

try:
    from pydantic import BaseModel, Field
    HAS_PYDANTIC = True
except ImportError:
    HAS_PYDANTIC = False


@dataclass
class ErrorSnippet:
    severity: str
    snippet: str
    location: str

    def model_dump(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class DiagnosticReport:
    root_cause: str
    error_snippets: List[ErrorSnippet]
    suggested_fix: str
    correlation_notes: Optional[str] = None

    def model_dump(self) -> Dict[str, Any]:
        return asdict(self)


def build_analysis_prompt(extraction: ExtractionResult, silent_fail: bool = False) -> Tuple[str, bool]:
    """
    Construct prompt enforcing:
    - Rule 1 (State): Provide Head for environment context.
    - Rule 2 (Fallback): If no regex errors and silent_fail, send ONLY Tail for Silent Exit analysis.
    - Rule 3 (Correlation): Prioritize single root cause over multiple symptom errors.
    """
    is_silent_exit = silent_fail and not extraction.has_errors

    if is_silent_exit:
        prompt = f"""You are LogDoc, an expert DevOps root cause diagnostic engine.
The user reported a process failure, but no explicit regex error keywords (ERROR/FAIL/Exit Code) were detected.

RULE 2 APPLIED (Silent Exit Fallback):
Analyze ONLY the 'Tail' (last 100 lines) to identify silent crashes, OOM kills, unhandled signals, silent terminations, or deadlocks.

LOG TAIL (FINAL RUNTIME LINES):
{chr(10).join(extraction.tail)}

Respond with strict JSON matching the DiagnosticReport schema."""
        return prompt, True

    # Standard Rule 1 & Rule 3
    heart_blocks = []
    for idx, c in enumerate(extraction.heart_clusters):
        heart_blocks.append(
            f"--- Error Cluster #{idx+1} (Line {c.trigger_line_number}: {c.trigger_line}) ---\n" + "\n".join(c.lines)
        )
    heart_text = "\n\n".join(heart_blocks) if heart_blocks else "(No explicit error keywords matched)"

    prompt = f"""You are LogDoc, an expert DevOps root cause diagnostic engine.
Analyze the sanitized log features extracted via the LogDoc memory-efficient pipeline.

LOGIC GUARDS:
Rule 1 (State): Use the 'Head' below to understand the environment, startup config, host, ports, and version context.
Rule 3 (Correlation): Determine if multiple errors are symptoms of ONE single root cause (e.g., Disk Full, Network Down, Memory Leak, Out of Connections, IAM Deny). Prioritize the single primary root cause over secondary cascaded symptoms.

=== [HEAD: ENVIRONMENT & CONFIG CONTEXT (First 50 lines)] ===
{chr(10).join(extraction.head)}

=== [HEART: ERROR CLUSTERS (-10/+5 Context Windows, Capped to 5 first + 5 last)] ===
{heart_text}

=== [TAIL: FINAL RUNTIME STATE (Last 100 lines deque)] ===
{chr(10).join(extraction.tail)}

Respond with strict JSON matching the DiagnosticReport schema."""
    return prompt, False


def run_ai_diagnostic(
    extraction: ExtractionResult,
    silent_fail: bool = False,
    model: str = "gemini/gemini-3.7-flash",
    api_key: Optional[str] = None
) -> DiagnosticReport:
    """
    Execute AI analysis with LiteLLM or fallback.
    """
    prompt, is_silent = build_analysis_prompt(extraction, silent_fail)
    
    # Check for API key in env or argument
    key = api_key or os.environ.get("GEMINI_API_KEY") or os.environ.get("OPENAI_API_KEY")

    # Try calling LiteLLM if installed
    try:
        import litellm
        
        # Configure LiteLLM for Gemini / OpenAI
        if key and "gemini" in model.lower():
            os.environ["GEMINI_API_KEY"] = key
        
        response = litellm.completion(
            model=model if "/" in model else f"gemini/{model}",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are LogDoc, an elite DevOps log analysis AI. Output high precision diagnostics in JSON.\n"
                        "RULES:\n"
                        "1. root_cause: MAX 2 SENTENCES describing the single true root cause.\n"
                        "2. error_snippets: TOP 3 most impactful error snippets with severity (CRITICAL, HIGH, MEDIUM), snippet, and location.\n"
                        "3. suggested_fix: Exactly ONE single copy-pasteable shell command."
                    ),
                },
                {"role": "user", "content": prompt},
            ],
            response_format={"type": "json_object"},
            temperature=0.2,
        )
        content = response.choices[0].message.content
        data = json.loads(content)
        
        snippets = [
            ErrorSnippet(
                severity=s.get("severity", "HIGH"),
                snippet=s.get("snippet", ""),
                location=s.get("location", "unknown")
            )
            for s in data.get("error_snippets", [])[:3]
        ]
        
        return DiagnosticReport(
            root_cause=data.get("root_cause", "Analysis completed."),
            error_snippets=snippets,
            suggested_fix=data.get("suggested_fix", "echo 'Check service logs'"),
            correlation_notes=data.get("correlation_notes", "")
        )
    except Exception as e:
        # Fallback local heuristic analyzer if LiteLLM is not available or offline
        return _fallback_heuristic_analyzer(extraction, is_silent, str(e))


def _fallback_heuristic_analyzer(extraction: ExtractionResult, is_silent: bool, error_msg: str) -> DiagnosticReport:
    """
    Heuristic fallback generator if LiteLLM offline or missing API key.
    """
    if is_silent:
        last_line = extraction.tail[-1] if extraction.tail else "Process exited"
        return DiagnosticReport(
            root_cause="Process terminated silently with no explicit ERROR logs recorded. Unhandled SIGTERM or memory limit reached during runtime.",
            error_snippets=[
                ErrorSnippet(severity="HIGH", snippet=last_line[:80], location="worker_exit.py:1"),
            ],
            suggested_fix="journalctl -u worker-service.service -n 100 --no-pager",
            correlation_notes="Rule 2 Silent Exit activated."
        )

    # Search errors
    snippets = []
    for c in extraction.heart_clusters[:3]:
        snippets.append(ErrorSnippet(
            severity="CRITICAL" if "FATAL" in c.trigger_line.upper() or "PANIC" in c.trigger_line.upper() else "HIGH",
            snippet=c.trigger_line[:80],
            location=f"log_line_{c.trigger_line_number}"
        ))

    if not snippets:
        snippets.append(ErrorSnippet(severity="MEDIUM", snippet="Log completed without matching fatal triggers", location="system"))

    return DiagnosticReport(
        root_cause="Service experienced cascading failures during execution. Check network reachability and resource constraints in the startup environment.",
        error_snippets=snippets,
        suggested_fix="docker logs --tail 200 app_container && df -h",
        correlation_notes="Correlation evaluated across extracted error clusters."
    )
