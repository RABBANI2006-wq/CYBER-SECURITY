import { useEffect, useState } from "react";
import { api } from "../api.js";

const fmt = (d) => {
  const t = new Date(d), p = (n) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())} ${p(t.getHours())}:${p(t.getMinutes())}`;
};

const riskLevel = (n) => (n >= 75 ? "Critical" : n >= 50 ? "High" : n >= 25 ? "Medium" : n >= 10 ? "Low" : "Minimal");

export default function History({ onOpen }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  const load = () => api.history().then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const clear = async () => {
    if (!window.confirm("Delete all saved scans?")) return;
    await api.clearHistory(); load();
  };

  return (
    <section>
      <h2 className="page">Scan history</h2><br />
      {error && <div className="error">{error}</div>}
      {rows && rows.length === 0 && <p>No scans yet.</p>}
      {rows && rows.length > 0 && (
        <>
          <table>
            <thead><tr><th>time</th><th>subject</th><th>from</th><th>verdict</th><th>risk</th><th></th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td>{fmt(r.createdAt)}</td><td>{r.subject}</td><td>{r.from}</td>
                <td>{r.verdict}</td><td><span className={"badge " + riskLevel(r.riskScore)}>{r.riskScore}</span></td>
                <td><button className="link" onClick={() => onOpen(r.id)}>Open</button></td>
              </tr>
            ))}</tbody>
          </table>
          <p style={{ marginTop: 16 }}><button className="link danger" onClick={clear}>Clear history</button></p>
        </>
      )}
    </section>
  );
}
