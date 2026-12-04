> **This folder is the AI service** (LLM / RAG / ML engine) of the MERN app. Full setup is in the root `README.md`.
> Quick run: `python server.py` then open http://localhost:8000 (simple built-in UI) — the React app talks to it through the Express backend.

# PhishGuard — AI-Based Phishing Email Analysis & Cybersecurity Awareness Assistant

**PS 41 · Generative AI Hackathon · Alliance School of Advanced Computing**
Team: Royce Biju Thomas (lead), Shane Rabbani, Chetan Kumar, Sharjil Ahmed

PhishGuard analyses a suspicious email and explains — in plain language — whether it is phishing, **why**, and **what to do**.
It follows a hybrid design: rule-based checks, an ML classifier and live threat intelligence collect **evidence**; a RAG-grounded LLM turns that evidence into an **explanation** and may adjust the score by at most ±15.

> Review 2 status: partially working prototype (Python + Streamlit). The React/Node front end from the Review 1 architecture is planned for Review 3.

---

## Features (implemented)
| Module | What it does | File |
|---|---|---|
| Email parser | Reads `.eml` or pasted text; extracts headers, body, HTML links (with visible text), form targets, attachments | `phishguard/parser.py` |
| Header & sender checks | SPF / DKIM / DMARC results, Reply-To & Return-Path mismatch, display-name brand spoofing, official roles on free mail, look-alike sender domains | `phishguard/indicators.py` |
| Social-engineering detection | Urgency, fear, credential/OTP requests, payment fraud, authority, secrecy, rewards, generic greeting, embedded forms | `phishguard/indicators.py` |
| Attachment checks | Executables, double extensions (`.pdf.html`), macro Office files, HTML/SVG, archives | `phishguard/indicators.py` |
| URL analysis | Look-alike / homoglyph / punycode domains, brand-in-subdomain, link-text mismatch, IP hosts, shorteners, risky TLDs, `@` trick, open redirects | `phishguard/urls.py` |
| ML classifier | scikit-learn TF-IDF + logistic regression, phishing probability as one signal | `phishguard/classifier.py`, `train_classifier.py` |
| Threat intelligence | Local blocklist/allowlist, RDAP domain age, OpenPhish feed, URLhaus, Google Safe Browsing, VirusTotal (cached; fails safely) | `phishguard/threat_intel.py` |
| RAG knowledge base | 16 entries (MITRE ATT&CK phishing techniques, SPF/DKIM/DMARC, URL tricks, incident response) retrieved by TF-IDF similarity | `kb/phishing_knowledge.md`, `phishguard/knowledge_base.py` |
| LLM reasoning | Claude, any OpenAI-compatible API (Groq, Gemini, OpenAI) or local Ollama; JSON output; offline template fallback | `phishguard/llm.py` |
| Scoring & guardrails | Diminishing-returns score 0–100, LLM adjustment clamped to ±15, email treated as untrusted input, JSON validation | `phishguard/analyzer.py` |
| Web app | Upload/paste, colour-coded verdict, red flags, evidence tables, threat intel results, RAG sources, report download, awareness chat, scan history | `app.py` |
| CLI | Batch-analyse files, write JSON + Markdown reports | `cli.py` |

## Quick start (recommended: backend + frontend, one command)
Use **Python 3.11 or 3.12** (3.15 pre-release breaks NumPy/scikit-learn).

**Windows:** double-click `run.bat`  (or run it in PowerShell: `.\run.bat`)

**Manual / Mac / Linux:**
```bash
python -m venv .venv
.venv\Scripts\activate            # Mac/Linux: source .venv/bin/activate
pip install -r requirements.txt
python server.py                   # open http://localhost:8000
```
Options: `python server.py --port 9000 --offline`

Architecture: `server.py` is the backend (JSON API: `/api/analyze`, `/api/chat`, `/api/samples`, `/api/history`, `/api/status`), `static/` is the browser UI (HTML/CSS/JS) served by it, and `phishguard/` is the analysis engine. No Streamlit needed.

## Alternative: Streamlit UI
```bash
pip install -r requirements-streamlit.txt
python -m streamlit run app.py
```

Command line:
```bash
python cli.py samples/*.eml --json outputs/sample_outputs
```

## Configure the LLM (optional — the app works offline without one)
Fill **one** option in `.env`:
- **Claude:** `ANTHROPIC_API_KEY`
- **OpenAI-compatible (Groq, Gemini, OpenAI):** `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`
- **Local & private:** install [Ollama](https://ollama.com), run `ollama pull llama3.1`, set `OLLAMA_MODEL=llama3.1`

Without a key, the explanation is produced by a deterministic template (label shown as "Offline template").

## Threat intelligence keys (optional, free tiers)
`VIRUSTOTAL_API_KEY`, `GOOGLE_SAFE_BROWSING_KEY`, `URLHAUS_AUTH_KEY`. RDAP domain age and the OpenPhish feed need no key.
Only URLs and domains are sent to these services — never the email body.

## Training the ML classifier on real emails
1. Download the Kaggle **"Phishing Email Dataset"** (Naser Abdullah Alam — merges Enron, Ling, CEAS, Nazario, Nigerian, SpamAssassin).
2. Put the CSV in `data/` and run:
```bash
python train_classifier.py --data data/phishing_email.csv
```
The script removes duplicates **before** splitting, splits 70/15/15 (stratified), prints precision / recall / F1 and saves `models/phish_clf.joblib` and `outputs/classifier_metrics.json`.

The bundled model was trained on `data/synthetic_dev_set.csv` **for development only** (flagged as a demo model in the UI). That set is template-based: after de-duplication only 255 of 1,000 rows are unique, so its scores are not meaningful.

## Tests
```bash
python -m pytest -q        # 23 tests: parser, URL checks, scoring, RAG, end-to-end samples, LLM guardrails
```
Includes a prompt-injection test: a fake LLM that answers "Safe, −100" is clamped to −15 and the email stays flagged.

## Sample inputs and outputs
- `samples/` — 8 fictional emails (5 phishing incl. a prompt-injection attempt, 3 genuine)
- `outputs/sample_outputs/` — JSON + Markdown report for each
- `outputs/sample_results_summary.csv` — one-line result per sample
- `docs/screenshots/` — UI screenshots

## Project structure
```
app.py                 Streamlit web app
cli.py                 command-line analyser
train_classifier.py    ML training script
phishguard/            parser, indicators, urls, threat_intel, classifier, knowledge_base, llm, analyzer, report
kb/                    RAG knowledge base, blocklist, allowlist
samples/               sample .eml inputs
outputs/               generated reports and metrics
models/                trained classifier
tests/                 pytest suite
tools/                 sample generator, screenshot script
```

## Module ownership
| Member | Modules |
|---|---|
| Royce Biju Thomas | `llm.py`, `knowledge_base.py`, `kb/`, `analyzer.py` (scoring, guardrails), integration |
| Shane Rabbani | `parser.py`, `indicators.py` (headers, social engineering, attachments) |
| Chetan Kumar | `urls.py`, `threat_intel.py`, `classifier.py`, `train_classifier.py` |
| Sharjil Ahmed | `app.py`, `cli.py`, `report.py`, datasets, tests and evaluation |

## Known limitations / next steps
- Classifier must be retrained on real data before reporting metrics.
- Image-only emails and QR-code phishing are not yet analysed (OCR is future work).
- Links and attachments are analysed statically, never opened.
- React/Node/MongoDB front end and full evaluation (ablation study) planned for Review 3.
