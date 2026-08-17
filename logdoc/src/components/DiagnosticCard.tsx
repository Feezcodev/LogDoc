import React, { useState, useMemo } from "react";
import {
  Copy,
  Check,
  Terminal,
  AlertTriangle,
  AlertOctagon,
  Info,
  Sparkles,
  Wrench,
  ShieldAlert,
  Flame,
  ChevronDown,
  ChevronUp,
  Layers,
  Code2,
  Zap,
  Activity,
} from "lucide-react";
import { DiagnosticData, PipelineStats, ExtractedFeatures } from "../types";

// Regex capturing all memory allocation, heap errors, OOM, bad_alloc, and memory limit patterns
const MEMORY_HEAP_ERROR_REGEX = /(?:OutOfMemory(?:Error)?|java\.lang\.OutOfMemoryError|OOMKilled|OOM[- ]killer|\bOOM\b|JavaScript heap out of memory|heap out of memory|Java heap space|\bheap\s+(?:space|limit|exhausted|overflow|corruption|memory)\b|\b(?:out\s+of\s+memory)\b|\b(?:cgroup\s+(?:out\s+of\s+memory|memory\s+limit|OOM))\b|\b(?:SIGKILL\s+137|exit\s+code\s+137)\b|\b(?:memory\s+allocation\s+(?:failed|error|fault))\b|\b(?:cannot\s+allocate\s+memory|failed\s+to\s+allocate\s+memory)\b|\b(?:std::bad_alloc|MemoryError|ENOMEM)\b)/gi;

/**
 * Highlights any memory allocation or heap error phrases in bold red text.
 */
export const highlightMemoryAndHeapErrors = (text: string): React.ReactNode => {
  if (!text) return text;
  const parts = text.split(MEMORY_HEAP_ERROR_REGEX);
  const matches = text.match(MEMORY_HEAP_ERROR_REGEX);

  if (!matches || matches.length === 0) {
    return text;
  }

  return parts.reduce<React.ReactNode[]>((acc, part, index) => {
    if (part) acc.push(part);
    if (index < matches.length) {
      acc.push(
        <span
          key={`mem-err-${index}`}
          className="font-bold text-red-400 bg-red-950/80 border border-red-500/50 px-1.5 py-0.5 rounded shadow-sm inline-block"
        >
          {matches[index]}
        </span>
      );
    }
    return acc;
  }, []);
};

interface DiagnosticCardProps {
  diagnostic: DiagnosticData | null;
  ansiCard: string;
  pipelineStats: PipelineStats | null;
  extractedFeatures?: ExtractedFeatures | null;
  logText?: string;
  isAnalyzing: boolean;
}

