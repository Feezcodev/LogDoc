"""
LogDoc Typer CLI Entrypoint
Usage:
    logdoc analyze /path/to/log.txt
    cat error.log | logdoc analyze
    cat silent.log | logdoc analyze --silent-fail
    logdoc analyze app.log --model gemini/gemini-3.7-flash
"""

import io
import json
import os
import sys
from typing import Optional

try:
    import typer
    from rich.console import Console
    from rich.progress import Progress, SpinnerColumn, TextColumn
except ImportError:
    typer = None
    Console = None

from logdoc.analyzer import run_ai_diagnostic
from logdoc.extractor import LogStreamExtractor
from logdoc.formatter import render_diagnostic_card


def create_cli():
    if typer is None:
        return None

    app = typer.Typer(
        name="logdoc",
        help="LogDoc - Memory-Efficient DevOps Log Diagnostic CLI powered by LiteLLM & Gemini",
        add_completion=False,
    )

    console = Console()

    @app.command(name="analyze")
    def analyze(
        log_file: Optional[str] = typer.Argument(
            None,
            help="Path to the log file. If omitted, LogDoc reads from stdin.",
        ),
        silent_fail: bool = typer.Option(
            False,
            "--silent-fail",
            "-s",
            help="Rule 2: Force Silent Exit analysis using only the Tail if no regex errors found.",
        ),
        model: str = typer.Option(
            "gemini-3.7-flash",
            "--model",
            "-m",
            help="LLM model identifier for LiteLLM (e.g., gemini-3.7-flash, gpt-4o).",
        ),
        json_output: bool = typer.Option(
            False,
            "--json",
            "-j",
            help="Output structured JSON instead of Rich Diagnostic Card.",
        ),
        inspect: bool = typer.Option(
            False,
            "--inspect",
            help="Print extracted Head/Heart/Tail features and redaction stats.",
        ),
        require_timestamps: bool = typer.Option(
            True,
            "--require-timestamps/--no-timestamp-check",
            help="Validation Guard: Check for timestamps before running analysis to prevent engine crashes on non-log data.",
        ),
    ):
        """
        Stream, scrub, extract, and analyze a DevOps log.
        """
        # 1. Determine input stream (File path or stdin)
        if log_file:
            if not os.path.exists(log_file):
                console.print(f"[bold red]Error:[/] File '{log_file}' not found.", file=sys.stderr)
                raise typer.Exit(code=1)
            file_stream = open(log_file, "r", encoding="utf-8", errors="replace")
        else:
            if sys.stdin.isatty():
                console.print(
                    "[bold yellow]LogDoc:[/] Waiting for input via stdin or specify a file path...\n"
                    "[dim]Example: cat my_app.log | logdoc analyze[/dim]",
                    file=sys.stderr,
                )
            file_stream = sys.stdin

        # 2. Process stream with collections.deque(maxlen=100)
        extractor = LogStreamExtractor(max_head=50, tail_deque_len=100)
        
        with Progress(
            SpinnerColumn(),
            TextColumn("[progress.description]{task.description}"),
            transient=True,
            console=console
        ) as progress:
            task = progress.add_task("[cyan]Streaming and sanitizing log...", total=None)
            try:
                extraction = extractor.process_stream(file_stream)
            finally:
                if log_file and hasattr(file_stream, "close"):
                    file_stream.close()

            # Timestamp validation rule
            if require_timestamps and extraction.timestamps_found_count == 0:
                progress.stop()
                console.print(
                    "\n[bold red]Validation Rule Failed:[/] No recognizable log timestamps were detected in the input stream.\n"
                    "[yellow]LogDoc requires timestamped log entries to establish time-series boundaries and prevent engine crashes.[/yellow]\n"
                    "[dim]To bypass this rule and analyze raw text without timestamps, use: [bold white]--no-timestamp-check[/bold white][/dim]\n",
                    file=sys.stderr,
                )
                raise typer.Exit(code=1)

            progress.update(task, description="[magenta]Running AI root cause correlation...")
            report = run_ai_diagnostic(extraction, silent_fail=silent_fail, model=model)

        # 3. Output
        if json_output:
            out_dict = {
                "root_cause": report.root_cause,
                "error_snippets": [s.model_dump() for s in report.error_snippets],
                "suggested_fix": report.suggested_fix,
                "correlation_notes": report.correlation_notes,
                "stats": {
                    "total_lines_streamed": extraction.total_lines_streamed,
                    "head_lines": len(extraction.head),
                    "heart_clusters": len(extraction.heart_clusters),
                    "tail_lines": len(extraction.tail),
                    "redactions": extraction.total_redactions,
                    "has_errors": extraction.has_errors,
                },
            }
            print(json.dumps(out_dict, indent=2))
        else:
            if inspect:
                console.print(f"\n[bold green]Pipeline Telemetry:[/] Streamed {extraction.total_lines_streamed} lines.")
                console.print(f"Redacted Secrets: {dict(extraction.total_redactions)}")
                console.print(f"Heart Clusters: {len(extraction.heart_clusters)}")
            render_diagnostic_card(report, console=console)

    @app.command(name="version")
    def version():
        """Show LogDoc version."""
        console.print("[bold cyan]LogDoc[/bold cyan] v1.0.0 — DevOps Log Diagnostic Engine")

    return app


def main():
    app = create_cli()
    if app:
        app()
    else:
        # Fallback argparse
        from logdoc.standalone_runner import run_argparse_cli
        run_argparse_cli()


if __name__ == "__main__":
    main()
