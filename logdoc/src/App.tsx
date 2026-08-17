import React, { useState, useEffect, useMemo } from "react";
import {
  Terminal,
  Upload,
  Play,
  RotateCcw,
  AlertCircle,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { Navbar } from "./components/Navbar";
import { DiagnosticCard } from "./components/DiagnosticCard";
import { PipelineInspector } from "./components/PipelineInspector";
import { CliTerminal } from "./components/CliTerminal";
import { PythonPackageHub } from "./components/PythonPackageHub";
import { WelcomeBanner } from "./components/WelcomeBanner";
import {
  DiagnosticData,
  ExtractedFeatures,
  LogDocAnalysisResponse,
  PipelineStats,
  SampleIncident,
} from "./types";

const TIMESTAMP_DETECTION_REGEX = /(?:\d{4}[-/.]\d{2}[-/.]\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}(?:\.\d+)?)|(?:\[\d{2}\/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\/\d{4}:\d{2}:\d{2}:\d{2}\s+[+-]\d{4}\])|(?:\b\d{2}:\d{2}:\d{2}(?:\.\d{3,6})?\b)|(?:\b\d{10,13}\b(?=\s|\]|:))/gi;

export default function App() {
  const [activeTab, setActiveTab] = useState<"studio" | "terminal" | "pipeline" | "docs">("studio");
  const [samples, setSamples] = useState<SampleIncident[]>([]);
  const [selectedSampleId, setSelectedSampleId] = useState<string>("");
  const [logText, setLogText] = useState<string>("");
  const [silentFail, setSilentFail] = useState<boolean>(false);
  const [bypassTimestampValidation, setBypassTimestampValidation] = useState<boolean>(false);
  const [model, setModel] = useState<string>("gemini-3.7-flash");
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Welcome banner visibility (default to true for first-time users)
  const [showWelcomeBanner, setShowWelcomeBanner] = useState<boolean>(() => {
    try {
      return localStorage.getItem("logdoc_welcome_dismissed") !== "true";
    } catch {
      return true;
    }
  });

  const handleDismissWelcomeBanner = () => {
    setShowWelcomeBanner(false);
    try {
      localStorage.setItem("logdoc_welcome_dismissed", "true");
    } catch (e) {
      console.warn("Could not save welcome banner state to localStorage", e);
    }
  };

  const handleToggleWelcomeBanner = () => {
    setShowWelcomeBanner((prev) => {
      const next = !prev;
      try {
        if (!next) {
          localStorage.setItem("logdoc_welcome_dismissed", "true");
        } else {
          localStorage.removeItem("logdoc_welcome_dismissed");
        }
      } catch (e) {
        console.warn("Could not update welcome banner state in localStorage", e);
      }
      return next;
    });
  };

  // Real-time timestamp validation count
  const timestampCount = useMemo(() => {
    if (!logText.trim()) return 0;
    const matches = logText.match(TIMESTAMP_DETECTION_REGEX);
    return matches ? matches.length : 0;
  }, [logText]);

  // Analysis result state
  const [diagnostic, setDiagnostic] = useState<DiagnosticData | null>(null);
  const [ansiCard, setAnsiCard] = useState<string>("");
  const [pipelineStats, setPipelineStats] = useState<PipelineStats | null>(null);
  const [extractedFeatures, setExtractedFeatures] = useState<ExtractedFeatures | null>(null);

  // Fetch samples on load
  useEffect(() => {
    fetch("/api/samples")
      .then((res) => res.json())
      .then((data: SampleIncident[]) => {
        setSamples(data);
        if (data.length > 0) {
          // Pre-populate with first incident preset
          const first = data[0];
          setSelectedSampleId(first.id);
          setLogText(first.log);
          setSilentFail(first.silentFail);
        }
      })
      .catch((err) => console.error("Error loading samples:", err));
  }, []);

  const handleSelectSample = (sample: SampleIncident) => {
    setSelectedSampleId(sample.id);
    setLogText(sample.log);
    setSilentFail(sample.silentFail);
    setErrorMessage(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        setLogText(text);
        setSelectedSampleId("");
        setErrorMessage(null);
      };
      reader.readAsText(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        setLogText(text);
        setSelectedSampleId("");
        setErrorMessage(null);
      };
      reader.readAsText(file);
    }
  };

  const runAnalysis = async () => {
    if (!logText.trim()) {
      setErrorMessage("Please provide log content or choose an incident preset.");
      return;
    }

    // Input Validation Rule: Check for log timestamps to prevent engine crash on invalid non-log data
    if (timestampCount === 0 && !bypassTimestampValidation) {
      setErrorMessage(
        "Validation Rule: No log timestamps detected. LogDoc requires timestamped entries (ISO 8601, Syslog, Apache/Nginx, or Unix Epoch) to establish time-series event boundaries. You can toggle 'Bypass Timestamp Rule' below if you wish to force raw text analysis."
      );
      return;
    }

    setIsAnalyzing(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logText,
          silentFail,
          model,
          bypassTimestampValidation,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Analysis failed");
      }

      const data: LogDocAnalysisResponse = await res.json();
      setDiagnostic(data.diagnostic);
      setAnsiCard(data.ansiCard);
      setPipelineStats(data.pipelineStats);
      setExtractedFeatures(data.extractedFeatures);
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || "Failed to analyze log. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Run initial analysis automatically once samples load
  useEffect(() => {
    if (samples.length > 0 && !diagnostic && logText) {
      runAnalysis();
    }
  }, [samples]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-black">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isAnalyzing={isAnalyzing}
        showWelcomeBanner={showWelcomeBanner}
        onToggleWelcomeBanner={handleToggleWelcomeBanner}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Welcome Banner for First-Time Users */}
        <WelcomeBanner
          isOpen={showWelcomeBanner}
          onDismiss={handleDismissWelcomeBanner}
          samples={samples}
          onSelectSample={(sample) => {
            handleSelectSample(sample);
            // Switch to studio tab if in another tab
            setActiveTab("studio");
          }}
        />

        {/* TAB 1: DIAGNOSTIC STUDIO */}
        {activeTab === "studio" && (
          <div className="space-y-6">
            {/* Studio Main Grid: Left Clean Ingestion, Right Diagnostic Card */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Clean Log Input (5 cols) */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 shadow-xl overflow-hidden">
                  {/* Card Header */}
                  <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center space-x-2">
                      <Terminal className="w-4 h-4 text-emerald-400" />
                      <span className="text-xs font-mono font-bold text-slate-200 uppercase tracking-wider">
                        Log Ingestion Stream
                      </span>
                    </div>

                    {/* Quick Preset Selector */}
                    {samples.length > 0 && (
                      <div className="flex items-center space-x-2">
                        <select
                          id="preset-select"
                          value={selectedSampleId}
                          onChange={(e) => {
                            const found = samples.find((s) => s.id === e.target.value);
                            if (found) {
                              handleSelectSample(found);
                            }
                          }}
                          className="bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1 text-xs font-mono text-slate-300 focus:outline-none focus:border-emerald-500/60 cursor-pointer"
                        >
                          <option value="">Choose Incident Preset...</option>
                          {samples.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Clean Textarea & Actions */}
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleDrop}
                    className="p-4 space-y-3.5"
                  >
                    <div className="relative">
                      <textarea
                        id="input-logtext"
                        value={logText}
                        onChange={(e) => {
                          setLogText(e.target.value);
                          setSelectedSampleId("");
                          setErrorMessage(null);
                        }}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                            e.preventDefault();
                            runAnalysis();
                          }
                        }}
                        rows={14}
                        placeholder="Paste application, container, or CI/CD logs here..."
                        className="w-full bg-slate-950 text-slate-100 font-mono text-sm p-4 rounded-xl border border-slate-800 focus:outline-none focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20 leading-relaxed resize-y placeholder:text-slate-600"
                      />
                    </div>

                    {/* Prominent Analyze Logs Button */}
                    <button
                      id="btn-analyze"
                      onClick={runAnalysis}
                      disabled={isAnalyzing || !logText.trim()}
                      className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 text-white font-mono text-sm font-bold tracking-wide uppercase flex items-center justify-center space-x-2.5 shadow-xl shadow-emerald-950/60 ring-1 ring-emerald-400/40 active:scale-[0.99] transition-all cursor-pointer group"
                    >
                      {isAnalyzing ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                          <span>Analyzing Logs...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 fill-white group-hover:scale-110 transition-transform" />
                          <span>Analyze Logs</span>
                          <span className="text-[11px] font-normal opacity-80 lowercase hidden sm:inline ml-1 font-mono">
                            (or ⌘+Enter)
                          </span>
                        </>
                      )}
                    </button>

                    {/* Clean Secondary Controls: File Upload & Clear */}
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-800/80">
                      <label className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 cursor-pointer transition-colors">
                        <Upload className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-mono text-[11px]">Upload Log File</span>
                        <input
                          type="file"
                          accept=".log,.txt,.json,.out"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                      </label>

                      <div className="flex items-center space-x-3">
                        <span className="text-xs font-mono text-slate-500">
                          {logText.split("\n").filter((l) => l.trim().length > 0).length} lines
                        </span>
                        <button
                          onClick={() => {
                            setLogText("");
                            setSelectedSampleId("");
                            setDiagnostic(null);
                            setErrorMessage(null);
                          }}
                          className="text-[11px] font-mono text-slate-400 hover:text-slate-200 flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-800 transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                      </div>
                    </div>

                    {errorMessage && (
                      <div className="p-3.5 rounded-xl bg-red-950/80 border border-red-500/50 text-xs font-mono text-red-200 space-y-2">
                        <div className="flex items-start space-x-2">
                          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <div className="font-bold text-red-300">Analysis Notice</div>
                            <div className="text-[11px] text-red-200 leading-relaxed">{errorMessage}</div>
                          </div>
                        </div>
                        {timestampCount === 0 && (
                          <div className="flex items-center space-x-2 pt-1 border-t border-red-500/30">
                            <button
                              type="button"
                              onClick={() => {
                                setBypassTimestampValidation(true);
                                setErrorMessage(null);
                                setTimeout(() => runAnalysis(), 50);
                              }}
                              className="px-2.5 py-1 rounded bg-red-900/60 hover:bg-red-800 text-red-100 text-[11px] font-bold border border-red-400/40 transition-colors"
                            >
                              Force Analyze Anyway
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const iso = new Date().toISOString();
                                setLogText(`${iso} [info] App started\n${iso} [error] ${logText}`);
                                setErrorMessage(null);
                              }}
                              className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] border border-slate-700 transition-colors"
                            >
                              Add ISO Timestamps
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column: Diagnostic Card View (7 cols) */}
              <div className="lg:col-span-7 space-y-4">
                <DiagnosticCard
                  diagnostic={diagnostic}
                  ansiCard={ansiCard}
                  pipelineStats={pipelineStats}
                  extractedFeatures={extractedFeatures}
                  logText={logText}
                  isAnalyzing={isAnalyzing}
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: INTERACTIVE CLI TERMINAL */}
        {activeTab === "terminal" && (
          <CliTerminal defaultLogText={logText} />
        )}

        {/* TAB 3: PIPELINE X-RAY */}
        {activeTab === "pipeline" && (
          <PipelineInspector
            stats={pipelineStats}
            features={extractedFeatures}
            rawLogText={logText}
          />
        )}

        {/* TAB 4: PYTHON PACKAGE HUB */}
        {activeTab === "docs" && (
          <PythonPackageHub />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/90 py-4 mt-auto text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 font-mono">
          <div>
            LogDoc CLI • Memory-Efficient Streaming Engine (collections.deque) • Gemini AI
          </div>
          <div className="flex items-center space-x-4 text-slate-400">
            <span>Rule 1: Head Context</span>
            <span>•</span>
            <span>Rule 2: Silent Exit</span>
            <span>•</span>
            <span>Rule 3: Root Cause Correlation</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
