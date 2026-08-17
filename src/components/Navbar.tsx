import React from "react";
import { Terminal, Shield, Cpu, BookOpen, Activity, Sparkles, HelpCircle } from "lucide-react";

interface NavbarProps {
  activeTab: "studio" | "terminal" | "pipeline" | "docs";
  setActiveTab: (tab: "studio" | "terminal" | "pipeline" | "docs") => void;
  isAnalyzing: boolean;
  showWelcomeBanner?: boolean;
  onToggleWelcomeBanner?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  isAnalyzing,
  showWelcomeBanner,
  onToggleWelcomeBanner,
}) => {
  return (
    <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Branding */}
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 via-cyan-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-900/30 border border-cyan-400/30">
              <Terminal className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xl font-black tracking-tight text-white font-mono">
                  Log<span className="text-emerald-400">Doc</span>
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-950/90 text-emerald-400 border border-emerald-500/30">
                  CLI & Engine v1.0
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                Memory-Efficient DevOps Log Diagnostic Pipeline (Head • Heart • Tail)
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center space-x-1 sm:space-x-2">
            <button
              id="tab-studio"
              onClick={() => setActiveTab("studio")}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === "studio"
                  ? "bg-slate-800 text-emerald-400 border border-slate-700 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
              }`}
            >
              <Activity className="w-4 h-4" />
              <span className="hidden md:inline">Diagnostic Studio</span>
              <span className="md:hidden">Studio</span>
            </button>

            <button
              id="tab-terminal"
              onClick={() => setActiveTab("terminal")}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === "terminal"
                  ? "bg-slate-800 text-cyan-400 border border-slate-700 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
              }`}
            >
              <Terminal className="w-4 h-4" />
              <span className="hidden md:inline">CLI Terminal</span>
              <span className="md:hidden">CLI</span>
            </button>

            <button
              id="tab-pipeline"
              onClick={() => setActiveTab("pipeline")}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === "pipeline"
                  ? "bg-slate-800 text-amber-400 border border-slate-700 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
              }`}
            >
              <Cpu className="w-4 h-4" />
              <span className="hidden md:inline">Pipeline X-Ray</span>
              <span className="md:hidden">X-Ray</span>
            </button>

            <button
              id="tab-docs"
              onClick={() => setActiveTab("docs")}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === "docs"
                  ? "bg-slate-800 text-indigo-400 border border-slate-700 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span className="hidden md:inline">Python Package</span>
              <span className="md:hidden">Code</span>
            </button>
          </nav>

          {/* Right Actions */}
          <div className="flex items-center space-x-2 text-xs">
            {onToggleWelcomeBanner && (
              <button
                id="toggle-guide-btn"
                type="button"
                onClick={onToggleWelcomeBanner}
                className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg border font-mono transition-colors ${
                  showWelcomeBanner
                    ? "bg-emerald-950/70 border-emerald-500/40 text-emerald-300"
                    : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-850"
                }`}
                title="Toggle Welcome Guide"
              >
                <HelpCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Guide</span>
              </button>
            )}

            <div className="hidden lg:flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span className="font-mono">Python 3.10+ / Rich</span>
            </div>

            {isAnalyzing && (
              <div className="flex items-center space-x-1 text-emerald-400 font-mono animate-pulse">
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Processing...</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
