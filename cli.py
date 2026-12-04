"""Command-line analyser.

  python cli.py samples/01_microsoft_credential_phish.eml
  python cli.py samples/*.eml --offline --json outputs/
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from phishguard import PhishGuard
from phishguard.report import to_markdown


def main() -> None:
    ap = argparse.ArgumentParser(description="Analyse suspicious emails for phishing.")
    ap.add_argument("files", nargs="+", type=Path, help=".eml or .txt files")
    ap.add_argument("--offline", action="store_true", help="skip online threat-intel lookups")
    ap.add_argument("--json", type=Path, metavar="DIR", help="also write <name>.json and <name>.md reports here")
    args = ap.parse_args()

    pg = PhishGuard(online=not args.offline)
    print(f"LLM: {pg.llm.label} | ML model: {'loaded' if pg.clf.available else 'not trained'}\n")
    for f in args.files:
        email, a = pg.analyze(f.read_bytes())
        print(f"=== {f.name} ===")
        print(f"{a.verdict}  |  risk {a.risk_score}/100 ({a.risk_level})")
        print(a.summary)
        for k in a.key_findings[:5]:
            print("  -", k)
        print()
        if args.json:
            args.json.mkdir(parents=True, exist_ok=True)
            (args.json / f"{f.stem}.json").write_text(json.dumps(a.to_dict(), indent=2, default=str))
            (args.json / f"{f.stem}.md").write_text(to_markdown(email, a))


if __name__ == "__main__":
    main()
