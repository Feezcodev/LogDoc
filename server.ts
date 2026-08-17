import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import { STANDARD_INCIDENT_SAMPLES, K8S_EXIT_CODE_GUIDELINES, NGINX_ERROR_CONVENTIONS } from "./src/incidentData";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Server-side Gemini initialization with telemetry header
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Regex patterns for Step 1: Scrub & Sanitize
const TIMESTAMP_REGEX = /(?:\d{4}[-/.]\d{2}[-/.]\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}(?:\.\d+)?)|(?:\[\d{2}\/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\/\d{4}:\d{2}:\d{2}:\d{2}\s+[+-]\d{4}\])|(?:\b\d{2}:\d{2}:\d{2}(?:\.\d{3,6})?\b)|(?:\b\d{10,13}\b(?=\s|\]|:))/gi;
const PROGRESS_BAR_REGEX = /(?:\[[=\-#\s>]+\]\s*\d+%?)|(?:\d+%\s*\[[=\-#\s>]+\])|(?:[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏].*?(?:\r|\n|$))|(?:\b\d+\/\d+\s+\[[=>\-\s]+\])/g;

// Helper to validate whether pasted text contains valid log timestamps
function validateLogTimestamps(text: string): { hasTimestamps: boolean; count: number } {
  if (!text || typeof text !== "string") return { hasTimestamps: false, count: 0 };
  const matches = text.match(TIMESTAMP_REGEX);
  const count = matches ? matches.length : 0;
  return {
    hasTimestamps: count > 0,
    count,
  };
}

// Secret Redaction Regexes
const SECRET_REGEXES = [
  // UUIDs
  { name: "UUID", regex: /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g },
  // Private / Internal IPv4
  { name: "Internal IP", regex: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|127\.0\.0\.1)\b/g },
  // AWS Access Keys
  { name: "AWS Key", regex: /\b(?:AKIA|ASIA|ABIA)[A-Z0-9]{16}\b/g },
  // Bearer / API Keys / Generic Secret Tokens
  { name: "API Key / Token", regex: /(?:bearer\s+[a-zA-Z0-9_\-\.]{20,}|(?:api_key|apikey|secret|password|auth_token|token|client_secret)\s*[:=]\s*['"]?[a-zA-Z0-9_\-\.]{8,}['"]?)/gi },
  // JWT Tokens
  { name: "JWT Token", regex: /\beyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\b/g },
];

interface LogDocSanitizationResult {
  cleanedText: string;
  redactionCount: number;
  redactedTypes: Record<string, number>;
  strippedTimestampsCount: number;
  strippedProgressBarsCount: number;
}

function sanitizeLog(rawText: string): LogDocSanitizationResult {
  let text = rawText;
  let redactionCount = 0;
  const redactedTypes: Record<string, number> = {};

  // Strip progress bars
  const pbMatches = text.match(PROGRESS_BAR_REGEX);
  const strippedProgressBarsCount = pbMatches ? pbMatches.length : 0;
  text = text.replace(PROGRESS_BAR_REGEX, "");

  // Strip timestamps
  const tsMatches = text.match(TIMESTAMP_REGEX);
  const strippedTimestampsCount = tsMatches ? tsMatches.length : 0;
  text = text.replace(TIMESTAMP_REGEX, "");

  // Redact secrets
  for (const { name, regex } of SECRET_REGEXES) {
    const matches = text.match(regex);
    if (matches) {
      redactedTypes[name] = (redactedTypes[name] || 0) + matches.length;
      redactionCount += matches.length;
      text = text.replace(regex, "[REDACTED]");
    }
  }

  return {
    cleanedText: text,
    redactionCount,
    redactedTypes,
    strippedTimestampsCount,
    strippedProgressBarsCount,
  };
}

interface ErrorCluster {
  startIndex: number;
  endIndex: number;
  triggerLineNumber: number;
  triggerLine: string;
  lines: string[];
}

interface ExtractionResult {
  head: string[];
  heartClusters: ErrorCluster[];
  tail: string[];
  totalOriginalLines: number;
  hasErrorsFound: boolean;
}

// Step 2: Feature Extraction Pipeline (Head 50, Heart error clusters -10/+5, Tail Deque 100)
function extractPipelineFeatures(sanitizedLines: string[]): ExtractionResult {
  const totalOriginalLines = sanitizedLines.length;
  
  // Head: Store the first 50 lines
  const head = sanitizedLines.slice(0, 50);

  // Tail: Use deque-like last 100 lines (simulates collections.deque(maxlen=100))
  const tail = sanitizedLines.slice(-100);

  // Heart: Identify lines with Kubernetes, Nginx, Linux, or runtime ERROR/FAIL triggers
  const errorTriggerRegex = /\b(?:ERROR|FAIL|FAILED|FATAL|EXCEPTION|CRITICAL|Panic|Exit Code|exit code\s*:\s*[1-9]\d*|exit status\s*[1-9]\d*|OOMKilled|CrashLoopBackOff|ImagePullBackOff|SIGKILL|SIGTERM|SIGSEGV|111:\s*Connection refused|110:\s*Connection timed out|client intended to send too large body|502 Bad Gateway|504 Gateway Timeout|413 Request Entity Too Large|403 Forbidden|499 Client Closed|worker_connections are not enough)\b/i;

  const rawClusters: { triggerIndex: number; start: number; end: number; triggerLine: string }[] = [];

  for (let i = 0; i < sanitizedLines.length; i++) {
    const line = sanitizedLines[i];
    if (errorTriggerRegex.test(line)) {
      const start = Math.max(0, i - 10);
      const end = Math.min(sanitizedLines.length - 1, i + 5);
      rawClusters.push({
        triggerIndex: i,
        start,
        end,
        triggerLine: line.trim(),
      });
    }
  }

  // Merge overlapping error clusters
  const mergedClusters: ErrorCluster[] = [];
  if (rawClusters.length > 0) {
    let current = { ...rawClusters[0] };

    for (let i = 1; i < rawClusters.length; i++) {
      const next = rawClusters[i];
      if (next.start <= current.end + 2) {
        current.end = Math.max(current.end, next.end);
      } else {
        mergedClusters.push({
          startIndex: current.start,
          endIndex: current.end,
          triggerLineNumber: current.triggerIndex + 1,
          triggerLine: current.triggerLine,
          lines: sanitizedLines.slice(current.start, current.end + 1),
        });
        current = { ...next };
      }
    }
    mergedClusters.push({
      startIndex: current.start,
      endIndex: current.end,
      triggerLineNumber: current.triggerIndex + 1,
      triggerLine: current.triggerLine,
      lines: sanitizedLines.slice(current.start, current.end + 1),
    });
  }

  // CAP: Only keep the first 5 and last 5 error clusters to stay within LLM token limits
  let cappedClusters: ErrorCluster[] = [];
  if (mergedClusters.length <= 10) {
    cappedClusters = mergedClusters;
  } else {
    const first5 = mergedClusters.slice(0, 5);
    const last5 = mergedClusters.slice(-5);
    cappedClusters = [...first5, ...last5];
  }

  return {
    head,
    heartClusters: cappedClusters,
    tail,
    totalOriginalLines,
    hasErrorsFound: mergedClusters.length > 0,
  };
}

// Format the Rich-like Diagnostic Card string in ANSI terminal codes
function generateAnsiDiagnosticCard(result: {
  rootCause: string;
  errorSnippets: Array<{ severity: string; snippet: string; location: string }>;
  suggestedFix: string;
  isSilentExit?: boolean;
}): string {
  const reset = "\x1b[0m";
  const bold = "\x1b[1m";
  const cyan = "\x1b[36m";
  const red = "\x1b[31m";
  const boldRed = "\x1b[1;31m";
  const green = "\x1b[32m";
  const yellow = "\x1b[33m";
  const magenta = "\x1b[35m";

  const highlightMemAnsi = (text: string): string => {
    const memRegex = /(OutOfMemory(?:Error)?|OOMKilled|OOM[- ]killer|\bOOM\b|JavaScript heap out of memory|heap out of memory|Java heap space|\bheap\s+(?:space|limit|exhausted|overflow|corruption|memory)\b|\b(?:out\s+of\s+memory)\b|\b(?:cgroup\s+(?:out\s+of\s+memory|memory\s+limit|OOM))\b|\b(?:SIGKILL\s+137|exit\s+code\s+137|Exit Code 137|Exit Code 143|Exit Code 127|Exit Code 1|502 Bad Gateway|504 Gateway Timeout|413 Request Entity Too Large)\b|\b(?:memory\s+allocation\s+(?:failed|error))\b|\b(?:cannot\s+allocate\s+memory|failed\s+to\s+allocate\s+memory)\b|\b(?:std::bad_alloc|MemoryError|ENOMEM)\b)/gi;
    return text.replace(memRegex, `${boldRed}$1${reset}`);
  };

  let out = "\n";
  // Title Banner
  out += `${cyan}╭─────────────────────────────────────────────────────────────────────────────╮${reset}\n`;
  out += `${cyan}│${reset}  ${bold}${magenta}🩺 LogDoc DevOps Diagnostic Card${reset}                                         ${cyan}│${reset}\n`;
  out += `${cyan}╰─────────────────────────────────────────────────────────────────────────────╯${reset}\n\n`;

  // Summary Box (Root Cause max 2 sentences)
  out += `${bold}${yellow}╭─ [ ROOT CAUSE SUMMARY ] ───────────────────────────────────────────────────╮${reset}\n`;
  const sentences = result.rootCause.split("\n");
  for (const s of sentences) {
    out += `${bold}${yellow}│${reset}  ${highlightMemAnsi(s).padEnd(73)} ${yellow}│${reset}\n`;
  }
  out += `${yellow}╰─────────────────────────────────────────────────────────────────────────────╯${reset}\n\n`;

  // Severity Table
  out += `${bold}${cyan}┌─ [ SEVERITY & IMPACT TABLE ] ───────────────────────────────────────────────┐${reset}\n`;
  out += `${cyan}│${reset} ${bold}SEVERITY${reset} │ ${bold}ERROR SNIPPET / CONTEXT${reset}                     │ ${bold}LOCATION / MODULE${reset}   ${cyan}│${reset}\n`;
  out += `${cyan}├──────────┼──────────────────────────────────────────────┼───────────────────┤${reset}\n`;

  for (const err of result.errorSnippets) {
    const sevColor = err.severity.toUpperCase().includes("CRIT") ? red : err.severity.toUpperCase().includes("HIGH") ? red : yellow;
    const sevPadded = (sevColor + err.severity.padEnd(8) + reset).slice(0, 18);
    const snipPadded = highlightMemAnsi(err.snippet.slice(0, 44)).padEnd(44);
    const locPadded = highlightMemAnsi(err.location.slice(0, 17)).padEnd(17);
    out += `${cyan}│${reset} ${sevPadded} │ ${snipPadded} │ ${locPadded} ${cyan}│${reset}\n`;
  }
  out += `${cyan}└──────────┴──────────────────────────────────────────────┴───────────────────┘${reset}\n\n`;

  // Suggested Fix Box (Single copy-pasteable command adhering to standard K8s / Nginx conventions)
  out += `${bold}${green}╭─ [ SUGGESTED FIX (COPY & RUN) ] ──────────────────────────────────────────╮${reset}\n`;
  out += `${bold}${green}│${reset}  ${bold}$ ${highlightMemAnsi(result.suggestedFix).padEnd(71)} ${green}│${reset}\n`;
  out += `${green}╰─────────────────────────────────────────────────────────────────────────────╯${reset}\n`;

  return out;
}

// Heuristic rule engine for standard K8s exit codes and Nginx error conventions
function evaluateHeuristicRules(logText: string, extraction: ExtractionResult, isSilent: boolean) {
  const lower = logText.toLowerCase();

  // 1. Kubernetes Exit Code 137 (OOMKilled / SIGKILL)
  if (lower.includes("exit code 137") || lower.includes("oomkilled") || lower.includes("heap out of memory") || lower.includes("cgroup out of memory")) {
    return {
      rootCause: "Container exceeded cgroup memory allocation limit and was terminated with Exit Code 137 (SIGKILL / OOMKilled), triggering CrashLoopBackOff restarts.",
      errorSnippets: [
        { severity: "CRITICAL", snippet: "Container terminated with Exit Code 137 (OOMKilled)", location: "kubelet/cgroup" },
        { severity: "HIGH", snippet: "cgroup out of memory: Killed process total-vm / heap exceeded", location: "kernel/runtime" },
        { severity: "MEDIUM", snippet: "CrashLoopBackOff: back-off restarting failed container", location: "kubelet" },
      ],
      suggestedFix: "kubectl set resources deployment/<deployment-name> --limits=memory=2Gi --requests=memory=1Gi",
      correlationInsight: "Cascading probe failures and CrashLoopBackOff restarts are downstream symptoms of the underlying Exit Code 137 memory constraint.",
    };
  }

  // 2. Nginx 502 Bad Gateway (Upstream Connection Refused)
  if (lower.includes("502 bad gateway") || lower.includes("connect() failed (111: connection refused)") || (lower.includes("502") && lower.includes("upstream"))) {
    return {
      rootCause: "Nginx reverse proxy received HTTP 502 Bad Gateway because the upstream backend server process crashed or refused TCP connection on target port.",
      errorSnippets: [
        { severity: "CRITICAL", snippet: "connect() failed (111: Connection refused) while connecting to upstream", location: "nginx/proxy" },
        { severity: "HIGH", snippet: "HTTP response status 502 Bad Gateway sent to client", location: "nginx/worker" },
        { severity: "MEDIUM", snippet: "Upstream server temporarily disabled while connecting", location: "nginx/upstream" },
      ],
      suggestedFix: "systemctl status <upstream-service> && nginx -t && nginx -s reload",
      correlationInsight: "Nginx 502 status is a symptom of upstream backend process failure or incorrect port binding in nginx.conf proxy_pass.",
    };
  }

  // 3. Nginx 413 Request Entity Too Large
  if (lower.includes("413 request entity too large") || lower.includes("client intended to send too large body") || lower.includes("status 413")) {
    return {
      rootCause: "Client request payload exceeds Nginx's configured client_max_body_size limit, causing Nginx to reject the request with HTTP 413.",
      errorSnippets: [
        { severity: "HIGH", snippet: "client intended to send too large body exceeding limit", location: "nginx/worker" },
        { severity: "MEDIUM", snippet: "HTTP response status 413 Request Entity Too Large", location: "nginx/http" },
        { severity: "MEDIUM", snippet: "Upload rejected before passing to upstream handler", location: "nginx/core" },
      ],
      suggestedFix: "echo 'client_max_body_size 50M;' > /etc/nginx/conf.d/upload_size.conf && nginx -t && nginx -s reload",
      correlationInsight: "Nginx enforces client_max_body_size at the web server layer before routing traffic to backend microservices.",
    };
  }

  // 4. Nginx 504 Gateway Timeout
  if (lower.includes("504 gateway timeout") || lower.includes("upstream timed out (110: connection timed out)") || (lower.includes("504") && lower.includes("upstream timed out"))) {
    return {
      rootCause: "Upstream backend exceeded Nginx proxy_read_timeout (default 60s) before returning HTTP headers, resulting in HTTP 504 Gateway Timeout.",
      errorSnippets: [
        { severity: "CRITICAL", snippet: "upstream timed out (110: Connection timed out) while reading response header", location: "nginx/proxy" },
        { severity: "HIGH", snippet: "HTTP response status 504 Gateway Timeout sent to client", location: "nginx/worker" },
        { severity: "MEDIUM", snippet: "Backend database or query execution blocking worker thread", location: "upstream" },
      ],
      suggestedFix: "sed -i '/http {/a \\    proxy_read_timeout 120s;\\n    proxy_connect_timeout 60s;' /etc/nginx/nginx.conf && nginx -t && nginx -s reload",
      correlationInsight: "504 Gateway Timeout indicates upstream slow execution, database locks, or insufficient proxy_read_timeout values.",
    };
  }

  // 5. Kubernetes Exit Code 143 (SIGTERM / Eviction)
  if (lower.includes("exit code 143") || lower.includes("sigterm") && lower.includes("kubelet")) {
    return {
      rootCause: "Pod received standard SIGTERM signal (Exit Code 143) from kubelet during node drain, cluster autoscaling eviction, or rolling deployment update.",
      errorSnippets: [
        { severity: "HIGH", snippet: "Container stopped with Exit Code 143 (SIGTERM)", location: "kubelet" },
        { severity: "MEDIUM", snippet: "Received SIGTERM signal (15). Graceful shutdown initiated", location: "pod/runtime" },
        { severity: "MEDIUM", snippet: "Node cordoned and drained for cluster maintenance", location: "kubelet/node" },
      ],
      suggestedFix: "kubectl get events -n <namespace> --sort-by='.metadata.creationTimestamp'",
      correlationInsight: "Exit Code 143 represents planned container termination initiated by Kubernetes cluster lifecycle management.",
    };
  }

  // 6. Kubernetes Exit Code 127 (Command Not Found)
  if (lower.includes("exit code 127") || (lower.includes("command not found") && lower.includes("container"))) {
    return {
      rootCause: "Container entrypoint binary or command executable was not found in container image PATH (Exit Code 127).",
      errorSnippets: [
        { severity: "CRITICAL", snippet: "Container failed with Exit Code 127: Command not found", location: "kubelet/runtime" },
        { severity: "HIGH", snippet: "OCI runtime exec failed: executable file not found in $PATH", location: "containerd" },
      ],
      suggestedFix: "kubectl describe pod <pod-name> -n <namespace> | grep -E 'Command|Args|Image'",
      correlationInsight: "Container cannot start due to incorrect container command or missing shell interpreter in base image.",
    };
  }

  // 7. Disk Full correlation
  if (lower.includes("no space left on device") || lower.includes("filesystem") && lower.includes("100% full")) {
    return {
      rootCause: "Host storage volume /var/lib/postgresql/data reached 100% disk capacity, triggering immediate checkpoint panics and cascading transaction aborted failures.",
      errorSnippets: [
        { severity: "CRITICAL", snippet: 'could not write to file "base/...": No space left on device', location: "storage/postgres" },
        { severity: "CRITICAL", snippet: "PANIC: could not locate a valid checkpoint record", location: "database/checkpoint" },
        { severity: "HIGH", snippet: "connection lost while executing INSERT / UPDATE operations", location: "api/client" },
      ],
      suggestedFix: "df -h && docker system prune -af --volumes",
      correlationInsight: "All database transaction aborts, client disconnections, and replication timeouts are symptoms of the underlying Disk Full root cause.",
    };
  }

  // Fallback if silent exit
  if (isSilent) {
    const lastLine = extraction.tail[extraction.tail.length - 1] || "Process exited";
    return {
      rootCause: "Worker process terminated silently without logging explicit fatal error exceptions. An unhandled SIGTERM signal or memory ceiling caused the process to halt.",
      errorSnippets: [
        { severity: "HIGH", snippet: lastLine.slice(0, 80), location: "worker/lifecycle" },
      ],
      suggestedFix: "journalctl -u worker-service.service -n 100 --no-pager",
      correlationInsight: "Rule 2 Fallback: Inspecting tail telemetry to confirm unhandled process exit.",
    };
  }

  // Default fallback
  const firstTrigger = extraction.heartClusters[0]?.triggerLine || "Process runtime failure detected";
  return {
    rootCause: "Deployment service encountered fatal runtime errors during execution. Upstream resource limits or dependency connectivity failed.",
    errorSnippets: extraction.heartClusters.slice(0, 3).map((c) => ({
      severity: "HIGH",
      snippet: c.triggerLine,
      location: `Line ${c.triggerLineNumber}`,
    })),
    suggestedFix: "kubectl logs <pod-name> --previous --tail=100 -n default",
    correlationInsight: "Correlated error clusters across the execution pipeline.",
  };
}

// API: Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", tool: "LogDoc", version: "1.0.0" });
});

// API: Incident Presets
app.get("/api/samples", (_req, res) => {
  res.json(STANDARD_INCIDENT_SAMPLES);
});

// API: Rules & Guidelines Catalog
app.get("/api/rules-catalog", (_req, res) => {
  res.json({
    k8sExitCodes: K8S_EXIT_CODE_GUIDELINES,
    nginxConventions: NGINX_ERROR_CONVENTIONS,
  });
});

// API: Run LogDoc Analysis Pipeline with Gemini AI
app.post("/api/analyze", async (req, res) => {
  try {
    const { logText, silentFail = false, model = "gemini-3.7-flash", bypassTimestampValidation = false } = req.body;

    if (!logText || typeof logText !== "string" || logText.trim().length === 0) {
      return res.status(400).json({ error: "Log text is required. Please paste a valid log file or stream." });
    }

    // Input Validation Rule: Check for valid log timestamps before running heavy analysis
    const timestampValidation = validateLogTimestamps(logText);
    if (!timestampValidation.hasTimestamps && !bypassTimestampValidation) {
      return res.status(400).json({
        error: "Validation Rule Failed: No valid log timestamps detected in the input. LogDoc requires timestamped log data (e.g. ISO 8601, Syslog, Apache/Nginx, or Unix Epoch) to establish time-series boundaries and prevent engine crashes.",
        code: "INVALID_LOG_NO_TIMESTAMPS",
        details: "The pasted content lacks recognizable timestamp headers. Please paste actual container, application, or system logs.",
      });
    }

    // Step 1: Scrub & Sanitize (Timestamps, Progress Bars, Secrets)
    const sanitization = sanitizeLog(logText);
    const sanitizedLines = sanitization.cleanedText
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (sanitizedLines.length === 0) {
      return res.status(400).json({ error: "Log content is empty after sanitization" });
    }

    // Step 2: Feature Extraction (Head 50, Heart clusters -10/+5, Tail 100)
    const extraction = extractPipelineFeatures(sanitizedLines);

    // Rule 2: Silent Exit Fallback
    const isSilentExitTriggered = Boolean(silentFail) && !extraction.hasErrorsFound;

    // Token Economy calculation
    const rawLineCount = logText.split("\n").length;
    
    // Calculate total lines sent to LLM
    let payloadSentLines = 0;
    if (isSilentExitTriggered) {
      payloadSentLines = extraction.tail.length;
    } else {
      payloadSentLines = extraction.head.length + extraction.tail.length;
      for (const c of extraction.heartClusters) {
        payloadSentLines += c.lines.length;
      }
    }
    const tokenSavingsPercent = Math.max(0, Math.round(((rawLineCount - payloadSentLines) / Math.max(1, rawLineCount)) * 100));

    // Construct AI Prompt adhering strictly to Logic Guards and standard DevOps guidelines
    let aiPrompt = "";

    if (isSilentExitTriggered) {
      aiPrompt = `You are LogDoc, an expert DevOps root cause diagnostic engine.
The user reported a process failure, but no explicit regex error keywords (ERROR/FAIL/Exit Code) were found.
RULE APPLIED: Rule 2 (Silent Exit Analysis) - inspecting only the Tail (last 100 lines) to identify silent crashes, OOM kills, unhandled signals, SIGTERM (143), deadlock, or unexpected process dropouts.

LOG TAIL (FINAL LINES):
${extraction.tail.join("\n")}

Adhere to standard Kubernetes exit code guidelines and Nginx error conventions. Respond with strict JSON matching the schema.`;
    } else {
      const heartFormatted = extraction.heartClusters
        .map((c, i) => `--- Error Cluster #${i + 1} (Trigger Line ${c.triggerLineNumber}: ${c.triggerLine}) ---\n${c.lines.join("\n")}`)
        .join("\n\n");

      aiPrompt = `You are LogDoc, an expert DevOps root cause diagnostic engine.
Analyze the following sanitized log features extracted via the LogDoc memory-efficient pipeline.

LOGIC GUARDS RULES TO FOLLOW:
Rule 1 (State): Use the 'Head' below to understand the environment, startup config, host, ports, and version context.
Rule 3 (Correlation): Determine if multiple errors are symptoms of ONE single root cause (e.g., Disk Full, Network Down, Memory Leak, IAM Deny, Upstream Refused). Prioritize the single primary root cause over secondary cascaded symptoms.

DEVOPS DIAGNOSTIC STANDARDS:
- Standard Kubernetes Exit Codes:
  * Exit Code 137 / OOMKilled: Container exceeded memory limit. Fix: 'kubectl set resources deployment/<deployment> --limits=memory=2Gi --requests=memory=1Gi -n <namespace>'
  * Exit Code 143 / SIGTERM: Graceful pod eviction / node drain. Fix: 'kubectl get events -n <namespace> --sort-by=.metadata.creationTimestamp'
  * Exit Code 139 / SIGSEGV: Native segfault / memory corruption. Fix: 'kubectl logs <pod> --previous -n <namespace> && dmesg -T'
  * Exit Code 126: Entrypoint binary lacks execute permission. Fix: 'kubectl get pod <pod> -o yaml | grep -A 5 securityContext'
  * Exit Code 127: Command not found in PATH. Fix: 'kubectl describe pod <pod> -n <namespace> | grep -E "Command|Args|Image"'
  * Exit Code 1: Application runtime crash. Fix: 'kubectl logs <pod> --previous --tail=100 -n <namespace>'
  * CrashLoopBackOff: Repeated container crash. Fix: 'kubectl describe pod <pod> -n <namespace> && kubectl logs <pod> --previous'

- Standard Nginx Error Conventions:
  * 502 Bad Gateway: Upstream connection refused (111). Fix: 'systemctl status <upstream-service> && nginx -t && nginx -s reload'
  * 504 Gateway Timeout: Upstream response timeout (110). Fix: 'sed -i "/http {/a \\    proxy_read_timeout 120s;\\n    proxy_connect_timeout 60s;" /etc/nginx/nginx.conf && nginx -t && nginx -s reload'
  * 413 Request Entity Too Large: Payload exceeds client_max_body_size. Fix: 'echo "client_max_body_size 50M;" > /etc/nginx/conf.d/upload_size.conf && nginx -t && nginx -s reload'
  * 403 Forbidden: Directory index forbidden or file permissions denied. Fix: 'chown -R www-data:www-data /usr/share/nginx/html && chmod -R 755 /usr/share/nginx/html && nginx -t && nginx -s reload'
  * 499 Client Closed Request: Client disconnected before upstream response. Fix: 'grep -rn "proxy_ignore_client_abort" /etc/nginx/ || echo "proxy_ignore_client_abort on;" >> /etc/nginx/nginx.conf'

=== [HEAD: ENVIRONMENT & CONFIG CONTEXT (First 50 lines)] ===
${extraction.head.join("\n")}

=== [HEART: ERROR CLUSTERS (-10/+5 Context Windows, Capped to first & last 5)] ===
${heartFormatted.length > 0 ? heartFormatted : "(No explicit error keywords matched)"}

=== [TAIL: FINAL RUNTIME STATE (Last 100 lines deque)] ===
${extraction.tail.join("\n")}

Respond with strict JSON matching the schema.`;
    }

    let parsedData: any = null;

    try {
      // Call Gemini API with structured response schema
      const response = await ai.models.generateContent({
        model: model || "gemini-3.7-flash",
        contents: aiPrompt,
        config: {
          systemInstruction: `You are LogDoc, an elite DevOps log analysis AI.
You output a high-precision diagnostic report strictly adhering to standard Kubernetes exit code guidelines and Nginx error conventions.
RULES:
1. Root Cause Summary: EXACTLY 1 to 2 sentences describing the single true root cause. Never exceed 2 sentences.
2. Error Snippets: List the TOP 3 most impactful error snippets with severity (CRITICAL, HIGH, MEDIUM), the specific snippet context, and the source location/module.
3. Suggested Fix: Exactly ONE single, copy-pasteable standard shell or kubectl/nginx CLI command (e.g. 'kubectl set resources ...', 'systemctl status <upstream> && nginx -t && nginx -s reload', 'df -h && docker system prune -af'). Do not include multiple steps or markdown formatting in the command field.`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              rootCause: {
                type: Type.STRING,
                description: "Root cause summary in maximum 2 concise sentences adhering to K8s/Nginx standards.",
              },
              errorSnippets: {
                type: Type.ARRAY,
                description: "Top 3 error snippets found with severity rating.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    severity: {
                      type: Type.STRING,
                      description: "CRITICAL, HIGH, or MEDIUM",
                    },
                    snippet: {
                      type: Type.STRING,
                      description: "Key error line or symptom",
                    },
                    location: {
                      type: Type.STRING,
                      description: "File, component, pod, or module name",
                    },
                  },
                  required: ["severity", "snippet", "location"],
                },
              },
              suggestedFix: {
                type: Type.STRING,
                description: "A single copy-pasteable standard remediation shell command.",
              },
              correlationInsight: {
                type: Type.STRING,
                description: "Brief 1-sentence explanation of why symptoms correlate to this root cause.",
              },
            },
            required: ["rootCause", "errorSnippets", "suggestedFix"],
          },
        },
      });

      const responseText = response.text?.trim() || "{}";
      parsedData = JSON.parse(responseText);
    } catch (llmErr: any) {
      console.warn("LLM direct parsing fallback triggered:", llmErr?.message);
      parsedData = evaluateHeuristicRules(logText, extraction, isSilentExitTriggered);
    }

    if (!parsedData || typeof parsedData !== "object" || !parsedData.rootCause) {
      parsedData = evaluateHeuristicRules(logText, extraction, isSilentExitTriggered);
    }

    // Generate Rich ANSI Terminal representation
    const ansiCard = generateAnsiDiagnosticCard({
      rootCause: parsedData.rootCause || "Analysis completed.",
      errorSnippets: parsedData.errorSnippets || [],
      suggestedFix: parsedData.suggestedFix || "echo 'Check system logs'",
      isSilentExit: isSilentExitTriggered,
    });

    res.json({
      success: true,
      diagnostic: parsedData,
      ansiCard,
      pipelineStats: {
        rawLines: rawLineCount,
        sanitizedLines: sanitizedLines.length,
        headCount: extraction.head.length,
        heartClustersCount: extraction.heartClusters.length,
        tailCount: extraction.tail.length,
        linesSentToLLM: payloadSentLines,
        tokenSavingsPercent,
        redactionStats: sanitization.redactedTypes,
        totalRedactions: sanitization.redactionCount,
        strippedTimestamps: sanitization.strippedTimestampsCount,
        strippedProgressBars: sanitization.strippedProgressBarsCount,
        isSilentExit: isSilentExitTriggered,
      },
      extractedFeatures: {
        head: extraction.head,
        heartClusters: extraction.heartClusters,
        tail: extraction.tail,
      },
    });
  } catch (error: any) {
    console.error("LogDoc analysis error:", error);
    res.status(500).json({
      error: error.message || "Failed to analyze log with LogDoc",
    });
  }
});

