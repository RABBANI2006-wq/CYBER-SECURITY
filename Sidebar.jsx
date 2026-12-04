import { useEffect, useState } from "react";
import { api } from "../api.js";

export default function Sidebar({ status, error, online, setOnline, setEmailText, sample, setSample, onSampleLoaded }) {
  const [samples, setSamples] = useState([]);

  useEffect(() => { api.samples().then(setSamples).catch(() => {}); }, []);

  const pick = async (e) => {
    const name = e.target.value;
    setSample(name);
    if (name === "—") { setEmailText(""); return; }
    const s = await api.sample(name);
    setEmailText(s.text);
    onSampleLoaded?.();
  };

  return (
    <aside className="side">
      <div className="logo"><div className="mark">🛡️</div><h1>PhishGuard</h1></div>
      <div className="caption">PS 41 · AI-Based Phishing Email Analysis &amp; Cybersecurity Awareness Assistant</div>

      <label className="toggle">
        <input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} />
        <span className="track" />
        <span>Live threat intelligence <span className="help" title="Query RDAP, OpenPhish and (with API keys) VirusTotal, Safe Browsing, URLhaus">?</span></span>
      </label>

      <h3>System status</h3>
      {error && <div className="err-text">{error}</div>}
      {!status && !error && <p className="muted">Loading…</p>}
      {status && (
        <>
          <p className="status-line"><b>LLM:</b> {status.llm}</p>
          <p className="status-line"><b>ML classifier:</b> {status.ml_available ? "loaded" : "not trained"}{status.ml_available && status.ml_demo_model ? " (demo model)" : ""}</p>
          <p className="status-line"><b>Threat intel:</b></p>
          <div>
            {Object.entries(status.threat_intel).map(([name, on]) => (
              <span key={name} className={"pill " + (on ? "on" : "off")}><i />{name}</span>
            ))}
          </div>
        </>
      )}

      <hr />
      <label className="field" htmlFor="sample">Load a sample email</label>
      <select id="sample" value={sample} onChange={pick}>
        <option value="—">—</option>
        {samples.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </aside>
  );
}
