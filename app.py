"""PhishGuard web app (Streamlit).  Run:  streamlit run app.py"""
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

import pandas as pd
import streamlit as st

from phishguard import PhishGuard
from phishguard.report import to_markdown

ROOT = Path(__file__).parent
SAMPLES = ROOT / "samples"
HISTORY = ROOT / "outputs" / "history.jsonl"
COLORS = {"Critical": "#E5484D", "High": "#E07A3A", "Medium": "#F2A93B", "Low": "#2E7D5B", "Minimal": "#2E7D5B"}

st.set_page_config(page_title="PhishGuard - Phishing Email Analyser", page_icon="🛡️", layout="wide")


@st.cache_resource
def engine(online: bool) -> PhishGuard:
    return PhishGuard(online=online)


def save_history(email, a) -> None:
    HISTORY.parent.mkdir(exist_ok=True)
    rec = {"time": datetime.now().strftime("%Y-%m-%d %H:%M"), "subject": email.subject, "from": email.from_addr,
           "verdict": a.verdict, "risk": a.risk_score}
    with HISTORY.open("a") as f:
        f.write(json.dumps(rec) + "\n")


# ------------------------------------------------------------------ sidebar
with st.sidebar:
    st.title("🛡️ PhishGuard")
    st.caption("PS 41 · AI-Based Phishing Email Analysis & Cybersecurity Awareness Assistant")
    online = st.toggle("Live threat intelligence", value=True,
                       help="Query RDAP, OpenPhish and (with API keys) VirusTotal, Safe Browsing, URLhaus")
    pg = engine(online)
    st.subheader("System status")
    st.write(f"**LLM:** {pg.llm.label}")
    st.write(f"**ML classifier:** {'loaded' if pg.clf.available else 'not trained'}"
             + (" (demo model)" if pg.clf.meta.get('synthetic_demo_model') else ""))
    st.write("**Threat intel:**")
    for name, on in pg.intel.providers().items():
        st.write(("✅ " if on else "⚪ ") + name)
    st.divider()
    sample_files = sorted(p.name for p in SAMPLES.glob("*.eml"))
    sample = st.selectbox("Load a sample email", ["—"] + sample_files)

tab_scan, tab_chat, tab_hist = st.tabs(["🔍 Analyse email", "💬 Awareness assistant", "🕘 Scan history"])

