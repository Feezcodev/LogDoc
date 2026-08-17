"""
Standalone CLI Runner supporting pure Python 3.10+ stdlib with optional Typer/Rich/LiteLLM.
"""

import argparse
from collections import deque
import json
import os
import re
import sys
from typing import Dict, List, Tuple


def run_argparse_cli():
    parser = argparse.ArgumentParser(
        prog="logdoc",
        description="LogDoc: DevOps Log Analysis CLI (Memory-Efficient Streaming & AI Diagnostic Cards)"
    )
    subparsers = parser.add_subparsers(dest="command")

    analyze_parser = subparsers.add_parser("analyze", help="Analyze log from file or stdin")
    analyze_parser.add_argument("log_file", nargs="?", help="Path to log file (default: stdin)")
    analyze_parser.add_argument("-s", "--silent-fail", action="store_true", help="Rule 2: Silent Exit analysis")
    analyze_parser.add_argument("-m", "--model", default="gemini-3.7-flash", help="LLM model identifier")
    analyze_parser.add_argument("-j", "--json", action="store_true", help="Output JSON")

    version_parser = subparsers.add_parser("version", help="Show version")

    args = parser.parse_args()

    if args.command == "version":
        print("LogDoc v1.0.0 (Python 3.10+)")
        return

    if args.command == "analyze" or args.command is None:
        log_file = getattr(args, "log_file", None)
        silent_fail = getattr(args, "silent_fail", False)
        json_output = getattr(args, "json", False)

        if log_file:
            if not os.path.exists(log_file):
                print(f"Error: file '{log_file}' not found", file=sys.stderr)
                sys.exit(1)
            stream = open(log_file, "r", encoding="utf-8", errors="replace")
        else:
            stream = sys.stdin

        from logdoc.extractor import LogStreamExtractor
        from logdoc.analyzer import run_ai_diagnostic
        from logdoc.formatter import render_diagnostic_card

        extractor = LogStreamExtractor()
        try:
            extraction = extractor.process_stream(stream)
        finally:
            if log_file and hasattr(stream, "close"):
                stream.close()

        report = run_ai_diagnostic(extraction, silent_fail=silent_fail)
        if json_output:
            print(json.dumps({
                "root_cause": report.root_cause,
                "error_snippets": [s.__dict__ for s in report.error_snippets],
                "suggested_fix": report.suggested_fix
            }, indent=2))
        else:
            render_diagnostic_card(report)


if __name__ == "__main__":
    run_argparse_cli()
