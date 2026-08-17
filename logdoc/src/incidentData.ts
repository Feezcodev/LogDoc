import { SampleIncident } from "./types";

export interface K8sExitCodeSpec {
  code: number | string;
  name: string;
  signal?: string;
  description: string;
  commonCauses: string[];
  remediationCommand: string;
  docUrl: string;
}

export interface NginxErrorSpec {
  status: number | string;
  name: string;
  description: string;
  commonCauses: string[];
  remediationCommand: string;
  configDirective: string;
}

export const K8S_EXIT_CODE_GUIDELINES: Record<string, K8sExitCodeSpec> = {
  "137": {
    code: 137,
    name: "OOMKilled / SIGKILL (128 + 9)",
    signal: "SIGKILL",
    description: "Container exceeded cgroup memory limit or killed by host Linux kernel OOM killer.",
    commonCauses: [
      "Process allocated memory above pod resources.limits.memory",
      "Memory leak in runtime (e.g. Node heap, JVM Old Gen, Python memory bloat)",
      "Node-level memory pressure resulting in container termination"
    ],
    remediationCommand: "kubectl set resources deployment/<deployment-name> --limits=memory=2Gi --requests=memory=1Gi -n <namespace>",
    docUrl: "https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/"
  },
  "143": {
    code: 143,
    name: "Graceful Eviction / SIGTERM (128 + 15)",
    signal: "SIGTERM",
    description: "Container received standard termination signal from kubelet during pod eviction, rolling update, node drain, or HPA scale-down.",
    commonCauses: [
      "Kubernetes rolling deployment replacement",
      "Node maintenance or cluster autoscaler node drain",
      "Pod failed readiness or liveness probes triggering graceful restart"
    ],
    remediationCommand: "kubectl get events -n <namespace> --sort-by='.metadata.creationTimestamp'",
    docUrl: "https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination"
  },
  "139": {
    code: 139,
    name: "Segmentation Fault / SIGSEGV (128 + 11)",
    signal: "SIGSEGV",
    description: "Process made invalid memory access attempt or native C/C++ binding crashed.",
    commonCauses: [
      "Native compiled library incompatibility with Alpine/musl or GLIBC",
      "Null pointer dereference or memory corruption in native extensions",
      "Corrupted binary or architecture mismatch (arm64 vs amd64)"
    ],
    remediationCommand: "kubectl logs <pod-name> --previous -n <namespace> && dmesg -T | grep -i segfault",
    docUrl: "https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/"
  },
  "126": {
    code: 126,
    name: "Command Invoked Cannot Execute",
    description: "Container entrypoint binary lacks executable permissions or UID securityContext lacks execute rights.",
    commonCauses: [
      "Missing chmod +x on entrypoint.sh script inside container image",
      "SecurityContext runAsNonRoot / runAsUser UID lacks read/execute permissions",
      "Mounted volume overrides container binary path without execute permissions"
    ],
    remediationCommand: "kubectl get pod <pod-name> -o yaml | grep -A 8 securityContext",
    docUrl: "https://kubernetes.io/docs/tasks/configure-pod-container/security-context/"
  },
  "127": {
    code: 127,
    name: "Command Not Found",
    description: "Specified entrypoint, command, or script interpreter does not exist in container image PATH.",
    commonCauses: [
      "Entrypoint specifies #!/bin/bash on Alpine images where only /bin/sh exists",
      "Binary path in pod spec (command: ['/app/start']) does not exist in the image",
      "Misconfigured PATH environment variable"
    ],
    remediationCommand: "kubectl describe pod <pod-name> -n <namespace> | grep -E 'Command|Args|Image'",
    docUrl: "https://kubernetes.io/docs/tasks/inject-data-application/define-command-argument-container/"
  },
  "1": {
    code: 1,
    name: "Container Runtime / Application Crash",
    description: "Application exited with a generic non-zero status code due to unhandled exceptions or initialization errors.",
    commonCauses: [
      "Unhandled JavaScript, Python, Java, or Go application exception",
      "Missing required environment variables or secrets at startup",
      "Database / upstream dependency connection failure on bootstrap"
    ],
    remediationCommand: "kubectl logs <pod-name> --previous --tail=100 -n <namespace>",
    docUrl: "https://kubernetes.io/docs/tasks/debug/debug-application/determine-reason-pod-failure/"
  },
  "CrashLoopBackOff": {
    code: "CrashLoopBackOff",
    name: "Kubelet Back-Off CrashLoop",
    description: "Pod continuously crashes upon startup and kubelet delays restarts exponentially.",
    commonCauses: [
      "Application exits immediately on startup (Exit code 1, 137, 127)",
      "Liveness / readiness probe immediately fails after startup",
      "Missing ConfigMap or Secret mounted as environment variable"
    ],
    remediationCommand: "kubectl describe pod <pod-name> -n <namespace> && kubectl logs <pod-name> --previous",
    docUrl: "https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/"
  }
};

