"""
Pipeline verification test for LogDoc
"""
from logdoc.sanitizer import sanitize_line
from logdoc.extractor import LogStreamExtractor

sample_log = [
    "2026-08-17T08:00:00Z [init] Starting node app on 10.0.0.15:3000",
    "2026-08-17T08:00:01Z [auth] API_KEY=AKIAIOSFODNN7EXAMPLE id=4a20b080-87a7-47b2-a42e-13c53a6e9a8f",
    "[=====>              ] 30% downloading schema",
    "2026-08-17T08:00:02Z [info] Pre-error line 1",
    "2026-08-17T08:00:03Z [ERROR] failed to connect to database host 192.168.1.50:5432",
    "2026-08-17T08:00:04Z [info] Post-error line 1",
    "2026-08-17T08:00:05Z [Exit Code] Process terminated with Exit Code 137",
]

def test_pipeline():
    extractor = LogStreamExtractor(max_head=50, tail_deque_len=100)
    result = extractor.process_stream(iter(sample_log))
    print(f"Total lines streamed: {result.total_lines_streamed}")
    print(f"Head lines: {len(result.head)}")
    print(f"Heart clusters: {len(result.heart_clusters)}")
    print(f"Tail lines: {len(result.tail)}")
    print(f"Redactions: {result.total_redactions}")
    assert result.has_errors is True
    print("Pipeline test successful!")

if __name__ == "__main__":
    test_pipeline()
