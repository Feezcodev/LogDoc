import React, { useState, useRef, useEffect } from "react";
import { Terminal, Send, Play, CornerDownLeft, Sparkles, Trash2, HelpCircle } from "lucide-react";

interface TerminalLine {
  type: "input" | "output" | "error" | "card";
  text: string;
}

export const CliTerminal: React.FC<{ defaultLogText?: string }> = ({ defaultLogText }) => {
  const [inputCommand, setInputCommand] = useState("logdoc analyze /var/log/incident.log");
  const [history, setHistory] = useState<TerminalLine[]>([
    {
      type: "output",
      text: "LogDoc DevOps CLI Terminal [Version 1.0.0]\nType 'logdoc --help' or try quick commands below.",
    },
  ]);
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [isLoading, setIsLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history]);

  const executeCommand = async (cmdToRun?: string) => {
    const cmd = (cmdToRun || inputCommand).trim();
    if (!cmd) return;

    if (cmd === "clear") {
      setHistory([]);
      setInputCommand("");
      return;
    }

    // Add command to terminal output & history
    const newHistory: TerminalLine[] = [...history, { type: "input", text: cmd }];
    setHistory(newHistory);
    setCommandHistory((prev) => [...prev, cmd]);
    setHistoryIndex(-1);
    setInputCommand("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/cli-exec", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          command: cmd,
          customLog: defaultLogText,
        }),
      });
      const data = await res.json();
      setHistory((prev) => [...prev, { type: "output", text: data.output || "Done." }]);
    } catch (err: any) {
      setHistory((prev) => [...prev, { type: "error", text: `logdoc error: ${err.message}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      executeCommand();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (commandHistory.length > 0) {
        const nextIdx = historyIndex + 1 < commandHistory.length ? historyIndex + 1 : historyIndex;
        setHistoryIndex(nextIdx);
        setInputCommand(commandHistory[commandHistory.length - 1 - nextIdx]);
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIndex > 0) {
        const nextIdx = historyIndex - 1;
        setHistoryIndex(nextIdx);
        setInputCommand(commandHistory[commandHistory.length - 1 - nextIdx]);
      } else if (historyIndex === 0) {
        setHistoryIndex(-1);
        setInputCommand("");
      }
    }
  };

  const quickCommands = [
    "logdoc analyze /var/log/incident.log",
    "cat worker.log | logdoc analyze --silent-fail",
    "logdoc rules",
    "logdoc --help",
    "logdoc version",
  ];

  return (
    <div className="space-y-4">
      {/* Quick shortcuts */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-mono text-slate-400">Quick Commands:</span>
        {quickCommands.map((qc, i) => (
          <button
            key={i}
            onClick={() => {
              setInputCommand(qc);
              executeCommand(qc);
            }}
            className="text-xs font-mono px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 hover:border-slate-700 transition-colors"
          >
            {qc}
          </button>
        ))}
        <button
          onClick={() => setHistory([])}
          className="text-xs font-mono px-2.5 py-1 rounded bg-slate-900 hover:bg-red-950 text-slate-400 hover:text-red-400 border border-slate-800 hover:border-red-500/30 transition-colors ml-auto flex items-center space-x-1"
        >
          <Trash2 className="w-3 h-3" />
          <span>Clear</span>
        </button>
      </div>

      {/* Terminal Window */}
      <div className="rounded-xl border border-slate-800 bg-slate-950 shadow-2xl overflow-hidden font-mono text-xs">
        {/* Terminal Titlebar */}
        <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="flex space-x-1.5">
              <div className="w-3 h-3 rounded-full bg-red-500/80"></div>
              <div className="w-3 h-3 rounded-full bg-yellow-500/80"></div>
              <div className="w-3 h-3 rounded-full bg-green-500/80"></div>
            </div>
            <span className="ml-2 font-semibold text-slate-300">bash — devops@cloud-node-01: ~ (LogDoc CLI)</span>
          </div>
          <span className="text-[11px] text-slate-500">Python 3.10+ • Typer • Rich</span>
        </div>

        {/* Terminal Body */}
        <div className="p-4 sm:p-6 min-h-[420px] max-h-[550px] overflow-y-auto space-y-3 bg-slate-950/90 text-slate-200">
          {history.map((line, i) => (
            <div key={i} className="space-y-1">
              {line.type === "input" ? (
                <div className="flex items-center space-x-2 text-emerald-400 font-bold">
                  <span className="text-cyan-400">devops@cloud-node-01:~$</span>
                  <span className="text-slate-100">{line.text}</span>
                </div>
              ) : line.type === "error" ? (
                <div className="text-red-400 bg-red-950/30 p-2 rounded border border-red-500/20 whitespace-pre-wrap">
                  {line.text}
                </div>
              ) : (
                <div className="text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {line.text}
                </div>
              )}
            </div>
          ))}

          {isLoading && (
            <div className="flex items-center space-x-2 text-emerald-400 font-mono py-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
              <span>Streaming and analyzing log features...</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Command Input line */}
        <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 flex items-center space-x-2">
          <span className="text-cyan-400 font-bold shrink-0">devops@cloud-node-01:~$</span>
          <input
            ref={inputRef}
            type="text"
            value={inputCommand}
            onChange={(e) => setInputCommand(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="logdoc analyze <file> [--silent-fail] or logdoc --help"
            className="flex-1 bg-transparent text-slate-100 placeholder-slate-600 focus:outline-none font-mono text-xs"
            disabled={isLoading}
          />
          <button
            onClick={() => executeCommand()}
            disabled={isLoading || !inputCommand.trim()}
            className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-mono text-xs font-semibold flex items-center space-x-1 transition-colors cursor-pointer"
          >
            <span>Run</span>
            <CornerDownLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
