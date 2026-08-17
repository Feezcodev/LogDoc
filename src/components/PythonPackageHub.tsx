import React, { useState } from "react";
import { Terminal, Copy, Check, FileCode, Package, Layers, ShieldCheck, Download } from "lucide-react";

export const PythonPackageHub: React.FC = () => {
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const [activeCodeTab, setActiveCodeTab] = useState<"extractor" | "sanitizer" | "analyzer" | "formatter" | "cli">("extractor");

  const copyText = (text: string, sectionId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(sectionId);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  const codeSnippets = {
    extractor: `"""
logdoc/extractor.py: Memory-Efficient Streaming Feature Extraction
Uses collections.deque(maxlen=100) to keep memory O(1) across gigabyte logs.
"""
from collections import deque
import re
from typing import Iterator, List
from logdoc.sanitizer import sanitize_line

class LogStreamExtractor:
    def __init__(self, max_head: int = 50, tail_deque_len: int = 100):
        self.max_head = max_head
        # The Tail: collections.deque(maxlen=100)
        self.tail_deque: deque[str] = deque(maxlen=tail_deque_len)
        self.head_lines: List[str] = []
        self.pre_error_buffer: deque = deque(maxlen=10)
        self.raw_clusters = []
        self.cluster_line_store = {}
        self.line_counter = 0

    def process_stream(self, line_iterator: Iterator[str]):
        for raw_line in line_iterator:
            sanitized_line, redactions = sanitize_line(raw_line)
            if not sanitized_line:
                continue

            idx = self.line_counter
            self.line_counter += 1

            # Head: First 50 lines
            if idx < self.max_head:
                self.head_lines.append(sanitized_line)

            # Tail: collections.deque(maxlen=100)
            self.tail_deque.append(sanitized_line)

            # Heart: -10 lines before and +5 after ERROR / FAIL / Exit Code
            if re.search(r"\\b(?:ERROR|FAIL|FAILED|FATAL|Exit Code)\\b", sanitized_line, re.I):
                start = max(0, idx - 10)
                end = idx + 5
                for pre_i, pre_l in self.pre_error_buffer:
                    self.cluster_line_store[pre_i] = pre_l
                self.cluster_line_store[idx] = sanitized_line
                self.raw_clusters.append((idx, start, end, sanitized_line))

            self.pre_error_buffer.append((idx, sanitized_line))

        # CAP: Keep first 5 and last 5 clusters to protect LLM token limit
        return self._build_result()`,

    sanitizer: `"""
logdoc/sanitizer.py: Step 1 Scrub & Sanitize
Strips timestamps, progress bars, and redacts secrets to [REDACTED].
"""
import re

TIMESTAMP_REGEX = re.compile(
    r"(?:\\d{4}-\\d{2}-\\d{2}[T\\s]\\d{2}:\\d{2}:\\d{2})"
    r"|(?:[A-Z][a-z]{2}\\s+\\d{1,2}\\s+\\d{2}:\\d{2}:\\d{2})"
    r"|(?:\\[\\d{2}/[A-Z][a-z]{2}/\\d{4}:\\d{2}:\\d{2}:\\d{2}\\s+[+-]\\d{4}\\])"
)

PROGRESS_BAR_REGEX = re.compile(
    r"(?:\\[[=\\-#\\s>]+\\]\\s*\\d+%?)"
    r"|(?:\\d+%\\s*\\[[=\\-#\\s>]+\\])"
    r"|(?:[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏].*?(?:\\r|\\n|$))"
)

SECRET_PATTERNS = [
    ("UUID", re.compile(r"\\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\\b")),
    ("Internal_IP", re.compile(r"\\b(?:10\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}|172\\.(?:1[6-9]|2\\d|3[0-1])\\.\\d{1,3}\\.\\d{1,3}|192\\.168\\.\\d{1,3}\\.\\d{1,3}|127\\.0\\.0\\.1)\\b")),
    ("AWS_Key", re.compile(r"\\b(?:AKIA|ASIA|ABIA)[A-Z0-9]{16}\\b")),
    ("API_Key", re.compile(r"(?:bearer\\s+[a-zA-Z0-9_\\-\\.]{20,}|(?:api_key|secret|password|token)\\s*[:=]\\s*['\\\"]?[a-zA-Z0-9_\\-\\.]{8,}['\\\"]?)", re.I)),
]

def sanitize_line(line: str):
    cleaned = PROGRESS_BAR_REGEX.sub("", line)
    cleaned = TIMESTAMP_REGEX.sub("", cleaned)
    for name, pattern in SECRET_PATTERNS:
        cleaned = pattern.sub("[REDACTED]", cleaned)
    return cleaned.strip()`,

    analyzer: `"""
logdoc/analyzer.py: Step 3 Logic Guards & LiteLLM Integration
Enforces Rule 1 (State Context), Rule 2 (Fallback Silent Exit), and Rule 3 (Correlation).
"""
import litellm

def run_ai_diagnostic(extraction, silent_fail=False, model="gemini/gemini-3.7-flash"):
    # Rule 2: Silent Exit Fallback
    if silent_fail and not extraction.has_errors:
        prompt = f"RULE 2 SILENT EXIT:\\nAnalyze ONLY Tail:\\n" + "\\n".join(extraction.tail)
    else:
        # Rule 1 & Rule 3
        prompt = f"""LOGIC GUARDS:
Rule 1 (State): Head environment startup context.
Rule 3 (Correlation): Determine if multiple errors are symptoms of ONE single root cause. Prioritize root cause over symptoms.

=== HEAD ===
{"\\n".join(extraction.head)}

=== HEART (Error Clusters) ===
{extraction.heart_clusters}

=== TAIL (Deque 100) ===
{"\\n".join(extraction.tail)}"""

    response = litellm.completion(
        model=model,
        messages=[
            {"role": "system", "content": "You are LogDoc DevOps AI. Output JSON DiagnosticReport with: root_cause (max 2 sentences), top 3 error_snippets, and suggested_fix (single command)."},
            {"role": "user", "content": prompt}
        ],
        response_format={"type": "json_object"}
    )
    return response`,

    formatter: `"""
logdoc/formatter.py: Step 4 Output - The 'Diagnostic Card'
Uses the Rich library to print:
1. Summary Box with Root Cause (max 2 sentences).
2. Severity Table listing top 3 error snippets.
3. Suggested Fix box with a single, copy-pasteable shell command.
"""
from rich.console import Console
from rich.panel import Panel
from rich.table import Table
from rich.text import Text
from rich import box

def render_diagnostic_card(report):
    console = Console()

    # 1. Summary Box (Max 2 sentences)
    console.print(Panel(
        Text(report.root_cause, style="bold white"),
        title="[bold yellow]🩺 ROOT CAUSE SUMMARY[/bold yellow]",
        border_style="yellow",
        box=box.ROUNDED
    ))

    # 2. Severity Table (Top 3 error snippets)
    table = Table(
        title="[bold cyan]⚡ TOP IMPACT ERROR SNIPPETS[/bold cyan]",
        box=box.HEAVY_EDGE,
        border_style="cyan"
    )
    table.add_column("SEVERITY", style="bold")
    table.add_column("ERROR SNIPPET / CONTEXT")
    table.add_column("LOCATION")
    for err in report.error_snippets[:3]:
        table.add_row(f"[bold red]{err.severity}[/]", err.snippet, err.location)
    console.print(table)

    # 3. Suggested Fix (Single copy-pasteable command)
    console.print(Panel(
        Text(f"$ {report.suggested_fix}", style="bold bright_green"),
        title="[bold green]🛠️  SUGGESTED FIX (COPY & RUN)[/bold green]",
        border_style="green",
        box=box.ROUNDED
    ))`,

    cli: `"""
logdoc/cli.py: Typer CLI
Accepts input via file path or stdin, runs streaming pipeline, prints Diagnostic Card.
"""
import sys
import typer
from logdoc.extractor import LogStreamExtractor
from logdoc.analyzer import run_ai_diagnostic
from logdoc.formatter import render_diagnostic_card

app = typer.Typer(name="logdoc")

@app.command()
def analyze(
    log_file: str = typer.Argument(None, help="Log file path (reads from stdin if omitted)"),
    silent_fail: bool = typer.Option(False, "--silent-fail", "-s", help="Rule 2: Silent Exit analysis"),
    model: str = typer.Option("gemini-3.7-flash", "--model", "-m"),
):
    stream = open(log_file, "r") if log_file else sys.stdin
    extractor = LogStreamExtractor(max_head=50, tail_deque_len=100)
    extraction = extractor.process_stream(stream)
    report = run_ai_diagnostic(extraction, silent_fail=silent_fail, model=model)
    render_diagnostic_card(report)

if __name__ == "__main__":
    app()`
  };

  return (
    <div className="space-y-6">
      {/* Installation & Quick Start Banner */}
      <div className="rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/30 via-slate-900 to-slate-950 p-6 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <Package className="w-5 h-5 text-emerald-400" />
              <h3 className="text-base font-bold text-white font-mono">Python Package: logdoc</h3>
            </div>
            <p className="text-xs text-slate-400 max-w-xl">
              LogDoc is built with <strong>Python 3.10+</strong>, <strong>Typer</strong>, <strong>Rich</strong>, and <strong>LiteLLM</strong>. It runs both as a standalone CLI tool in CI/CD pipelines and as a Python library.
            </p>
          </div>

          <div className="shrink-0 flex items-center space-x-2">
            <button
              onClick={() => copyText("pip install typer rich litellm pydantic\npip install -e .", "install")}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-semibold flex items-center space-x-1.5 transition-colors shadow-md cursor-pointer"
            >
              {copiedSection === "install" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>Copy Install Command</span>
            </button>
          </div>
        </div>

        {/* Command Examples */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-1">
            <span className="text-[11px] font-mono text-slate-400">1. Analyze File Path</span>
            <div className="flex items-center justify-between font-mono text-xs text-emerald-300">
              <code>$ logdoc analyze /var/log/app.log</code>
              <button
                onClick={() => copyText("logdoc analyze /var/log/app.log", "cmd1")}
                className="text-slate-500 hover:text-slate-300"
              >
                {copiedSection === "cmd1" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>

          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-1">
            <span className="text-[11px] font-mono text-slate-400">2. Stdin Pipe (CI / K8s)</span>
            <div className="flex items-center justify-between font-mono text-xs text-emerald-300">
              <code>$ kubectl logs pod | logdoc analyze</code>
              <button
                onClick={() => copyText("kubectl logs my-pod | logdoc analyze", "cmd2")}
                className="text-slate-500 hover:text-slate-300"
              >
                {copiedSection === "cmd2" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>

          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-1">
            <span className="text-[11px] font-mono text-slate-400">3. Rule 2 Silent Exit Mode</span>
            <div className="flex items-center justify-between font-mono text-xs text-emerald-300">
              <code>$ cat worker.log | logdoc analyze -s</code>
              <button
                onClick={() => copyText("cat worker.log | logdoc analyze --silent-fail", "cmd3")}
                className="text-slate-500 hover:text-slate-300"
              >
                {copiedSection === "cmd3" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Code Browser */}
      <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden shadow-2xl">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <FileCode className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-mono font-bold text-slate-200">LogDoc Python Source Architecture</span>
          </div>

          <div className="flex items-center space-x-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
            {(["extractor", "sanitizer", "analyzer", "formatter", "cli"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveCodeTab(tab)}
                className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                  activeCodeTab === tab
                    ? "bg-slate-800 text-emerald-400 font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab}.py
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 sm:p-6 overflow-x-auto max-h-[500px] text-xs font-mono text-slate-300 leading-relaxed bg-slate-950">
          <pre>{codeSnippets[activeCodeTab]}</pre>
        </div>
      </div>
    </div>
  );
};
