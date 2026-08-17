"""
Step 2: Memory-Efficient Feature Extraction
- Streams the log line-by-line.
- Tail: collections.deque(maxlen=100) keeps the last 100 lines.
- Head: First 50 lines.
- Heart: Lines with ERROR, FAIL, or Exit Code with -10/+5 context windows, capped to first 5 and last 5 clusters.
"""

from collections import deque
from dataclasses import dataclass
import re
from typing import Dict, Iterator, List, Optional, Tuple

from logdoc.sanitizer import sanitize_line

# Error trigger keyword regex
ERROR_TRIGGER_REGEX = re.compile(
    r"\b(?:ERROR|FAIL|FAILED|FATAL|EXCEPTION|CRITICAL|PANIC|Exit Code|exit code\s*:\s*[1-9]\d*|exit status\s*[1-9]\d*)\b",
    re.IGNORECASE,
)


@dataclass
class ErrorCluster:
    trigger_line_number: int
    trigger_line: str
    start_index: int
    end_index: int
    lines: List[str]


@dataclass
class ExtractionResult:
    head: List[str]
    heart_clusters: List[ErrorCluster]
    tail: List[str]
    total_lines_streamed: int
    total_redactions: Dict[str, int]
    has_errors: bool
    timestamps_found_count: int = 0


class LogStreamExtractor:
    """
    Streaming extractor using collections.deque(maxlen=100) to keep memory O(1)
    relative to huge gigabyte-scale log files.
    """

    def __init__(self, max_head: int = 50, tail_deque_len: int = 100):
        self.max_head = max_head
        # The Tail: collections.deque(maxlen=100) keeps the last 100 lines constantly in memory
        self.tail_deque: deque[str] = deque(maxlen=tail_deque_len)
        self.head_lines: List[str] = []
        
        # Sliding ring buffer for capturing -10 lines before error
        self.pre_error_buffer: deque[Tuple[int, str]] = deque(maxlen=10)
        
        # Tracking active error clusters
        self.raw_clusters: List[Tuple[int, int, int, str]] = []  # (trigger_idx, start_idx, end_idx, trigger_line)
        self.active_post_window: int = 0
        self.current_cluster_start: Optional[int] = None
        self.current_cluster_trigger: Optional[Tuple[int, str]] = None
        
        # Storing all lines that belong to error clusters without buffering entire file
        self.cluster_line_store: Dict[int, str] = {}
        
        self.line_counter: int = 0
        self.timestamps_found: int = 0
        self.redaction_totals: Dict[str, int] = {}

    def process_stream(self, line_iterator: Iterator[str]) -> ExtractionResult:
        """
        Process stream line-by-line memory efficiently.
        """
        for raw_line in line_iterator:
            # Check for timestamps prior to sanitization
            if sanitize_line.__globals__["TIMESTAMP_REGEX"].search(raw_line):
                self.timestamps_found += 1

            sanitized_line, redactions = sanitize_line(raw_line)
            
            # Aggregate redactions
            for k, v in redactions.items():
                self.redaction_totals[k] = self.redaction_totals.get(k, 0) + v
                
            if not sanitized_line:
                continue
                
            line_idx = self.line_counter
            self.line_counter += 1
            
            # 1. Head Extraction (First 50 lines)
            if line_idx < self.max_head:
                self.head_lines.append(sanitized_line)
                
            # 2. Tail Deque (Last 100 lines)
            self.tail_deque.append(sanitized_line)
            
            # 3. Heart Extraction (Lines matching ERROR, FAIL, Exit Code)
            is_error = bool(ERROR_TRIGGER_REGEX.search(sanitized_line))
            
            if is_error:
                # Calculate start window (10 lines before)
                start_window = max(0, line_idx - 10)
                end_window = line_idx + 5
                
                # Store the buffered pre-error lines
                for pre_idx, pre_line in self.pre_error_buffer:
                    self.cluster_line_store[pre_idx] = pre_line
                    
                self.cluster_line_store[line_idx] = sanitized_line
                self.raw_clusters.append((line_idx, start_window, end_window, sanitized_line))
                self.active_post_window = max(self.active_post_window, end_window)
            else:
                # If we are within the +5 lines post-window of a recent error
                if line_idx <= self.active_post_window:
                    self.cluster_line_store[line_idx] = sanitized_line
                    
            # Push to sliding pre-error buffer
            self.pre_error_buffer.append((line_idx, sanitized_line))

        # Merge overlapping clusters
        merged_clusters = self._merge_clusters()
        
        # CAP: Keep first 5 and last 5 clusters to protect LLM token limit
        capped_clusters = self._cap_clusters(merged_clusters)

        return ExtractionResult(
            head=self.head_lines,
            heart_clusters=capped_clusters,
            tail=list(self.tail_deque),
            total_lines_streamed=self.line_counter,
            total_redactions=self.redaction_totals,
            has_errors=len(merged_clusters) > 0,
            timestamps_found_count=self.timestamps_found,
        )

    def _merge_clusters(self) -> List[ErrorCluster]:
        if not self.raw_clusters:
            return []

        sorted_raw = sorted(self.raw_clusters, key=lambda x: x[1])
        merged: List[ErrorCluster] = []
        
        cur_trigger_idx, cur_start, cur_end, cur_trigger = sorted_raw[0]

        for trig_idx, start, end, trig_line in sorted_raw[1:]:
            if start <= cur_end + 2:
                # Overlap
                cur_end = max(cur_end, end)
            else:
                lines = [
                    self.cluster_line_store[i]
                    for i in range(cur_start, min(cur_end + 1, self.line_counter))
                    if i in self.cluster_line_store
                ]
                merged.append(ErrorCluster(
                    trigger_line_number=cur_trigger_idx + 1,
                    trigger_line=cur_trigger,
                    start_index=cur_start,
                    end_index=cur_end,
                    lines=lines
                ))
                cur_trigger_idx, cur_start, cur_end, cur_trigger = trig_idx, start, end, trig_line

        # Push final
        lines = [
            self.cluster_line_store[i]
            for i in range(cur_start, min(cur_end + 1, self.line_counter))
            if i in self.cluster_line_store
        ]
        merged.append(ErrorCluster(
            trigger_line_number=cur_trigger_idx + 1,
            trigger_line=cur_trigger,
            start_index=cur_start,
            end_index=cur_end,
            lines=lines
        ))

        return merged

    def _cap_clusters(self, clusters: List[ErrorCluster]) -> List[ErrorCluster]:
        """
        CAP: Only keep the first 5 and last 5 error clusters to stay within LLM token limits.
        """
        if len(clusters) <= 10:
            return clusters
        return clusters[:5] + clusters[-5:]