export const NGINX_ERROR_CONVENTIONS: Record<string, NginxErrorSpec> = {
  "502": {
    status: 502,
    name: "502 Bad Gateway (Connection Refused / Upstream Crash)",
    description: "Nginx reverse proxy received an invalid response or connection was refused by upstream backend.",
    commonCauses: [
      "connect() failed (111: Connection refused) while connecting to upstream service",
      "Upstream process (Node.js/Gunicorn/PHP-FPM) crashed or is not running",
      "Upstream socket permission denied or listening on different port"
    ],
    remediationCommand: "systemctl status <upstream-service> && nginx -t && nginx -s reload",
    configDirective: "proxy_pass http://127.0.0.1:<port>;"
  },
  "504": {
    status: 504,
    name: "504 Gateway Timeout (Upstream Timeout)",
    description: "Upstream server failed to respond within proxy_read_timeout (default 60s).",
    commonCauses: [
      "upstream timed out (110: Connection timed out) while reading response header",
      "Long-running database query or external API call blocking upstream thread",
      "High upstream CPU load or thread deadlock"
    ],
    remediationCommand: "sed -i '/http {/a \\    proxy_read_timeout 120s;\\n    proxy_connect_timeout 60s;' /etc/nginx/nginx.conf && nginx -t && nginx -s reload",
    configDirective: "proxy_read_timeout 120s; proxy_connect_timeout 60s;"
  },
  "413": {
    status: 413,
    name: "413 Request Entity Too Large",
    description: "Client request payload exceeds Nginx client_max_body_size limit (default 1MB).",
    commonCauses: [
      "client intended to send too large body: X bytes exceeding client_max_body_size",
      "File upload or JSON batch payload exceeds configured threshold"
    ],
    remediationCommand: "echo 'client_max_body_size 50M;' > /etc/nginx/conf.d/upload_size.conf && nginx -t && nginx -s reload",
    configDirective: "client_max_body_size 50M;"
  },
  "403": {
    status: 403,
    name: "403 Forbidden",
    description: "Nginx worker lacks permission to access directory/file or directory index is forbidden.",
    commonCauses: [
      "directory index of '/var/www/html/' is forbidden (autoindex off and no index.html)",
      "File permissions deny www-data / nginx user read access",
      "deny all IP filtering block matched"
    ],
    remediationCommand: "chown -R www-data:www-data /usr/share/nginx/html && chmod -R 755 /usr/share/nginx/html && nginx -t && nginx -s reload",
    configDirective: "try_files $uri $uri/ /index.html; autoindex off;"
  },
  "499": {
    status: 499,
    name: "499 Client Closed Request",
    description: "Client closed HTTP connection while Nginx was waiting for upstream response.",
    commonCauses: [
      "Browser or client timeout shorter than server processing time",
      "User refreshed or navigated away before API call finished",
      "Upstream slow response caused client-side abort"
    ],
    remediationCommand: "grep -rn 'proxy_ignore_client_abort' /etc/nginx/ || echo 'proxy_ignore_client_abort on;' >> /etc/nginx/nginx.conf",
    configDirective: "proxy_ignore_client_abort on;"
  },
  "500_worker": {
    status: 500,
    name: "Worker Connections Exhausted",
    description: "Nginx worker reached max concurrent connection limit.",
    commonCauses: [
      "worker_connections are not enough while connecting to upstream",
      "Sudden traffic spike or high number of keep-alive connections"
    ],
    remediationCommand: "sed -i 's/worker_connections [0-9]*/worker_connections 4096/' /etc/nginx/nginx.conf && nginx -t && nginx -s reload",
    configDirective: "events { worker_connections 4096; }"
  }
};