// API: CLI Simulator Endpoint
app.post("/api/cli-exec", async (req, res) => {
  try {
    const { command, customLog } = req.body;
    const cmdStr = (command || "").trim();

    if (!cmdStr) {
      return res.json({ output: "logdoc: error: missing command. Run 'logdoc --help' for usage." });
    }

    if (cmdStr === "logdoc --help" || cmdStr === "logdoc -h" || cmdStr === "logdoc") {
      const helpOutput = `
Usage: logdoc [OPTIONS] COMMAND [ARGS]...

  LogDoc - DevOps Log Diagnostic CLI
  Memory-efficient streaming log analysis with Head/Heart/Tail extraction & Rich diagnostic cards.
  Standard Kubernetes exit code guidelines & Nginx error conventions enforced.

Options:
  --version                       Show version and exit.
  --help                          Show this message and exit.

Commands:
  analyze      Stream and analyze a log file or stdin.
  inspect      Inspect the sanitization diff and feature extraction buffers.
  version      Print LogDoc version information.
  rules        Display Logic Guards (Rule 1 State, Rule 2 Fallback, Rule 3 Correlation).

Examples:
  $ logdoc analyze /var/log/nginx/error.log
  $ cat kubernetes.log | logdoc analyze --silent-fail
  $ logdoc analyze app.log --model gemini-3.7-flash --json
`;
      return res.json({ output: helpOutput });
    }

    if (cmdStr === "logdoc version" || cmdStr === "logdoc --version") {
      return res.json({ output: "LogDoc v1.0.0 (Python 3.10+ Typer/Rich/LiteLLM Engine, K8s & Nginx Standard Rules)" });
    }

    if (cmdStr === "logdoc rules") {
      const rulesOutput = `
=== LogDoc Logic Guards & DevOps Conventions ===
• Rule 1 (State): Always provide 'Head' (first 50 lines) for environment/config context.
• Rule 2 (The Fallback): If no regex errors found but user flags failure, send only 'Tail' (collections.deque 100) for Silent Exit analysis.
• Rule 3 (Correlation): Determine if multiple errors are symptoms of one root cause (e.g. Disk Full, Network Down). Prioritize root cause over symptoms.
• Kubernetes Standards: Exit Code 137 (OOMKilled), 143 (SIGTERM Eviction), 139 (SIGSEGV), 126 (Perm Denied), 127 (Not Found), 1 (Runtime Crash).
• Nginx Conventions: 502 (Bad Gateway / Upstream Down), 504 (Gateway Timeout), 413 (client_max_body_size), 403 (Forbidden), 499 (Client Closed).
`;
      return res.json({ output: rulesOutput });
    }

    // Handle analyze
    if (cmdStr.startsWith("logdoc analyze") || cmdStr.includes("logdoc analyze")) {
      const isSilent = cmdStr.includes("--silent-fail");
      const targetLog = customLog || `2026-08-17T08:00:00Z [init] Service starting on 10.0.0.12:8080
2026-08-17T08:00:01Z [config] DB_HOST=10.0.0.40 DB_USER=app_prod
2026-08-17T08:00:02Z [auth] API_KEY=AKIAIOSFODNN7EXAMPLE token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.doNotLeak
[=======>             ] 45% database schema migration
2026-08-17T08:01:22Z [ERROR] connect() failed (111: Connection refused) while connecting to upstream 10.0.0.40:5432
2026-08-17T08:01:23Z [FATAL] Database connection pool initialization failed after 3 retries
2026-08-17T08:01:24Z [Exit Code] Process terminated with Exit Code 137 (OOMKilled)`;

      const sanitization = sanitizeLog(targetLog);
      const sanitizedLines = sanitization.cleanedText.split("\n").filter((l) => l.trim().length > 0);
      const extraction = extractPipelineFeatures(sanitizedLines);

      const heuristic = evaluateHeuristicRules(targetLog, extraction, isSilent);

      const card = generateAnsiDiagnosticCard({
        rootCause: heuristic.rootCause,
        errorSnippets: heuristic.errorSnippets,
        suggestedFix: heuristic.suggestedFix,
        isSilentExit: isSilent,
      });

      return res.json({ output: card });
    }

    return res.json({ output: `logdoc: unknown command '${cmdStr}'. Try 'logdoc --help'.` });
  } catch (err: any) {
    res.json({ output: `logdoc error: ${err.message}` });
  }
});

async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`LogDoc Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
