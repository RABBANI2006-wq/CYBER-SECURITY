const COLORS = { Critical: "#E5384F", High: "#F2772E", Medium: "#F5A623", Low: "#16A77A", Minimal: "#12A3A0" };
const GRADS = {
  Critical: "linear-gradient(135deg,#e5384f,#9b1d5a)",
  High: "linear-gradient(135deg,#f2772e,#e5384f)",
  Medium: "linear-gradient(135deg,#f5a623,#f2772e)",
  Low: "linear-gradient(135deg,#16a77a,#12a3a0)",
  Minimal: "linear-gradient(135deg,#12a3a0,#2f80ed)",
};

function save(content, name, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

const Metric = ({ label, value, color }) => (
  <div className="metric" style={{ "--c": color }}><div className="label">{label}</div><div className="value">{value}</div></div>
);

const Expander = ({ title, children }) => (
  <details className="exp"><summary>{title}</summary><div className="body">{children}</div></details>
);

const Gauge = ({ score }) => {
  const r = 44, c = 2 * Math.PI * r, pct = Math.max(0, Math.min(100, score)) / 100;
  return (
    <div className="gauge">
      <svg width="104" height="104" viewBox="0 0 104 104">
        <circle cx="52" cy="52" r={r} fill="none" stroke="rgba(255,255,255,.28)" strokeWidth="10" />
        <circle cx="52" cy="52" r={r} fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round"
                strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      <div className="num"><div>{score}<small>/ 100</small></div></div>
    </div>
  );
};

export default function Result({ result }) {
  const { email, assessment: a, report_markdown } = result;
  const warn = a.indicators.filter((i) => i.points).length;
  const adj = a.score_adjustment ?? 0;
  const mlPct = a.ml_probability == null ? null : Math.round(a.ml_probability * 100);

  return (
    <div className="result">
      <div className="banner" style={{ background: GRADS[a.risk_level] || "linear-gradient(135deg,#4a5b66,#2b3a42)" }}>
        <Gauge score={a.risk_score} />
        <div>
          <span className="v">{a.verdict}</span>
          <span className="s">Risk level: <span className="badge">{a.risk_level}</span></span>
        </div>
      </div>

      <div className="cols metrics">
        <Metric label="Rule + intel score" value={a.rule_score} color="#6d5dfc" />
        <Metric label="LLM adjustment" value={(adj >= 0 ? "+" : "") + adj} color="#b44cf0" />
        <Metric label="ML phishing probability" value={mlPct == null ? "—" : mlPct + "%"} color="#ff5ea8" />
        <Metric label="Warning signs" value={warn} color={warn ? COLORS.High : COLORS.Low} />
      </div>
      <div className="caption-line">
        Explanation by: {a.llm_used}{a.llm_error ? ` · LLM error: ${a.llm_error}` : ""}
      </div>

      <div className="cols lr">
        <div className="stack">
          <div className="card accent-purple">
            <h3 className="sub">📋 Summary</h3>
            <p>{a.summary}</p>
          </div>
          {a.key_findings?.length > 0 && (
            <div className="card accent-red">
              <h3 className="sub">🚩 Red flags</h3>
              <ul className="flat red">{a.key_findings.map((k, i) => <li key={i}>{k}</li>)}</ul>
            </div>
          )}
          {a.social_engineering?.length > 0 && (
            <div className="card accent-orange">
              <h3 className="sub">🧠 Social engineering techniques</h3>
              <ul className="flat">
                {a.social_engineering.map((t, i) => <li key={i}><b>{t.technique}</b> — {t.explanation}</li>)}
              </ul>
            </div>
          )}
        </div>
        <div className="stack">
          <div className="card accent-orange">
            <h3 className="sub">🎯 Attacker's likely goal</h3>
            <p>{a.attacker_goal}</p>
          </div>
          <div className="card accent-green">
            <h3 className="sub">✅ What to do</h3>
            <ol className="flat">{a.recommended_actions.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </div>
          <div className="info"><b>💡 Awareness tip:</b> {a.awareness_tip}</div>
        </div>
      </div>

      <div style={{ height: 18 }} />

      <Expander title="🔬 Evidence from analysis engines">
        <table>
          <thead><tr><th>Category</th><th>Indicator</th><th>Severity</th><th>Points</th><th>Detail</th><th>Evidence</th></tr></thead>
          <tbody>{a.indicators.map((i, k) => (
            <tr key={k}><td>{i.category}</td><td>{i.title}</td>
              <td><span className={"badge " + String(i.severity).toLowerCase()}>{i.severity}</span></td>
              <td>{i.points}</td><td>{i.detail}</td><td>{i.evidence}</td></tr>
          ))}</tbody>
        </table>
      </Expander>

      <Expander title={`🔗 Links found (${a.url_findings.length})`}>
        {a.url_findings.length ? (
          <table>
            <thead><tr><th>URL</th><th>Domain</th><th>Static score</th><th>Flags</th></tr></thead>
            <tbody>{a.url_findings.map((u, i) => (
              <tr key={i}><td><code>{u.url}</code></td><td>{u.registered_domain}</td><td>{u.score}</td><td>{(u.flags || []).join("; ")}</td></tr>
            ))}</tbody>
          </table>
        ) : <p>No links.</p>}
      </Expander>

      <Expander title="🌐 Threat intelligence results">
        {a.intel.results.length ? (
          <table>
            <thead><tr><th>Target</th><th>Source</th><th>Verdict</th><th>Detail</th></tr></thead>
            <tbody>{a.intel.results.map((r, i) => (
              <tr key={i}><td><code>{r.target}</code></td><td>{r.source}</td>
                <td><span className={"badge " + (r.verdict === "malicious" ? "critical" : r.verdict === "clean" ? "low" : "medium")}>{r.verdict}</span></td>
                <td>{r.detail}</td></tr>
            ))}</tbody>
          </table>
        ) : <p>No lookups performed (offline mode or no links/domains).</p>}
      </Expander>

      <Expander title="📚 Knowledge retrieved for the AI (RAG)">
        {a.references.map((d, i) => (
          <p key={i}><b>{d.title}</b> (relevance {Number(d.score).toFixed(2)})</p>
        ))}
      </Expander>

      <Expander title="✉️ Email headers">
        <pre className="json">{JSON.stringify({
          From: `${email.from_name} <${email.from_addr}>`, "Reply-To": email.reply_to,
          "Return-Path": email.return_path, Subject: email.subject,
          "Authentication-Results": email.auth_results, Attachments: email.attachments,
        }, null, 2)}</pre>
      </Expander>

      <div className="cols">
        <button className="dl" onClick={() => save(report_markdown, "phishguard_report.md", "text/markdown")}>⬇ Download report (.md)</button>
        <button className="dl" onClick={() => save(JSON.stringify(a, null, 2), "phishguard_result.json", "application/json")}>⬇ Download raw result (.json)</button>
      </div>
    </div>
  );
}