export const STANDARD_INCIDENT_SAMPLES: SampleIncident[] = [
  {
    id: "k8s_oom_cascade",
    title: "Kubernetes Exit Code 137 (OOMKilled & CrashLoopBackOff)",
    category: "Kubernetes / Infrastructure",
    description: "App container hits cgroup memory limit, triggers kernel SIGKILL (137) followed by kubelet CrashLoopBackOff.",
    silentFail: false,
    log: `2026-08-17T08:12:01.124Z [bootstrap] Starting PaymentGateway microservice v2.4.19 on node gke-prod-pool-1
2026-08-17T08:12:01.125Z [config] Loaded configuration: MEMORY_LIMIT=1024Mi POD_NAME=payment-service-7bc89df69-x9k2p
2026-08-17T08:12:01.126Z [env] HOSTNAME=payment-service-7bc89df69-x9k2p NAMESPACE=production
2026-08-17T08:12:01.128Z [db] Connecting to cluster pool 10.244.3.112:5432 with pool_size=50
2026-08-17T08:12:01.130Z [auth] Initializing JWT validator with public key id 8f4a12bc-9d33-41a2-b91c-76e93810a901
2026-08-17T08:12:01.140Z [metrics] Prometheus exporter listening on 10.244.3.112:9090
2026-08-17T08:12:01.200Z [ready] Health check server listening on :8080
2026-08-17T08:14:22.400Z [info] Processing transaction batch id c39b28a1-5582-4bf1-a477-d58602b9e144
2026-08-17T08:14:22.405Z [info] Batch size: 10,000 ledger records
2026-08-17T08:14:30.110Z [warn] High heap memory watermark reached: 1018MB / 1024MB
2026-08-17T08:14:31.002Z [error] JavaScript heap out of memory. Allocation failed - JavaScript heap limit exceeded
2026-08-17T08:14:31.015Z [kernel] cgroup out of memory: Killed process 4118 (node) total-vm:1894200kB, anon-rss:1048576kB
2026-08-17T08:14:31.020Z [kubelet] Container payment-gateway failed with Exit Code 137 (OOMKilled)
2026-08-17T08:14:32.100Z [kubelet] Back-off 10s restarting failed container=payment-gateway pod=payment-service-7bc89df69-x9k2p
2026-08-17T08:14:45.000Z [kubelet] Error: CrashLoopBackOff: back-off 20s restarting failed container=payment-gateway`,
  },
  {
    id: "nginx_502_bad_gateway",
    title: "Nginx 502 Bad Gateway (111: Connection Refused Upstream)",
    category: "Nginx / Reverse Proxy",
    description: "Nginx fails to reverse-proxy client traffic because the upstream backend service is down or crashed.",
    silentFail: false,
    log: `2026-08-17T09:00:00Z [info] 1241#1241: Using 32768KiB shared memory zone "one"
2026-08-17T09:00:01Z [notice] 1241#1241: nginx/1.24.0 (Ubuntu) started successfully
2026-08-17T09:00:02Z [notice] 1242#1242: start worker processes (pid 1243, 1244)
2026-08-17T09:05:10Z [error] 1243#1243: *1042 connect() failed (111: Connection refused) while connecting to upstream, client: 198.51.100.44, server: api.company.io, request: "POST /api/v1/checkout HTTP/1.1", upstream: "http://127.0.0.1:4000/api/v1/checkout", host: "api.company.io"
2026-08-17T09:05:11Z [error] 1243#1243: *1043 connect() failed (111: Connection refused) while connecting to upstream, client: 198.51.100.82, server: api.company.io, request: "GET /api/v1/user/profile HTTP/1.1", upstream: "http://127.0.0.1:4000/api/v1/user/profile", host: "api.company.io"
2026-08-17T09:05:12Z [warn] 1244#1244: *1044 upstream server http://127.0.0.1:4000 temporarily disabled while connecting to upstream
2026-08-17T09:05:12Z [info] 1244#1244: *1044 "POST /api/v1/checkout HTTP/1.1" 502 559 "-" "Mozilla/5.0"`,
  },
  {
    id: "nginx_413_payload_too_large",
    title: "Nginx 413 Request Entity Too Large (client_max_body_size)",
    category: "Nginx / Web Server",
    description: "User file upload rejected because payload size exceeds the configured Nginx client_max_body_size directive.",
    silentFail: false,
    log: `2026-08-17T07:15:00Z [notice] 884#884: nginx/1.24.0 worker process 885 started
2026-08-17T07:15:01Z [info] 885#885: client 203.0.113.19 connected to 10.0.0.5:443
2026-08-17T07:18:22Z [error] 885#885: *412 client intended to send too large body: 14829104 bytes, client: 203.0.113.19, server: upload.company.com, request: "POST /v2/media/upload HTTP/1.1", host: "upload.company.com:443"
2026-08-17T07:18:22Z [info] 885#885: *412 HTTP response status 413 Request Entity Too Large sent to client 203.0.113.19`,
  },
  {
    id: "nginx_504_gateway_timeout",
    title: "Nginx 504 Gateway Timeout (110: Connection Timed Out)",
    category: "Nginx / Reverse Proxy",
    description: "Upstream database query blocks worker thread, causing Nginx proxy_read_timeout to expire with HTTP 504.",
    silentFail: false,
    log: `2026-08-17T03:00:00Z [notice] 512#512: nginx/1.24.0 started with proxy buffering enabled
2026-08-17T03:01:00Z [info] 513#513: *204 client 192.0.2.10 sending GET /reports/analytics/quarterly
2026-08-17T03:02:00Z [error] 513#513: *204 upstream timed out (110: Connection timed out) while reading response header from upstream, client: 192.0.2.10, server: reports.internal, request: "GET /reports/analytics/quarterly HTTP/1.1", upstream: "http://10.244.2.80:8000/reports/analytics/quarterly", host: "reports.internal"
2026-08-17T03:02:00Z [info] 513#513: *204 "GET /reports/analytics/quarterly HTTP/1.1" 504 569 "-" "Python-requests/2.31.0"`,
  },
  {
    id: "k8s_sigterm_143",
    title: "Kubernetes Exit Code 143 (SIGTERM Eviction / Node Drain)",
    category: "Kubernetes / Lifecycle",
    description: "Kubelet initiates node drain or scale-down, sending SIGTERM (Exit Code 143) to gracefully shut down pods.",
    silentFail: true,
    log: `2026-08-17T06:00:00Z [worker] Started event processor pod event-worker-84f7b686d4-ptm5z on node-pool-spot-2
2026-08-17T06:00:01Z [worker] Subscribed to topic orders.v1 with consumer group prod-order-workers
2026-08-17T06:24:10Z [kubelet] Node node-pool-spot-2 cordoned and drained for cluster maintenance
2026-08-17T06:24:11Z [kubelet] Sending SIGTERM to container event-worker in pod event-worker-84f7b686d4-ptm5z
2026-08-17T06:24:12Z [worker] Received SIGTERM signal (15). Initiating graceful shutdown of consumers...
2026-08-17T06:24:15Z [worker] Flushed pending offsets to broker. Exiting cleanly.
2026-08-17T06:24:16Z [kubelet] Container event-worker stopped with Exit Code 143`,
  },
  {
    id: "disk_full_correlation",
    title: "PostgreSQL Disk Full Root Cause with 100s of Symptom Errors",
    category: "Database / Storage",
    description: "Demonstrates Rule 3: LLM isolates the single root cause (Disk Full on /var/lib/postgresql/data) above the hundreds of cascaded write and sync failures.",
    silentFail: false,
    log: `2026-08-17T04:00:00Z [system] Postgres engine 16.2 initialized on host db-primary-01
2026-08-17T04:00:00Z [config] max_connections = 300, shared_buffers = 4GB, work_mem = 64MB
2026-08-17T04:00:01Z [network] Listening on 192.168.1.50:5432
2026-08-17T04:00:02Z [auth] Client authenticated with apiKey=AKIAIOSFODNN7EXAMPLE
2026-08-17T04:15:20Z [checkpoint] starting checkpoint: time
2026-08-17T04:15:22Z [kernel] Filesystem /var/lib/postgresql/data is 100% full (0 bytes remaining, inode limit reached)
2026-08-17T04:15:22Z [ERROR] could not write to file "base/16384/2613": No space left on device
2026-08-17T04:15:22Z [PANIC] could not locate a valid checkpoint record
2026-08-17T04:15:23Z [FATAL] the database system is shutting down
2026-08-17T04:15:23Z [ERROR] connection lost while executing INSERT INTO audit_logs (id, payload) VALUES ('f47ac10b-58cc-4372-a567-0e02b2c3d479', 'data')
2026-08-17T04:15:23Z [ERROR] connection lost while executing UPDATE users SET last_login = NOW() WHERE id = 42
2026-08-17T04:15:24Z [FAIL] client request rejected: server closed the connection unexpectedly
2026-08-17T04:15:25Z [FAIL] replication stream failed: broken pipe on 192.168.1.51:5432
2026-08-17T04:15:26Z [Exit Code] Process postgres terminated with exit code 1`,
  },
  {
    id: "silent_exit_fallback",
    title: "Silent Worker Process Exit (Rule 2 Fallback)",
    category: "Worker / Background Job",
    description: "Demonstrates Rule 2: No explicit ERROR or FAIL words appear in logs, but the worker silently vanishes at the end due to an unhandled SIGTERM.",
    silentFail: true,
    log: `2026-08-17T07:00:00Z [worker-1] Celery worker cluster started concurrency=8
2026-08-17T07:00:01Z [worker-1] Registered tasks: [tasks.process_video, tasks.send_notifications, tasks.cleanup_temp]
2026-08-17T07:00:02Z [worker-1] Connected to Redis broker redis://10.0.0.15:6379/0
2026-08-17T07:00:05Z [worker-1] Received task tasks.process_video[a8098c1a-f86e-11da-bd1a-00112444be1e]
2026-08-17T07:05:12Z [worker-1] Task tasks.process_video completed in 307.2s
2026-08-17T07:05:15Z [worker-1] Received task tasks.send_notifications[7e8b9192-3c12-4211-9a74-d2e817bc8201]
2026-08-17T07:05:16Z [worker-1] Notification batch dispatched to 150 recipients
2026-08-17T07:06:00Z [system] Received signal SIGTERM from pid 1
2026-08-17T07:06:01Z [worker-1] Warm shutdown initiated. Waiting for active tasks to finish...
2026-08-17T07:06:02Z [worker-1] Worker process 8812 closing channels
2026-08-17T07:06:03Z [worker-1] Subprocess exited cleanly with signal 15`,
  },
];
