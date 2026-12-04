// PhishGuard Express API (the "E" and "N" of MERN).
// React frontend  ->  this API  ->  Python AI service (LLM / ML / RAG)  +  MongoDB (scan history)
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { createStore } = require("./store");

const PORT = Number(process.env.PORT) || 5000;
const AI_URL = (process.env.AI_SERVICE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Call the Python AI service and return its JSON.
async function ai(path, options = {}) {
  let res;
  try {
    res = await fetch(AI_URL + path, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
  } catch {
    throw new HttpError(503, `The AI service is not reachable at ${AI_URL}. Start it: cd ai-service, then python server.py`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(res.status, data.error || `AI service error ${res.status}`);
  return data;
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

async function main() {
  const store = await createStore();
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", wrap(async (_req, res) => {
    let aiOk = false;
    try { await ai("/api/status"); aiOk = true; } catch { /* reported below */ }
    res.json({ ok: true, aiService: aiOk, database: store.kind });
  }));

  app.get("/api/status", wrap(async (_req, res) => {
    res.json({ ...(await ai("/api/status")), database: store.kind });
  }));

  app.get("/api/samples", wrap(async (_req, res) => res.json(await ai("/api/samples"))));
  app.get("/api/samples/:name", wrap(async (req, res) =>
    res.json(await ai(`/api/samples/${encodeURIComponent(req.params.name)}`))));

  // Analyse an email: AI service does the work, we persist the result.
  app.post("/api/analyze", wrap(async (req, res) => {
    const { text, file_b64, filename, online } = req.body || {};
    if (!text && !file_b64) throw new HttpError(400, "Upload a file or paste an email first.");
    const out = await ai("/api/analyze", {
      method: "POST",
      body: JSON.stringify({ text, file_b64, filename, online, save_history: false }),
    });
    const a = out.assessment;
    const saved = await store.save({
      subject: out.email.subject, from: out.email.from_addr,
      verdict: a.verdict, riskScore: a.risk_score, riskLevel: a.risk_level,
      email: out.email, assessment: a, reportMarkdown: out.report_markdown,
    });
    res.json({ id: saved.id, ...out });
  }));

  // Awareness chat, grounded in a saved scan when scanId is given.
  app.post("/api/chat", wrap(async (req, res) => {
    const { question, history, scanId } = req.body || {};
    if (!question || !String(question).trim()) throw new HttpError(400, "Ask a question first.");
    let context;
    if (scanId) {
      const scan = await store.get(scanId);
      if (scan) context = { email: scan.email, assessment: scan.assessment };
    }
    res.json(await ai("/api/chat", { method: "POST", body: JSON.stringify({ question, history: history || [], context }) }));
  }));

  app.get("/api/history", wrap(async (_req, res) => res.json(await store.list(50))));
  app.get("/api/scans/:id", wrap(async (req, res) => {
    const scan = await store.get(req.params.id);
    if (!scan) throw new HttpError(404, "Scan not found");
    res.json(scan);
  }));
  app.delete("/api/history", wrap(async (_req, res) => { await store.clear(); res.json({ ok: true }); }));

  app.use("/api", (_req, _res, next) => next(new HttpError(404, "Unknown endpoint")));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: err.message || "Server error" });
  });

  app.listen(PORT, () => {
    console.log(`\n  PhishGuard API running ->  http://localhost:${PORT}/api/health`);
    console.log(`  AI service: ${AI_URL}   Database: ${store.kind}\n`);
  });
}

main().catch((e) => { console.error(e); process.exit(1); });
