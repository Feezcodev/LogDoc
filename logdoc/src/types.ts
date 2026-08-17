export interface ErrorSnippet {
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | string;
  snippet: string;
  location: string;
}

export interface DiagnosticData {
  rootCause: string;
  errorSnippets: ErrorSnippet[];
  suggestedFix: string;
  correlationInsight?: string;
}

export interface RedactionStats {
  [key: string]: number;
}

export interface PipelineStats {
  rawLines: number;
  sanitizedLines: number;
  headCount: number;
  heartClustersCount: number;
  tailCount: number;
  linesSentToLLM: number;
  tokenSavingsPercent: number;
  redactionStats: RedactionStats;
  totalRedactions: number;
  strippedTimestamps: number;
  strippedProgressBars: number;
  isSilentExit: boolean;
}

export interface ErrorClusterItem {
  startIndex: number;
  endIndex: number;
  triggerLineNumber: number;
  triggerLine: string;
  lines: string[];
}

export interface ExtractedFeatures {
  head: string[];
  heartClusters: ErrorClusterItem[];
  tail: string[];
}

export interface LogDocAnalysisResponse {
  success: boolean;
  diagnostic: DiagnosticData;
  ansiCard: string;
  pipelineStats: PipelineStats;
  extractedFeatures: ExtractedFeatures;
}

export interface SampleIncident {
  id: string;
  title: string;
  category: string;
  description: string;
  silentFail: boolean;
  log: string;
}
