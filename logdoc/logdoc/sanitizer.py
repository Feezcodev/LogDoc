"""
Step 1: Scrub & Sanitize
- Strip timestamps and progress bars
- Redact potential secrets (UUIDs, API keys, internal IPs, AWS keys, JWTs) with [REDACTED]
"""

import re
from typing import Dict, Tuple

# Timestamp regex patterns: ISO8601, Syslog, Apache bracketed, Epoch
TIMESTAMP_REGEX = re.compile(
    r"(?:\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)"
    r"|(?:[A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})"
    r"|(?:\[\d{2}\/[A-Z][a-z]{2}\/\d{4}:\d{2}:\d{2}:\d{2}\s+[+-]\d{4}\])"
    r"|(?:\b\d{10,13}\b(?=\s|\]))"
)

# Progress bars regex patterns: [===>...], 35% [###...], spinners, download counters
PROGRESS_BAR_REGEX = re.compile(
    r"(?:\[[=\-#\s>]+\]\s*\d+%?)"
    r"|(?:\d+%\s*\[[=\-#\s>]+\])"
    r"|(?:[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏].*?(?:\r|\n|$))"
    r"|(?:\b\d+\/\d+\s+\[[=>\-\s]+\])"
)

# Secret redaction patterns
SECRET_PATTERNS = [
    ("UUID", re.compile(r"\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b")),
    ("Internal_IP", re.compile(r"\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|127\.0\.0\.1)\b")),
    ("AWS_Key", re.compile(r"\b(?:AKIA|ASIA|ABIA)[A-Z0-9]{16}\b")),
    ("API_Key_Token", re.compile(r"(?:bearer\s+[a-zA-Z0-9_\-\.]{20,}|(?:api_key|apikey|secret|password|auth_token|token|client_secret)\s*[:=]\s*['\"]?[a-zA-Z0-9_\-\.]{8,}['\"]?)", re.IGNORECASE)),
    ("JWT_Token", re.compile(r"\beyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\b")),
]


def has_valid_timestamps(text_or_lines: str) -> bool:
    """
    Check if the input log contains recognizable timestamps (ISO 8601, Syslog, Apache, or Epoch).
    Used as an input validation rule to prevent engine crashes on invalid pasted text.
    """
    if not text_or_lines or not text_or_lines.strip():
        return False
    return bool(TIMESTAMP_REGEX.search(text_or_lines))


def sanitize_line(line: str) -> Tuple[str, Dict[str, int]]:
    """
    Sanitize a single log line:
    1. Strip progress bars and timestamps.
    2. Redact sensitive patterns with [REDACTED].
    Returns (cleaned_line, redaction_counts_dict).
    """
    redaction_counts: Dict[str, int] = {}
    
    # 1. Strip progress bars
    cleaned = PROGRESS_BAR_REGEX.sub("", line)
    
    # 2. Strip timestamps
    cleaned = TIMESTAMP_REGEX.sub("", cleaned)
    
    # 3. Redact secrets
    for name, pattern in SECRET_PATTERNS:
        matches = pattern.findall(cleaned)
        if matches:
            redaction_counts[name] = redaction_counts.get(name, 0) + len(matches)
            cleaned = pattern.sub("[REDACTED]", cleaned)
            
    return cleaned.strip(), redaction_counts