export const DiagnosticCard: React.FC<DiagnosticCardProps> = ({
  diagnostic,
  ansiCard,
  pipelineStats,
  extractedFeatures,
  logText = "",
  isAnalyzing,
}) => {
  // Default to 'Incident Summary' mode for DevOps engineers upfront
  const [viewMode, setViewMode] = useState<"summary" | "breakdown" | "ansi">("summary");
  const [copiedFix, setCopiedFix] = useState(false);
  const [copiedAnsi, setCopiedAnsi] = useState(false);
  const [isStackExpanded, setIsStackExpanded] = useState(false);

  const handleCopyFix = () => {
    if (diagnostic?.suggestedFix) {
      navigator.clipboard.writeText(diagnostic.suggestedFix);
      setCopiedFix(true);
      setTimeout(() => setCopiedFix(false), 2000);
    }
  };

  const handleCopyAnsi = () => {
    if (ansiCard) {
      navigator.clipboard.writeText(ansiCard);
      setCopiedAnsi(true);
      setTimeout(() => setCopiedAnsi(false), 2000);
    }
  };

  // Derive Truncated Error Stack for Upfront Incident Summary View
  const errorStackLines = useMemo(() => {
    if (extractedFeatures && extractedFeatures.heartClusters.length > 0) {
      // Gather lines from heart clusters
      const clusterLines: Array<{ lineNum: number; text: string; isTrigger: boolean }> = [];
      extractedFeatures.heartClusters.forEach((cluster) => {
        cluster.lines.forEach((lineText, idx) => {
          const lineNum = cluster.startIndex + idx + 1;
          const isTrigger = lineNum === cluster.triggerLineNumber || /error|fatal|panic|oom|failed|exception/i.test(lineText);
          clusterLines.push({
            lineNum,
            text: lineText,
            isTrigger,
          });
        });
      });
      if (clusterLines.length > 0) {
        return clusterLines;
      }
    }

    // Fallback: extract from raw logText
    if (logText) {
      const rawLines = logText.split("\n");
      const matched: Array<{ lineNum: number; text: string; isTrigger: boolean }> = [];
      rawLines.forEach((text, index) => {
        if (/error|fatal|panic|oom|failed|exception|exit code|sigkill|crashloop/i.test(text)) {
          // Add context around error
          const start = Math.max(0, index - 1);
          const end = Math.min(rawLines.length - 1, index + 1);
          for (let i = start; i <= end; i++) {
            if (!matched.some((m) => m.lineNum === i + 1)) {
              matched.push({
                lineNum: i + 1,
                text: rawLines[i],
                isTrigger: i === index,
              });
            }
          }
        }
      });
      if (matched.length > 0) {
        return matched;
      }
    }

    // Fallback: use errorSnippets
    if (diagnostic && diagnostic.errorSnippets.length > 0) {
      return diagnostic.errorSnippets.map((snip, idx) => ({
        lineNum: idx + 1,
        text: `[${snip.severity}] ${snip.snippet} (${snip.location})`,
        isTrigger: true,
      }));
    }

    return [];
  }, [extractedFeatures, logText, diagnostic]);

  // Truncate to top 4-5 key frames for the default upfront summary
  const visibleStackLines = isStackExpanded ? errorStackLines : errorStackLines.slice(0, 5);

  if (isAnalyzing) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center flex flex-col items-center justify-center space-y-4 min-h-[380px]">
        <div className="relative">
          <div className="w-16 h-16 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin"></div>
          <Sparkles className="w-6 h-6 text-emerald-400 absolute inset-0 m-auto animate-pulse" />
        </div>
        <div className="space-y-1">
          <h4 className="text-base font-semibold text-white font-mono">Running LogDoc Analysis Pipeline...</h4>
          <p className="text-xs text-slate-400 max-w-md">
            Scrubbing timestamps & secrets • Extracting Head (50), Heart (-10/+5), & Tail deque • Correlating root causes
          </p>
        </div>
        <div className="flex items-center space-x-2 text-xs text-emerald-400 font-mono bg-emerald-950/60 px-3 py-1.5 rounded-full border border-emerald-500/30">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
          <span>LiteLLM / Gemini Engine Active</span>
        </div>
      </div>
    );
  }

  if (!diagnostic) {
    return (
      <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center flex flex-col items-center justify-center space-y-3 min-h-[380px]">
        <div className="w-12 h-12 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-slate-400">
          <Terminal className="w-6 h-6" />
        </div>
        <h4 className="text-sm font-semibold text-slate-300">Ready to Analyze</h4>
        <p className="text-xs text-slate-500 max-w-sm">
          Select an incident preset above or paste your raw logs to generate the LogDoc Diagnostic Card.
        </p>
      </div>
    );
  }

  const getSeverityBadge = (sev: string) => {
    const s = sev.toUpperCase();
    if (s.includes("CRIT")) {
      return (
        <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded bg-red-950/90 text-red-400 border border-red-500/40 text-xs font-mono font-bold">
          <AlertOctagon className="w-3.5 h-3.5 mr-1" />
          CRITICAL
        </span>
      );
    }
    if (s.includes("HIGH")) {
      return (
        <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded bg-amber-950/90 text-amber-400 border border-amber-500/40 text-xs font-mono font-bold">
          <AlertTriangle className="w-3.5 h-3.5 mr-1" />
          HIGH
        </span>
      );
    }
    return (
      <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded bg-blue-950/90 text-blue-400 border border-blue-500/40 text-xs font-mono font-bold">
        <Info className="w-3.5 h-3.5 mr-1" />
        MEDIUM
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Header & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 px-4 py-2.5 rounded-xl border border-slate-800">
        <div className="flex items-center space-x-2">
          <span className="text-xs font-mono font-semibold text-emerald-400 flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>Incident Diagnostic Active</span>
          </span>
          {pipelineStats?.isSilentExit && (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-purple-950 text-purple-400 border border-purple-500/30">
              Rule 2: Silent Exit
            </span>
          )}
          {pipelineStats?.tokenSavingsPercent ? (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-500/30 hidden sm:inline-block">
              {pipelineStats.tokenSavingsPercent}% token reduction
            </span>
          ) : null}
        </div>

        {/* 3-Way Mode Switcher: Incident Summary (Default), Detailed Breakdown, Rich Terminal */}
        <div className="flex items-center space-x-2">
          <div className="bg-slate-950 p-0.5 rounded-lg border border-slate-800 flex items-center">
            <button
              id="viewmode-summary"
              onClick={() => setViewMode("summary")}
              className={`px-3 py-1 rounded-md text-xs font-mono font-semibold transition-all flex items-center space-x-1.5 ${
                viewMode === "summary"
                  ? "bg-emerald-600 text-slate-950 shadow-md font-bold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="DevOps Incident Summary: Verdict, Fix & Truncated Stack"
            >
              <Zap className="w-3 h-3" />
              <span>Incident Summary</span>
            </button>
            <button
              id="viewmode-breakdown"
              onClick={() => setViewMode("breakdown")}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-all flex items-center space-x-1.5 ${
                viewMode === "breakdown"
                  ? "bg-slate-800 text-emerald-400 shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="Full Severity & Impact Breakdown Table"
            >
              <Layers className="w-3 h-3" />
              <span>Detailed Breakdown</span>
            </button>
            <button
              id="viewmode-ansi"
              onClick={() => setViewMode("ansi")}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-all flex items-center space-x-1.5 ${
                viewMode === "ansi"
                  ? "bg-slate-800 text-cyan-400 shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="Rich ANSI Terminal Output Card"
            >
              <Terminal className="w-3 h-3" />
              <span>Rich Terminal</span>
            </button>
          </div>
        </div>
      </div>

      {/* MODE 1: DEFAULT INCIDENT SUMMARY (Upfront Verdict, Fix Command, Truncated Stack) */}
      {viewMode === "summary" && (
        <div className="space-y-4" id="incident-summary-view">
          {/* Section 1: Critical Root-Cause Verdict Card */}
          <div className="rounded-xl border-2 border-red-500/50 bg-gradient-to-br from-red-950/30 via-slate-900 to-slate-950 p-5 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 px-3 py-1 bg-red-500/20 border-b border-l border-red-500/40 rounded-bl-lg flex items-center space-x-1">
              <Flame className="w-3 h-3 text-red-400" />
              <span className="text-[10px] font-mono uppercase tracking-wider text-red-400 font-bold">
                Critical Root-Cause Verdict
              </span>
            </div>

            <div className="flex items-start space-x-3.5">
              <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-500/50 flex items-center justify-center text-red-400 shrink-0 mt-0.5 shadow-inner">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="space-y-2 flex-1 pr-12 sm:pr-24">
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-mono font-bold tracking-wider uppercase text-red-400">
                    🩺 Root Cause Analysis (Plain English)
                  </span>
                  <span className="text-[10px] font-mono bg-red-950 text-red-300 px-2 py-0.5 rounded border border-red-500/30">
                    Primary Failure Factor
                  </span>
                </div>

                <div className="text-base sm:text-lg text-slate-100 font-semibold leading-relaxed font-sans">
                  {highlightMemoryAndHeapErrors(diagnostic.rootCause)}
                </div>

                {diagnostic.correlationInsight && (
                  <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs text-amber-200/90 font-mono flex items-start space-x-2">
                    <span className="font-bold text-amber-400 shrink-0">Correlation Note:</span>
                    <span>{highlightMemoryAndHeapErrors(diagnostic.correlationInsight)}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Section 2: Suggested Fix Command (Upfront Copy & Run) */}
          <div className="rounded-xl border-2 border-emerald-500/50 bg-gradient-to-br from-emerald-950/30 via-slate-900 to-slate-950 p-5 shadow-xl relative overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
              <div className="flex items-center space-x-2">
                <div className="w-7 h-7 rounded-md bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <Wrench className="w-4 h-4" />
                </div>
                <h4 className="text-xs font-mono font-bold tracking-wider uppercase text-emerald-400">
                  🛠️ Suggested Fix Command (1-Click Run / Copy)
                </h4>
              </div>
              <span className="text-[11px] font-mono text-slate-400">Copy-Pasteable Remediation CLI</span>
            </div>

            <div className="mt-2 bg-slate-950 rounded-lg border border-slate-800 p-3.5 flex items-center justify-between gap-3 group">
              <div className="flex items-center space-x-2.5 font-mono text-sm sm:text-base overflow-x-auto py-1 flex-1">
                <span className="text-emerald-400 font-bold select-none">$</span>
                <code className="text-emerald-300 font-semibold selection:bg-emerald-900 selection:text-white whitespace-nowrap">
                  {highlightMemoryAndHeapErrors(diagnostic.suggestedFix)}
                </code>
              </div>

              <button
                id="btn-copy-fix-summary"
                type="button"
                onClick={handleCopyFix}
                className="shrink-0 flex items-center space-x-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 text-xs font-mono font-bold transition-all shadow-md active:scale-95 cursor-pointer"
                title="Copy shell command"
              >
                {copiedFix ? (
                  <>
                    <Check className="w-4 h-4 text-slate-950" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-slate-950" />
                    <span>Copy Command</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Section 3: Truncated Error Stack (Upfront Tracing) */}
          <div className="rounded-xl border border-cyan-500/40 bg-slate-950 shadow-xl overflow-hidden font-mono">
            <div className="px-4 py-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Code2 className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                  ⚡ Truncated Error Stack & Crash Context
                </span>
                <span className="text-[11px] text-slate-400">
                  ({errorStackLines.length} key lines extracted)
                </span>
              </div>

              {errorStackLines.length > 5 && (
                <button
                  type="button"
                  onClick={() => setIsStackExpanded(!isStackExpanded)}
                  className="flex items-center space-x-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs transition-colors cursor-pointer"
                >
                  <span>{isStackExpanded ? "Collapse Truncation" : "Show Full Stack"}</span>
                  {isStackExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>

            {errorStackLines.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No stack trace lines found in current cluster.
              </div>
            ) : (
              <div className="divide-y divide-slate-900 bg-slate-950/90 overflow-x-auto text-xs">
                {visibleStackLines.map((item, idx) => (
                  <div
                    key={idx}
                    className={`flex items-start space-x-3 px-4 py-2 hover:bg-slate-900/60 transition-colors ${
                      item.isTrigger ? "bg-red-950/20 border-l-2 border-red-500" : ""
                    }`}
                  >
                    <span className="text-slate-500 text-[11px] select-none w-10 shrink-0 text-right">
                      {item.lineNum}
                    </span>
                    <span className="text-slate-300 break-all leading-relaxed flex-1">
                      {highlightMemoryAndHeapErrors(item.text)}
                    </span>
                    {item.isTrigger && (
                      <span className="text-[10px] font-bold text-red-400 bg-red-950/80 px-1.5 py-0.5 rounded border border-red-500/40 shrink-0">
                        TRIGGER
                      </span>
                    )}
                  </div>
                ))}

                {!isStackExpanded && errorStackLines.length > 5 && (
                  <div className="px-4 py-2 bg-slate-900/40 text-center text-[11px] text-slate-400 border-t border-slate-800/80">
                    <span>... [{errorStackLines.length - 5} additional stack frames truncated for brevity] • </span>
                    <button
                      type="button"
                      onClick={() => setIsStackExpanded(true)}
                      className="text-cyan-400 hover:underline font-semibold cursor-pointer"
                    >
                      Expand All
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 2: DETAILED BREAKDOWN VIEW */}
      {viewMode === "breakdown" && (
        <div className="space-y-4" id="detailed-breakdown-view">
          {/* Summary Box */}
          <div className="rounded-xl border-2 border-amber-500/40 bg-gradient-to-br from-amber-950/20 via-slate-900 to-slate-950 p-5 shadow-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 px-3 py-1 bg-amber-500/10 border-b border-l border-amber-500/30 rounded-bl-lg">
              <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400 font-bold">
                Summary Box (Max 2 Sentences)
              </span>
            </div>

            <div className="flex items-start space-x-3.5">
              <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 mt-0.5">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="space-y-1.5 flex-1 pr-6">
                <h4 className="text-xs font-mono font-bold tracking-wider uppercase text-amber-400">
                  🩺 Root Cause Summary
                </h4>
                <div className="text-sm sm:text-base text-slate-100 font-medium leading-relaxed font-sans">
                  {highlightMemoryAndHeapErrors(diagnostic.rootCause)}
                </div>
                {diagnostic.correlationInsight && (
                  <p className="text-xs text-amber-300/80 font-mono pt-1">
                    <span className="font-semibold text-amber-400">Correlation Note:</span>{" "}
                    {highlightMemoryAndHeapErrors(diagnostic.correlationInsight)}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Severity Table: Top 3 Error Snippets */}
          <div className="rounded-xl border border-cyan-500/30 bg-slate-900/90 shadow-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span className="text-xs font-mono font-bold tracking-wider uppercase text-cyan-400">
                  ⚡ Severity & Impact Table
                </span>
                <span className="text-[11px] text-slate-400 font-mono">(Top 3 Snippets)</span>
              </div>
              <span className="text-xs font-mono text-slate-500">Sorted by Severity</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] font-mono uppercase tracking-wider text-slate-400 bg-slate-950/50">
                    <th className="py-2.5 px-4 w-28">Severity</th>
                    <th className="py-2.5 px-4">Error Snippet / Context</th>
                    <th className="py-2.5 px-4 w-44 text-right">Location / Module</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                  {diagnostic.errorSnippets.map((err, index) => (
                    <tr key={index} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-4 align-top">
                        {getSeverityBadge(err.severity)}
                      </td>
                      <td className="py-3 px-4 text-slate-200 font-mono break-all leading-relaxed">
                        <div className="text-slate-100 font-semibold">
                          {highlightMemoryAndHeapErrors(err.snippet)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right text-cyan-400/90 font-mono truncate align-top">
                        <span className="bg-slate-950 px-2 py-1 rounded border border-slate-800 text-[11px]">
                          {highlightMemoryAndHeapErrors(err.location)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Suggested Fix Box */}
          <div className="rounded-xl border-2 border-emerald-500/50 bg-gradient-to-br from-emerald-950/30 via-slate-900 to-slate-950 p-5 shadow-xl relative overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
              <div className="flex items-center space-x-2">
                <div className="w-7 h-7 rounded-md bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <Wrench className="w-4 h-4" />
                </div>
                <h4 className="text-xs font-mono font-bold tracking-wider uppercase text-emerald-400">
                  🛠️ Suggested Fix (Copy & Run)
                </h4>
              </div>
              <span className="text-[11px] font-mono text-slate-400">Single Copy-Pasteable Shell Command</span>
            </div>

            <div className="mt-2 bg-slate-950 rounded-lg border border-slate-800 p-3.5 flex items-center justify-between gap-3 group">
              <div className="flex items-center space-x-2 font-mono text-sm overflow-x-auto py-1">
                <span className="text-emerald-400 font-bold select-none">$</span>
                <code className="text-emerald-300 font-semibold selection:bg-emerald-900 selection:text-white whitespace-nowrap">
                  {highlightMemoryAndHeapErrors(diagnostic.suggestedFix)}
                </code>
              </div>

              <button
                id="btn-copy-fix-breakdown"
                type="button"
                onClick={handleCopyFix}
                className="shrink-0 flex items-center space-x-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-mono font-medium transition-all shadow-md active:scale-95 cursor-pointer"
                title="Copy shell command"
              >
                {copiedFix ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: RICH TERMINAL ANSI VIEW */}
      {viewMode === "ansi" && (
        <div className="rounded-xl border border-slate-800 bg-slate-950 shadow-2xl overflow-hidden font-mono" id="rich-terminal-view">
          <div className="px-4 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <div className="flex items-center space-x-2">
              <div className="flex space-x-1.5">
                <div className="w-3 h-3 rounded-full bg-red-500/80"></div>
                <div className="w-3 h-3 rounded-full bg-yellow-500/80"></div>
                <div className="w-3 h-3 rounded-full bg-green-500/80"></div>
              </div>
              <span className="ml-2 font-semibold text-slate-300">Rich Terminal Output (Rich Console)</span>
            </div>

            <button
              id="btn-copy-ansi"
              type="button"
              onClick={handleCopyAnsi}
              className="flex items-center space-x-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] transition-colors"
            >
              {copiedAnsi ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy ANSI</span>
                </>
              )}
            </button>
          </div>

          <div className="p-4 sm:p-6 overflow-x-auto text-xs leading-relaxed text-slate-200">
            <pre className="whitespace-pre">{ansiCard}</pre>
          </div>
        </div>
      )}
    </div>
  );
};

