import json
import os
import sqlite3
from collections import defaultdict
from typing import Optional

import chromadb
from chromadb.utils import embedding_functions
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/rag", tags=["rag"])
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DB_PATH = os.path.join(HERE, "chroma_db")
DEFAULT_FEEDBACK_DB = os.path.join(ROOT, "server", "data", "feedback.db")
MAX_DIST = 0.7  # cosine distance: lower = more similar; notes farther than this are ignored
_col = None


def collection():
    global _col
    if _col is None:
        ef = embedding_functions.SentenceTransformerEmbeddingFunction(model_name="all-MiniLM-L6-v2")
        client = chromadb.PersistentClient(path=DB_PATH)
        _col = client.get_or_create_collection(
            "quantsentinel", embedding_function=ef, metadata={"hnsw:space": "cosine"}
        )
    return _col


def _format_feedback_chunk(row_id, symbol, bias, verdict, note=None, created_at=None):
    when = f" on {created_at}" if created_at else ""
    base = (
        f"Human-in-the-loop (HITL) Signal Review #{row_id}{when} for {symbol} "
        f"({bias} technical bias): reviewer chose {verdict.upper()}."
    )
    if note and str(note).strip():
        base += f" Reviewer rationale: {str(note).strip()}"
    base += " Stored as educational review context; does not retrain model weights."
    return base


def _feedback_chunks(feedback_db_path=None):
    fb_path = feedback_db_path if feedback_db_path is not None else (os.environ.get("QS_FEEDBACK_DB_PATH") or DEFAULT_FEEDBACK_DB)
    if not fb_path or not os.path.exists(fb_path):
        return []
    out = []
    counts = defaultdict(lambda: {"agree": 0, "disagree": 0})
    con = None
    try:
        uri = f"file:{os.path.abspath(fb_path)}?mode=ro"
        con = sqlite3.connect(uri, uri=True)
        rows = con.execute(
            "SELECT id, symbol, bias, verdict, note, created_at FROM signal_feedback ORDER BY id DESC LIMIT 100"
        ).fetchall()
    except sqlite3.Error:
        return []
    finally:
        if con is not None:
            con.close()

    for row_id, sym, bias, verdict, note, created_at in rows:
        out.append((f"hitl-{row_id}", "signal-review-hitl", _format_feedback_chunk(row_id, sym, bias, verdict, note, created_at)))
        if verdict in ("agree", "disagree"):
            counts[sym][verdict] += 1

    for sym, c in sorted(counts.items()):
        total = c["agree"] + c["disagree"]
        out.append((
            f"hitl-summary-{sym}",
            "signal-review-hitl",
            f"HITL Signal Review summary for {sym}: {total} human reviews logged ({c['agree']} agree, {c['disagree']} disagree).",
        ))
    return out


