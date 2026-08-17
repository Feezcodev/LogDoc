import React, { useState } from "react";
import { ShieldCheck, Cpu, Key, Layers, Clock, Flame, Sparkles, FileText, CheckCircle2 } from "lucide-react";
import { PipelineStats, ExtractedFeatures } from "../types";

interface PipelineInspectorProps {
  stats: PipelineStats | null;
  features: ExtractedFeatures | null;
  rawLogText: string;
}

export const PipelineInspector: React.FC<PipelineInspectorProps> = ({
  stats,
  features,
  rawLogText,
}) => {
  const [selectedTab, setSelectedTab] = useState<"step1" | "step2" | "guards">("step1");
  const [selectedClusterIndex, setSelectedClusterIndex] = useState<number>(0);

  if (!stats || !features) {
    return (
      <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center flex flex-col items-center justify-center space-y-3">
        <Cpu className="w-10 h-10 text-slate-600" />
        <h4 className="text-sm font-semibold text-slate-400">No Pipeline Run Yet</h4>
        <p className="text-xs text-slate-500 max-w-sm">
          Run an analysis on the Diagnostic Studio to inspect the memory-efficient streaming pipeline telemetries and redactions.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Telemetry KPI Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>STREAM BUFFER</span>
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div className="text-xl font-bold font-mono text-white">
            {stats.rawLines} <span className="text-xs font-normal text-slate-400">lines</span>
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            O(1) memory via deque(100)
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>SECRETS REDACTED</span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-xl font-bold font-mono text-emerald-400">
            {stats.totalRedactions} <span className="text-xs font-normal text-slate-400">items</span>
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            IPs, UUIDs, AWS & API keys
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>FEATURE EXTRACTION</span>
            <Flame className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-xl font-bold font-mono text-amber-400">
            {stats.heartClustersCount} <span className="text-xs font-normal text-slate-400">clusters</span>
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            Head (50) + Heart (-10/+5) + Tail (100)
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>TOKEN COMPRESSION</span>
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
          </div>
          <div className="text-xl font-bold font-mono text-indigo-400">
            {stats.tokenSavingsPercent}% <span className="text-xs font-normal text-slate-400">saved</span>
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            {stats.linesSentToLLM} of {stats.rawLines} sent to LLM
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-800 space-x-4">
        <button
          id="btn-step1-tab"
          onClick={() => setSelectedTab("step1")}
          className={`pb-3 text-sm font-mono font-medium flex items-center space-x-2 border-b-2 transition-all ${
            selectedTab === "step1"
              ? "border-emerald-400 text-emerald-400"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Step 1: Scrub & Sanitize</span>
        </button>

        <button
          id="btn-step2-tab"
          onClick={() => setSelectedTab("step2")}
          className={`pb-3 text-sm font-mono font-medium flex items-center space-x-2 border-b-2 transition-all ${
            selectedTab === "step2"
              ? "border-amber-400 text-amber-400"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <Flame className="w-4 h-4" />
          <span>Step 2: Head / Heart / Tail Extraction</span>
        </button>

        <button
          id="btn-guards-tab"
          onClick={() => setSelectedTab("guards")}
          className={`pb-3 text-sm font-mono font-medium flex items-center space-x-2 border-b-2 transition-all ${
            selectedTab === "guards"
              ? "border-cyan-400 text-cyan-400"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <Cpu className="w-4 h-4" />
          <span>Step 3: Logic Guards for AI</span>
        </button>
      </div>

      {/* Tab 1: Scrub & Sanitize */}
      {selectedTab === "step1" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
            <h4 className="text-sm font-semibold text-white font-mono flex items-center space-x-2">
              <Key className="w-4 h-4 text-emerald-400" />
              <span>Regex Redaction & Scrubbing Summary</span>
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Timestamps and progress bars are stripped to prevent noise and saving tokens. All UUIDs, private/internal IPv4 addresses, AWS Access Keys, and Bearer / API Keys are automatically replaced with <code className="text-emerald-400 bg-slate-950 px-1 py-0.5 rounded">[REDACTED]</code> before any model ingestion.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
              <div className="p-2.5 rounded bg-slate-950 border border-slate-800 text-xs font-mono">
                <span className="text-slate-400">Timestamps Stripped:</span>{" "}
                <span className="text-white font-bold">{stats.strippedTimestamps}</span>
              </div>
              <div className="p-2.5 rounded bg-slate-950 border border-slate-800 text-xs font-mono">
                <span className="text-slate-400">Progress Bars Cleared:</span>{" "}
                <span className="text-white font-bold">{stats.strippedProgressBars}</span>
              </div>
              <div className="p-2.5 rounded bg-slate-950 border border-slate-800 text-xs font-mono col-span-2 sm:col-span-1">
                <span className="text-slate-400">Secret Patterns:</span>{" "}
                <span className="text-emerald-400 font-bold">
                  {Object.entries(stats.redactionStats).map(([k, v]) => `${k} (${v})`).join(", ") || "None detected"}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Feature Extraction */}
      {selectedTab === "step2" && (
        <div className="space-y-4 font-mono text-xs">
          {/* Head 50 */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-400"></span>
                <span className="font-bold text-blue-400">THE HEAD (First 50 lines)</span>
              </div>
              <span className="text-slate-500">Provides startup environment & config context (Rule 1)</span>
            </div>
            <div className="p-3 max-h-48 overflow-y-auto bg-slate-950/50 text-slate-300 space-y-1 font-mono">
              {features.head.map((line, i) => (
                <div key={i} className="flex space-x-3 hover:bg-slate-900/60 px-1 py-0.5 rounded">
                  <span className="text-slate-600 select-none w-7 text-right">{i + 1}</span>
                  <span className="text-slate-200">{line}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Heart: Error clusters */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                <span className="font-bold text-amber-400">
                  THE HEART (Error Clusters: -10/+5 Window, Capped 5 First + 5 Last)
                </span>
              </div>
              <span className="text-slate-400 text-[11px]">
                {features.heartClusters.length} Active Clusters
              </span>
            </div>

            {features.heartClusters.length > 0 ? (
              <div className="p-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                  {features.heartClusters.map((cluster, idx) => (
                    <button
                      key={idx}
                      onClick={() => setSelectedClusterIndex(idx)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-mono transition-all ${
                        selectedClusterIndex === idx
                          ? "bg-amber-950/90 text-amber-300 border-amber-500/50 shadow-sm"
                          : "bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      Cluster #{idx + 1} (Line {cluster.triggerLineNumber})
                    </button>
                  ))}
                </div>

                {features.heartClusters[selectedClusterIndex] && (
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 max-h-60 overflow-y-auto space-y-1">
                    <div className="text-[11px] text-amber-400 font-semibold mb-2">
                      Trigger: {features.heartClusters[selectedClusterIndex].triggerLine}
                    </div>
                    {features.heartClusters[selectedClusterIndex].lines.map((line, i) => (
                      <div
                        key={i}
                        className={`px-1 py-0.5 rounded ${
                          line.toLowerCase().includes("error") ||
                          line.toLowerCase().includes("fail") ||
                          line.toLowerCase().includes("exit code")
                            ? "bg-red-950/50 text-red-300 font-bold"
                            : "text-slate-300"
                        }`}
                      >
                        {line}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 text-center text-slate-500">
                No explicit ERROR, FAIL, or Exit Code triggers matched.
              </div>
            )}
          </div>

          {/* Tail 100 */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                <span className="font-bold text-emerald-400">
                  THE TAIL (collections.deque(maxlen=100))
                </span>
              </div>
              <span className="text-slate-500">Final runtime execution state</span>
            </div>
            <div className="p-3 max-h-48 overflow-y-auto bg-slate-950/50 text-slate-300 space-y-1 font-mono">
              {features.tail.map((line, i) => (
                <div key={i} className="flex space-x-3 hover:bg-slate-900/60 px-1 py-0.5 rounded">
                  <span className="text-slate-600 select-none w-7 text-right">{i + 1}</span>
                  <span className="text-slate-200">{line}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Logic Guards for AI */}
      {selectedTab === "guards" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-2 relative overflow-hidden">
              <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center font-mono font-bold text-sm">
                R1
              </div>
              <h4 className="text-sm font-bold text-white font-mono">Rule 1 (State Context)</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Always provide the <strong>Head</strong> (first 50 lines) to the AI model so it understands the environment, startup configurations, dependencies, ports, and execution flags.
              </p>
              <div className="text-[11px] text-blue-400 font-mono pt-1">
                ✓ Guard Applied: Head buffer transmitted
              </div>
            </div>

            <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-2 relative overflow-hidden">
              <div className="w-8 h-8 rounded-lg bg-purple-500/20 text-purple-400 flex items-center justify-center font-mono font-bold text-sm">
                R2
              </div>
              <h4 className="text-sm font-bold text-white font-mono">Rule 2 (The Fallback)</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                If no regex error keywords are found but the user reports a failure (<code className="text-purple-300">--silent-fail</code>), send <strong>only the Tail</strong> (last 100 lines) for <em>Silent Exit</em> analysis.
              </p>
              <div className="text-[11px] text-purple-400 font-mono pt-1">
                {stats.isSilentExit ? "⚡ Rule 2 Active (Silent Exit)" : "✓ Guard Armed (Standard Mode)"}
              </div>
            </div>

            <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-2 relative overflow-hidden">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center font-mono font-bold text-sm">
                R3
              </div>
              <h4 className="text-sm font-bold text-white font-mono">Rule 3 (Correlation)</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Tell the AI: <em>"Determine if multiple errors are symptoms of one root cause (e.g., Disk Full, Network Down). Prioritize the root cause over the symptoms."</em>
              </p>
              <div className="text-[11px] text-cyan-400 font-mono pt-1">
                ✓ Guard Enforced in System Instruction
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
