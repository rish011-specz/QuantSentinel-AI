import json
import os

import chromadb
from chromadb.utils import embedding_functions
from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/rag", tags=["rag"])
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DB_PATH = os.path.join(HERE, "chroma_db")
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


def build_chunks():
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
    return chunks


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