# LogDoc 🪵🔍

> **Automated DevOps Log Parsing, Error Identification & Diagnostic Tool**

LogDoc is an AI-powered diagnostic application designed to analyze complex infrastructure logs, trace deployment errors, inspect pipelines, and accelerate root-cause analysis for DevOps engineers.

---

## 🎯 Aim & Mission

During modern CI/CD pipelines and microservice deployments, reading through thousands of lines of raw system logs leads to extended Mean Time to Resolution (MTTR). **LogDoc** bridges this gap by automatically parsing log streams, surfacing relevant stack traces, and presenting actionable diagnostic summaries with actionable remediation steps.

---

## 💡 How LogDoc Helps

* **Fast-Track Troubleshooting:** Instantly isolate critical failures out of noise.
* **Pipeline Visibility:** Inspect CI/CD steps and pinpoint failing stages.
* **AI Diagnostics:** Leverages Google Gemini to deliver context-aware fixes and root-cause breakdowns.
* **DevOps Workflow Ready:** Integrates cleanly into local terminal and container environments.

---

## 🛠 Step-by-Step Environment Setup & Deployment

Here is the step-by-step workflow used to configure and deploy this repository on Linux/WSL:

1. **Export & Extraction:** Exported the application boilerplate from Google AI Studio and extracted it locally into WSL (`Ubuntu`).
2. **Version Control Initialization:**
   ```bash
   git init
   git add .
   git commit -m "Initial commit for LogDoc DevOps diagnostic web app"