# ------------------------------------------------------------------ analyse
with tab_scan:
    st.header("Analyse a suspicious email")
    c1, c2 = st.columns([1, 1])
    with c1:
        up = st.file_uploader("Upload .eml file (includes headers - most accurate)", type=["eml", "txt"])
    with c2:
        default = (SAMPLES / sample).read_text(errors="replace") if sample != "—" else ""
        pasted = st.text_area("…or paste the full email (headers + body)", value=default, height=180)

    if st.button("Analyse email", type="primary", use_container_width=True):
        raw = up.getvalue() if up else pasted
        if not raw or (isinstance(raw, str) and not raw.strip()):
            st.error("Upload a file or paste an email first.")
        else:
            with st.spinner("Parsing, checking links, querying threat intelligence, asking the AI…"):
                email, a = pg.analyze(raw)
            st.session_state.update(email=email, assessment=a, chat=[])
            save_history(email, a)

    if "assessment" in st.session_state:
        email, a = st.session_state.email, st.session_state.assessment
        color = COLORS.get(a.risk_level, "#4A5B66")
        st.markdown(
            f"<div style='padding:18px;border-radius:12px;background:{color};color:white'>"
            f"<span style='font-size:30px;font-weight:700'>{a.verdict}</span>"
            f"<span style='font-size:20px'> &nbsp;·&nbsp; risk {a.risk_score}/100 ({a.risk_level})</span></div>",
            unsafe_allow_html=True)
        st.write("")
        m1, m2, m3, m4 = st.columns(4)
        m1.metric("Rule + intel score", a.rule_score)
        m2.metric("LLM adjustment", f"{a.score_adjustment:+d}")
        m3.metric("ML phishing probability", "—" if a.ml_probability is None else f"{a.ml_probability:.0%}")
        m4.metric("Warning signs", sum(1 for i in a.indicators if i.points))
        st.caption(f"Explanation by: {a.llm_used}" + (f" · LLM error: {a.llm_error}" if a.llm_error else ""))

        left, right = st.columns([3, 2])
        with left:
            st.subheader("Summary")
            st.write(a.summary)
            if a.key_findings:
                st.subheader("🚩 Red flags")
                for k in a.key_findings:
                    st.markdown(f"- {k}")
            if a.social_engineering:
                st.subheader("🧠 Social engineering techniques")
                for t in a.social_engineering:
                    st.markdown(f"- **{t.get('technique', '')}** — {t.get('explanation', '')}")
        with right:
            st.subheader("🎯 Attacker's likely goal")
            st.write(a.attacker_goal)
            st.subheader("✅ What to do")
            for i, s in enumerate(a.recommended_actions, 1):
                st.markdown(f"{i}. {s}")
            st.info(f"**Awareness tip:** {a.awareness_tip}")

        with st.expander("Evidence from analysis engines"):
            st.dataframe(pd.DataFrame([{"Category": i.category, "Indicator": i.title, "Severity": i.severity,
                                        "Points": i.points, "Detail": i.detail, "Evidence": i.evidence}
                                       for i in a.indicators]), use_container_width=True, hide_index=True)
        with st.expander(f"Links found ({len(a.url_findings)})"):
            if a.url_findings:
                st.dataframe(pd.DataFrame([{"URL": u.url, "Domain": u.registered_domain, "Static score": u.score,
                                            "Flags": "; ".join(u.flags)} for u in a.url_findings]),
                             use_container_width=True, hide_index=True)
            else:
                st.write("No links.")
        with st.expander("Threat intelligence results"):
            if a.intel.results:
                st.dataframe(pd.DataFrame([{"Target": r.target, "Source": r.source, "Verdict": r.verdict,
                                            "Detail": r.detail} for r in a.intel.results]),
                             use_container_width=True, hide_index=True)
            else:
                st.write("No lookups performed (offline mode or no links/domains).")
        with st.expander("Knowledge retrieved for the AI (RAG)"):
            for d in a.references:
                st.markdown(f"**{d.title}** (relevance {d.score:.2f})")
        with st.expander("Email headers"):
            st.json({"From": f"{email.from_name} <{email.from_addr}>", "Reply-To": email.reply_to,
                     "Return-Path": email.return_path, "Subject": email.subject,
                     "Authentication-Results": email.auth_results,
                     "Attachments": [x.filename for x in email.attachments]})
        d1, d2 = st.columns(2)
        d1.download_button("Download report (.md)", to_markdown(email, a), "phishguard_report.md")
        d2.download_button("Download raw result (.json)", json.dumps(a.to_dict(), indent=2, default=str),
                           "phishguard_result.json")

# ------------------------------------------------------------------ chat
with tab_chat:
    st.header("Cybersecurity awareness assistant")
    st.caption("Ask about the email you analysed, or anything about staying safe from phishing.")
    st.session_state.setdefault("chat", [])
    for m in st.session_state.chat:
        st.chat_message(m["role"]).markdown(m["content"])
    q = st.chat_input("e.g. I already clicked the link - what should I do?")
    if q:
        st.chat_message("user").markdown(q)
        with st.spinner("Thinking…"):
            ans = pg.chat(q, st.session_state.get("email"), st.session_state.get("assessment"), st.session_state.chat)
        st.chat_message("assistant").markdown(ans)
        st.session_state.chat += [{"role": "user", "content": q}, {"role": "assistant", "content": ans}]

# ------------------------------------------------------------------ history
with tab_hist:
    st.header("Scan history")
    if HISTORY.exists():
        rows = [json.loads(l) for l in HISTORY.read_text().splitlines() if l.strip()]
        st.dataframe(pd.DataFrame(rows[::-1]), use_container_width=True, hide_index=True)
    else:
        st.write("No scans yet.")
