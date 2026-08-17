"""
Step 4: Output - The 'Diagnostic Card'
Uses the Rich library to render:
1. Summary Box with Root Cause (max 2 sentences).
2. Severity Table listing the top 3 error snippets (Severity, Snippet, Location).
3. Suggested Fix box with a single copy-pasteable shell command.
"""

import re
from typing import Optional, Any
from logdoc.analyzer import DiagnosticReport

MEMORY_HEAP_REGEX = re.compile(
    r"(OutOfMemory(?:Error)?|java\.lang\.OutOfMemoryError|OOMKilled|OOM[- ]killer|\bOOM\b|JavaScript heap out of memory|heap out of memory|Java heap space|\bheap\s+(?:space|limit|exhausted|overflow|corruption|memory)\b|\b(?:out\s+of\s+memory)\b|\b(?:cgroup\s+(?:out\s+of\s+memory|memory\s+limit|OOM))\b|\b(?:SIGKILL\s+137|exit\s+code\s+137)\b|\b(?:memory\s+allocation\s+(?:failed|error))\b|\b(?:cannot\s+allocate\s+memory|failed\s+to\s+allocate\s+memory)\b|\b(?:std::bad_alloc|MemoryError|ENOMEM)\b)",
    re.IGNORECASE,
)


def _highlight_rich_text(text: str) -> Any:
    from rich.text import Text
    t = Text()
    pos = 0
    for match in MEMORY_HEAP_REGEX.finditer(text):
        start, end = match.span()
        if start > pos:
            t.append(text[pos:start])
        t.append(text[start:end], style="bold red")
        pos = end
    if pos < len(text):
        t.append(text[pos:])
    return t


def render_diagnostic_card(report: DiagnosticReport, console: Optional[Any] = None) -> None:
    """
    Print the Diagnostic Card using Rich panels and tables with bold red memory error highlights.
    """
    try:
        from rich.console import Console
        from rich.panel import Panel
        from rich.table import Table
        from rich.text import Text
        from rich import box

        c = console or Console()

        c.print()
        
        # 1. Summary Box (Root Cause max 2 sentences)
        summary_text = _highlight_rich_text(report.root_cause)
        summary_panel = Panel(
            summary_text,
            title="[bold yellow]🩺 ROOT CAUSE SUMMARY[/bold yellow]",
            subtitle="[dim]LogDoc AI Correlation[/dim]",
            border_style="yellow",
            padding=(1, 2),
            box=box.ROUNDED
        )
        c.print(summary_panel)
        c.print()

        # 2. Severity Table (Top 3 error snippets)
        table = Table(
            title="[bold cyan]⚡ TOP IMPACT ERROR SNIPPETS[/bold cyan]",
            title_justify="left",
            box=box.HEAVY_EDGE,
            border_style="cyan",
            header_style="bold magenta",
            expand=True
        )
        table.add_column("SEVERITY", style="bold", width=12)
        table.add_column("ERROR SNIPPET / CONTEXT", style="white", ratio=3)
        table.add_column("LOCATION / MODULE", style="dim cyan", ratio=1)

        for err in report.error_snippets[:3]:
            sev = err.severity.upper()
            if "CRIT" in sev:
                sev_styled = f"[bold red on black] 🚨 {sev} [/]"
            elif "HIGH" in sev:
                sev_styled = f"[bold red] ⚠️  {sev} [/]"
            else:
                sev_styled = f"[bold yellow] ℹ️  {sev} [/]"

            table.add_row(
                sev_styled,
                _highlight_rich_text(err.snippet),
                _highlight_rich_text(err.location)
            )

        c.print(table)
        c.print()

        # 3. Suggested Fix Box (Single copy-pasteable shell command)
        fix_text = _highlight_rich_text(f"$ {report.suggested_fix}")
        fix_panel = Panel(
            fix_text,
            title="[bold green]🛠️  SUGGESTED FIX (COPY & RUN)[/bold green]",
            subtitle="[dim]Single Command Resolution[/dim]",
            border_style="green",
            padding=(1, 2),
            box=box.ROUNDED
        )
        c.print(fix_panel)
        c.print()

    except ImportError:
        # Fallback if Rich is not installed
        _render_plain_ansi_card(report)


def _render_plain_ansi_card(report: DiagnosticReport) -> None:
    print("\n" + "=" * 76)
    print(" 🩺 LOGDOC ROOT CAUSE SUMMARY")
    print("=" * 76)
    print(f" {report.root_cause}\n")
    
    print("-" * 76)
    print(f" {'SEVERITY':<10} | {'ERROR SNIPPET':<45} | {'LOCATION':<15}")
    print("-" * 76)
    for err in report.error_snippets[:3]:
        print(f" {err.severity:<10} | {err.snippet[:45]:<45} | {err.location[:15]:<15}")
    print("-" * 76 + "\n")

    print("=" * 76)
    print(f" 🛠️  SUGGESTED FIX:  $ {report.suggested_fix}")
    print("=" * 76 + "\n")