def build_chunks(feedback_db_path=None):
    chunks = []
    kdir = os.path.join(HERE, "knowledge")
    if os.path.isdir(kdir):
        for name in sorted(os.listdir(kdir)):
            if not name.endswith(".md"):
                continue
            with open(os.path.join(kdir, name), encoding="utf-8") as fh:
                for i, para in enumerate(p.strip() for p in fh.read().split("\n\n")):
                    if para:
                        chunks.append((f"{name}-{i}", name, para))

    bt = os.path.join(ROOT, "backtest-results.json")
    if os.path.exists(bt):
        with open(bt, encoding="utf-8") as fh:
            data = json.load(fh)
        rows = data.get("results", [])
        pct = lambda x: f"{x * 100:.1f}%"
        for r in rows:
            text = (
                f"Backtest for {r['symbol']} from {data.get('fromDate')} to {data.get('toDate')}: "
                f"rule-based strategy return {pct(r['totalReturn'])} versus buy and hold {pct(r['buyAndHoldReturn'])}. "
                f"Sharpe {r['sharpe']:.2f}. Max drawdown {pct(r['maxDrawdown'])} for the strategy versus "
                f"{pct(r.get('buyAndHoldMaxDrawdown', 0))} for buy and hold. {r['trades']} trades, win rate {pct(r['winRate'])}. "
                "This is an educational backtest, not a profitable strategy."
            )
            chunks.append((f"bt-{r['symbol']}", "backtest-results.json", text))
        if rows:
            n = len(rows)
            avg = lambda k: sum(r.get(k, 0) for r in rows) / n
            beat = sum(1 for r in rows if r["totalReturn"] > r["buyAndHoldReturn"])
            text = (
                f"Backtest summary over {n} NSE large caps: average strategy return {pct(avg('totalReturn'))} versus "
                f"average buy and hold {pct(avg('buyAndHoldReturn'))}. The strategy beat buy and hold in {beat} of {n} stocks. "
                f"Average Sharpe {avg('sharpe'):.2f}. Average max drawdown {pct(avg('maxDrawdown'))} versus "
                f"{pct(avg('buyAndHoldMaxDrawdown'))} for buy and hold. The rules are an educational explainer, not a profitable strategy."
            )
            chunks.append(("bt-summary", "backtest-results.json", text))

    bt2 = os.path.join(ROOT, "backtest-v2.json")
    if os.path.exists(bt2):
        with open(bt2, encoding="utf-8") as fh:
            v2 = json.load(fh)
        meta = v2.get("meta", {})
        cuts = meta.get("cuts", {})
        strats = v2.get("strategies", [])
        pct = lambda x: f"{x * 100:.1f}%"
        for s in strats:
            t = s.get("aggregate", {}).get("test")
            if not t:
                continue
            text = (
                f"Backtest V2 ({s.get('name')}) test period ({cuts.get('testStart')} to {meta.get('dataTo')}) "
                f"across {t.get('stocks')} NSE stocks: average return {pct(t.get('avgReturn', 0))} vs "
                f"buy-and-hold {pct(t.get('avgBHReturn', 0))}, avg Sharpe {t.get('avgSharpe', 0):.2f} vs "
                f"{t.get('avgBHSharpe', 0):.2f}, avg max drawdown {pct(t.get('avgMaxDD', 0))}, "
                f"profit factor {t.get('profitFactor', 0):.2f}, {t.get('trades')} trades."
            )
            chunks.append((f"bt2-{s.get('id')}", "backtest-v2.json", text))
        sel = v2.get("selectedByValidation", {})
        if strats:
            text = (
                f"Backtest V2 tested {len(strats)} strategies over {len(meta.get('stocksUsed', []))} NSE large caps "
                f"from {meta.get('dataFrom')} to {meta.get('dataTo')}. Selected by validation: {sel.get('name')}. "
                "None of the strategies beat average Buy & Hold on the untouched test period."
            )
            chunks.append(("bt2-summary", "backtest-v2.json", text))
    chunks.extend(_feedback_chunks(feedback_db_path=feedback_db_path))
    return chunks


class FeedbackNoteBody(BaseModel):
    id: int
    symbol: str
    bias: str
    verdict: str
    note: Optional[str] = None
    created_at: Optional[str] = None


@router.post("/feedback")
def upsert_feedback(body: FeedbackNoteBody):
    sym = body.symbol.upper().strip()
    if not sym:
        raise HTTPException(400, "Missing symbol.")
    doc = _format_feedback_chunk(body.id, sym, body.bias, body.verdict, body.note, body.created_at)
    col = collection()
    col.upsert(ids=[f"hitl-{body.id}"], documents=[doc], metadatas=[{"source": "signal-review-hitl"}])
    return {"ok": True, "id": f"hitl-{body.id}", "source": "signal-review-hitl"}


@router.post("/index")
def index():
    chunks = build_chunks()
    if not chunks:
        raise HTTPException(404, "Nothing to index.")
    col = collection()
    old = col.get()["ids"]
    if old:
        col.delete(ids=old)
    col.add(
        ids=[c[0] for c in chunks],
        documents=[c[2] for c in chunks],
        metadatas=[{"source": c[1]} for c in chunks],
    )
    return {"indexed": len(chunks)}


@router.get("/search")
def search(q: str, k: int = 3):
    col = collection()
    if col.count() == 0:
        return {"hits": []}
    res = col.query(query_texts=[q[:500]], n_results=max(1, min(k, 5)))
    hits = []
    for doc, meta, dist in zip(res["documents"][0], res["metadatas"][0], res["distances"][0]):
        if dist <= MAX_DIST:
            hits.append({"source": meta["source"], "text": doc, "distance": round(float(dist), 3)})
    return {"hits": hits}