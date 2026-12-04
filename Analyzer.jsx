import { useRef, useState } from "react";
import { api, fileToBase64 } from "../api.js";
import Result from "./Result.jsx";

export default function Analyzer({ online, emailText, setEmailText, result, setResult, onDone }) {
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const takeFile = (f) => { if (f) setFile(f); };

  const run = async () => {
    setError("");
    if (!file && !emailText.trim()) { setError("Upload a file or paste an email first."); return; }
    setBusy(true);
    try {
      const body = { online };
      if (file) { body.file_b64 = await fileToBase64(file); body.filename = file.name; }
      else body.text = emailText;
      setResult(await api.analyze(body));
      onDone?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h2 className="page">Analyse a suspicious email</h2>
      <div className="cols card">
        <div>
          <label className="fl">Upload .eml file (includes headers - most accurate)</label>
          <div className={"dropzone" + (drag ? " drag" : "")}
               onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
               onDragLeave={() => setDrag(false)}
               onDrop={(e) => { e.preventDefault(); setDrag(false); takeFile(e.dataTransfer.files?.[0]); }}>
            <button type="button" className="btn-outline" onClick={() => fileRef.current?.click()}>⬆ Upload</button>
            <span className="hint">200MB per file • EML, TXT</span>
            <input ref={fileRef} type="file" accept=".eml,.txt" hidden onChange={(e) => takeFile(e.target.files?.[0])} />
          </div>
          {file && (
            <div className="filechip">📄 {file.name}
              <button title="Remove" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }}>✕</button>
            </div>
          )}
        </div>
        <div>
          <label className="fl">…or paste the full email (headers + body)</label>
          <textarea value={emailText} onChange={(e) => setEmailText(e.target.value)} />
        </div>
      </div>

      <button className="primary" disabled={busy} onClick={run}>🔍 Analyse email</button>
      {busy && <div className="spinner">Parsing, checking links, querying threat intelligence, asking the AI…</div>}
      {error && <div className="error">{error}</div>}
      {result && !busy && <Result result={result} />}
    </section>
  );
}
