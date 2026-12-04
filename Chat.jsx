import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";

// minimal **bold** rendering for assistant answers
const rich = (t) => String(t).split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
  p.startsWith("**") && p.endsWith("**") ? <b key={i}>{p.slice(2, -2)}</b> : p);

const SUGGESTIONS = [
  "I already clicked the link - what should I do?",
  "How can I spot a phishing email?",
  "Why is this email suspicious?",
  "What is spear phishing?",
];

export default function Chat({ scanId }) {
  const [msgs, setMsgs] = useState([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs, busy]);

  const ask = async (preset) => {
    const question = (typeof preset === "string" ? preset : q).trim();
    if (!question || busy) return;
    const history = msgs.map((m) => ({ role: m.role, content: m.content }));
    setQ(""); setBusy(true);
    setMsgs((m) => [...m, { role: "user", content: question }]);
    try {
      const { answer } = await api.chat({ question, history, scanId });
      setMsgs((m) => [...m, { role: "assistant", content: answer }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "assistant", content: "Error: " + e.message }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h2 className="page">Cybersecurity awareness assistant</h2><br />
      <p className="muted small">Ask about the email you analysed, or anything about staying safe from phishing.</p>
      {msgs.length === 0 && (
        <div className="chips">
          {SUGGESTIONS.map((s) => <button key={s} className="chip" onClick={() => ask(s)}>{s}</button>)}
        </div>
      )}
      <div className="chatlog">
        {msgs.map((m, i) => (
          <div key={i} className={"chatmsg " + (m.role === "user" ? "user" : "bot")}>
            <div className="avatar">{m.role === "user" ? "👤" : "🤖"}</div>
            <div className="txt">{rich(m.content)}</div>
          </div>
        ))}
        {busy && <div className="spinner">Thinking…</div>}
        <div ref={endRef} />
      </div>
      <div className="chatbar">
        <input type="text" value={q} onChange={(e) => setQ(e.target.value)}
               onKeyDown={(e) => e.key === "Enter" && ask()}
               placeholder="e.g. I already clicked the link - what should I do?" />
        <button onClick={() => ask()} disabled={busy} title="Send">➤</button>
      </div>
    </section>
  );
}
