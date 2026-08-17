import React from "react";
import {
  Sparkles,
  Activity,
  Zap,
  Sliders,
  Terminal,
  ArrowRight,
  X,
  ShieldCheck,
  CheckCircle2,
  Cpu,
  Layers,
} from "lucide-react";
import { SampleIncident } from "../types";

interface WelcomeBannerProps {
  onSelectSample?: (sample: SampleIncident) => void;
  samples?: SampleIncident[];
  onDismiss: () => void;
  isOpen: boolean;
}

export const WelcomeBanner: React.FC<WelcomeBannerProps> = ({
  onSelectSample,
  samples = [],
  onDismiss,
  isOpen,
}) => {
  if (!isOpen) return null;

  return (
    <div
      id="welcome-banner"
      className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-slate-900 via-slate-900/95 to-slate-950 p-5 sm:p-6 shadow-2xl shadow-emerald-950/20 backdrop-blur"
    >
      {/* Background ambient lighting */}
      <div className="absolute -top-24 -right-24 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Dismiss Button */}
      <button
        id="dismiss-welcome-banner-btn"
        onClick={onDismiss}
        className="absolute top-4 right-4 p-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 transition-colors z-10"
        title="Dismiss welcome banner"
        aria-label="Dismiss welcome banner"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="relative z-1 space-y-5">
        {/* Top Tag & Title */}
        <div className="space-y-1.5 pr-8">
          <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-emerald-950/90 border border-emerald-500/40 text-emerald-400 text-xs font-mono font-medium">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span>Welcome to LogDoc Diagnostic Workbench</span>
          </div>

          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white font-sans">
            Automated Parsing, Error Identification & Root-Cause Analysis for Complex DevOps Logs
          </h2>

          <p className="text-xs sm:text-sm text-slate-300 max-w-4xl leading-relaxed">
            LogDoc streamlines incident triage by replacing thousands of noisy terminal lines with high-precision,
            AI-driven root cause summaries, highlighted memory/heap diagnostics, and single-click copy-pasteable remediation commands.
          </p>
        </div>

        {/* Feature Cards Grid (3 Core Capabilities) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Feature 1: Diagnostic Studio */}
          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/90 hover:border-emerald-500/30 transition-colors space-y-2">
            <div className="flex items-center space-x-2 text-emerald-400">
              <div className="p-1.5 rounded-lg bg-emerald-950/80 border border-emerald-500/30">
                <Activity className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-mono font-bold text-slate-100 uppercase tracking-wide">
                1. Diagnostic Studio
              </h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Distills massive log dumps into a concise <strong className="text-emerald-300">2-sentence root-cause diagnosis</strong>, severity-ranked impact snippets, and verified shell remediation commands.
            </p>
          </div>

          {/* Feature 2: Incident Presets */}
          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/90 hover:border-cyan-500/30 transition-colors space-y-2">
            <div className="flex items-center space-x-2 text-cyan-400">
              <div className="p-1.5 rounded-lg bg-cyan-950/80 border border-cyan-500/30">
                <Zap className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-mono font-bold text-slate-100 uppercase tracking-wide">
                2. Incident Presets
              </h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Instantly test real-world scenarios including <strong className="text-cyan-300">Kubernetes OOMKills</strong>, Node.js heap exhaustion, DB timeouts, and Docker silent exit crashes.
            </p>
          </div>

          {/* Feature 3: CLI & Engine Toggles */}
          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/90 hover:border-amber-500/30 transition-colors space-y-2">
            <div className="flex items-center space-x-2 text-amber-400">
              <div className="p-1.5 rounded-lg bg-amber-950/80 border border-amber-500/30">
                <Sliders className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-mono font-bold text-slate-100 uppercase tracking-wide">
                3. CLI & Engine Toggles
              </h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Configure timestamp input validation rules, <strong className="text-amber-300">Rule 2 Silent Failure</strong> correlation guards, Head/Heart/Tail streaming, or run via the Python CLI.
            </p>
          </div>
        </div>

        {/* Where to Start & Quick Action Strip */}
        <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950/40 -mx-5 -mb-5 p-4 sm:p-5 rounded-b-2xl">
          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-xs font-mono font-semibold text-slate-200">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span>Where to start:</span>
            </div>
            <p className="text-xs text-slate-400">
              Select an incident preset below, or paste raw terminal logs into the ingestion stream on the left.
            </p>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {samples.length > 0 && onSelectSample && (
              <button
                type="button"
                onClick={() => onSelectSample(samples[0])}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 text-xs font-semibold font-mono shadow-md shadow-emerald-950/40 transition-all cursor-pointer"
              >
                <span>Try Sample Incident</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-mono border border-slate-700 transition-colors"
            >
              Dismiss Guide
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
