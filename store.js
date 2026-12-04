// Scan storage. Uses MongoDB (mongoose) when MONGO_URI is set and reachable,
// otherwise falls back to a JSON file so the app always works.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const LIGHT = (r) => ({
  id: r.id, createdAt: r.createdAt, subject: r.subject, from: r.from,
  verdict: r.verdict, riskScore: r.riskScore, riskLevel: r.riskLevel,
});

class FileStore {
  constructor(file) {
    this.kind = "file";
    this.file = file;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.rows = [];
    try { this.rows = JSON.parse(fs.readFileSync(file, "utf8")); } catch { /* new file */ }
  }
  _flush() { fs.writeFileSync(this.file, JSON.stringify(this.rows)); }
  async save(rec) {
    const row = { ...rec, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    this.rows.push(row);
    this.rows = this.rows.slice(-500);
    this._flush();
    return row;
  }
  async list(limit = 50) { return this.rows.slice(-limit).reverse().map(LIGHT); }
  async get(id) { return this.rows.find((r) => r.id === id) || null; }
  async clear() { this.rows = []; this._flush(); }
}

class MongoStore {
  constructor(mongoose) {
    this.kind = "mongodb";
    const { Schema } = mongoose;
    const scanSchema = new Schema({
      createdAt: { type: Date, default: Date.now },
      subject: String, from: String, verdict: String, riskScore: Number, riskLevel: String,
      email: Schema.Types.Mixed, assessment: Schema.Types.Mixed, reportMarkdown: String,
    }, { minimize: false });
    this.Scan = mongoose.models.Scan || mongoose.model("Scan", scanSchema);
  }
  _plain(doc) { const { _id, __v, ...rest } = doc; return { id: String(_id), ...rest }; }
  async save(rec) { return this._plain((await this.Scan.create(rec)).toObject()); }
  async list(limit = 50) {
    const rows = await this.Scan.find({}, "-email -assessment -reportMarkdown").sort({ createdAt: -1 }).limit(limit).lean();
    return rows.map((r) => LIGHT(this._plain(r)));
  }
  async get(id) {
    try { const d = await this.Scan.findById(id).lean(); return d ? this._plain(d) : null; } catch { return null; }
  }
  async clear() { await this.Scan.deleteMany({}); }
}

async function createStore() {
  const uri = (process.env.MONGO_URI || "").trim();
  if (uri) {
    try {
      const mongoose = require("mongoose");
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
      console.log("MongoDB connected.");
      return new MongoStore(mongoose);
    } catch (e) {
      console.warn(`MongoDB unavailable (${e.message}). Using the local JSON file store instead.`);
    }
  } else {
    console.log("MONGO_URI not set - using the local JSON file store (backend/data/scans.json).");
  }
  return new FileStore(path.join(__dirname, "data", "scans.json"));
}

module.exports = { createStore };
