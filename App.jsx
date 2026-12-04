import { useEffect, useState } from "react";
import { api } from "./api.js";
import Sidebar from "./components/Sidebar.jsx";
import Analyzer from "./components/Analyzer.jsx";
import Chat from "./components/Chat.jsx";
import History from "./components/History.jsx";

const TABS = [
  ["scan", "🔍 Analyse email"],
  ["chat", "💬 Awareness assistant"],
  ["hist", "🕘 Scan history"],
];

export default function App() {
  const [tab, setTab] = useState("scan");
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState("");
  const [online, setOnline] = useState(true);
  const [result, setResult] = useState(null); // { id, email, assessment, report_markdown }
  const [emailText, setEmailText] = useState("");
  const [sample, setSample] = useState("—");

  const loadStatus = () =>
    api.status()
      .then((s) => { setStatus(s); setStatusError(""); setOnline(s.online); })
      .catch((e) => setStatusError(e.message));

  useEffect(() => { loadStatus(); }, []);

  const openScan = async (id) => {
    const scan = await api.scan(id);
    setResult({ id: scan.id, email: scan.email, assessment: scan.assessment, report_markdown: scan.reportMarkdown });
    setTab("scan");
  };

  return (
    <div className="layout">
      <Sidebar status={status} error={statusError} online={online} setOnline={setOnline} setEmailText={setEmailText}
               sample={sample} setSample={setSample} />
      <main>
        <nav className="tabs">
          {TABS.map(([key, label]) => (
            <button key={key} className={"tab" + (tab === key ? " active" : "")} onClick={() => setTab(key)}>{label}</button>
          ))}
        </nav>
        {/* Analyzer stays mounted so the result survives tab switches */}
        <div hidden={tab !== "scan"}>
          <Analyzer online={online} emailText={emailText} setEmailText={setEmailText}
                    result={result} setResult={setResult} onDone={loadStatus} />
        </div>
        {tab === "chat" && <Chat scanId={result?.id} key={result?.id || "none"} />}
        {tab === "hist" && <History onOpen={openScan} />}
      </main>
    </div>
  );
}
