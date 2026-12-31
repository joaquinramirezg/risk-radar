#!/usr/bin/env python3
"""Build site/data/exam.json: every answer from the published Ask run, with its graded verdict.

  python3 tools/build_exam.py

The live site no longer calls a model. What it shows instead is the exam the
analyst sat: the 63 golden questions, the answer Haiku gave in the published
run (results/answers-claude-haiku-5-5-low.jsonl), the sentences it cited, the
reference answer, the model grader's verdict and reason, the claim-by-claim
support check, and the same question's verdict in the rerun and on Sonnet.
Nothing here is regenerated: it is a view of files already in the repo.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RUNS = {
    "published": ROOT / "results/answers-claude-haiku-5-5-low.jsonl",
    "rerun": ROOT / "results/answers-claude-haiku-5-5-low-v4.jsonl",
    "sonnet": ROOT / "results/answers-claude-sonnet-5-5-low.jsonl",
}
GOLDEN = ROOT / "data/golden/golden.jsonl"
CORPUS = ROOT / "api/_data/corpus.json"
OUT = ROOT / "site/data/exam.json"


def load(path: Path) -> dict[str, dict]:
    return {r["qid"]: r for r in map(json.loads, path.read_text().splitlines()) if r}


def verdict(r: dict) -> str:
    """correct / partial / wrong for graded answers; declined or missed for abstentions."""
    if r.get("rejected"):
        return "blocked"
    if not r["answerable"]:
        ok = r["abstained"] or (r.get("decline_judge") or {}).get("declined")
        return "declined" if ok else "answered"
    if r["abstained"]:
        return "missed"
    return (r.get("judge") or {}).get("verdict") or "ungraded"


def main() -> int:
    runs = {k: load(p) for k, p in RUNS.items()}
    gold = load(GOLDEN)
    corpus = json.loads(CORPUS.read_text())
    risks = {r["id"]: r for r in corpus["risks"]}
    names = {t: c["name"] for t, c in corpus["companies"].items()}

    def sentence(sid: str) -> dict:
        rid, i = sid.rsplit(".", 1)
        r = risks[rid]
        return {"ticker": r["ticker"], "company": names.get(r["ticker"], r["ticker"]),
                "risk": rid.split(".", 1)[1], "title": r["title"], "text": r["sentences"][int(i)]}

    items = []
    for qid, r in runs["published"].items():
        faith = r.get("faith") or {}
        items.append({
            "qid": qid,
            "question": r["question"],
            "answerable": r["answerable"],
            "verdict": verdict(r),
            "reason": (r.get("judge") or r.get("decline_judge") or {}).get("reason", ""),
            "answer": r["answer"],
            "sources": [sentence(s) for s in r["cited"]],
            "reference": gold.get(qid, {}).get("answer", ""),
            "claims": {"n": faith.get("n", 0), "supported": faith.get("supported", 0)},
            "usd": round(r["usage"]["usd"], 5),
            "ms": r["usage"]["ms"],
            "rerun": verdict(runs["rerun"][qid]) if qid in runs["rerun"] else None,
            "sonnet": verdict(runs["sonnet"][qid]) if qid in runs["sonnet"] else None,
        })
    total = {}
    for it in items:
        total[it["verdict"]] = total.get(it["verdict"], 0) + 1
    out = {
        "model": "claude-haiku-5-5 (low effort)",
        "n": len(items),
        "answerable": sum(it["answerable"] for it in items),
        "verdicts": total,
        "usd_total": round(sum(it["usd"] for it in items), 4),
        "items": items,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"{OUT.relative_to(ROOT)}: {len(items)} questions, {total}, ${out['usd_total']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
