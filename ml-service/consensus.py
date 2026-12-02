import json
import urllib.parse
import urllib.request
from typing import Optional, TypedDict

from fastapi import APIRouter, HTTPException
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel

router = APIRouter(prefix="/consensus", tags=["consensus"])

COMPANIES = {
    "RELIANCE": ("Reliance Industries", "Reliance"),
    "TCS": ("Tata Consultancy Services", "TCS"),
    "HDFCBANK": ("HDFC Bank", "HDFC"),
    "INFY": ("Infosys", "Infosys"),
    "ICICIBANK": ("ICICI Bank", "ICICI"),
    "SBIN": ("State Bank of India", "SBI"),
    "ITC": ("ITC Limited", "ITC"),
    "LT": ("Larsen and Toubro", "L&T"),
    "BHARTIARTL": ("Bharti Airtel", "Airtel"),
    "HINDUNILVR": ("Hindustan Unilever", "Hindustan Unilever"),
}
# Design choices, fixed once and NOT tuned on results
LSTM_UP, LSTM_DOWN = 0.55, 0.45       # outside this band the LSTM "leans"
LSTM_MIN_EDGE = 0.02                  # LSTM counts only if it beat the best baseline by 2 points
SENT_BAND = 0.2                       # net sentiment beyond +/-0.2 counts as a lean


class State(TypedDict, total=False):
    symbol: str
    rule_bias: str
    lstm: dict
    sentiment: dict
    notes: list
    votes: dict
    verdict: str
    summary: list


def lstm_node(state):
    try:
        from lstm_api import _predict

        p = _predict(state["symbol"])
        wf = p.get("walkForward")
        edge = None
        if wf:
            edge = wf["lstm"] - max(wf["always_majority"], wf["persistence"])
        return {"lstm": {"ok": True, "probUp": p["probUp"], "asOf": p["asOf"], "edge": edge}}
    except Exception as e:
        return {"lstm": {"ok": False, "error": str(getattr(e, "detail", e))}}


def _find_items(o):
    if isinstance(o, list):
        if o and all(isinstance(x, dict) for x in o) and any("label" in x for x in o):
            return o
        for x in o:
            r = _find_items(x)
            if r:
                return r
    elif isinstance(o, dict):
        for v in o.values():
            r = _find_items(v)
            if r:
                return r
    return None


def sentiment_node(state):
    try:
        name, must = COMPANIES.get(state["symbol"], (state["symbol"], state["symbol"]))
        q = urllib.parse.urlencode({"company": name, "must": must, "limit": 10})
        with urllib.request.urlopen(f"http://127.0.0.1:8000/sentiment?{q}", timeout=120) as r:
            data = json.loads(r.read().decode("utf-8"))
        items = _find_items(data) or []
        labels = [str(i.get("label", "")).lower() for i in items]
        pos, neg, neu = labels.count("positive"), labels.count("negative"), labels.count("neutral")
        n = pos + neg + neu
        return {"sentiment": {"ok": n > 0, "pos": pos, "neg": neg, "neu": neu, "n": n,
                              "net": (pos - neg) / n if n else 0.0}}
    except Exception as e:
        return {"sentiment": {"ok": False, "error": str(e)}}


def rag_node(state):
    try:
        from rag import MAX_DIST, collection

        col = collection()
        if col.count() == 0:
            return {"notes": []}
        res = col.query(query_texts=["limits of rule-based signals, news sentiment and prediction models"], n_results=2)
        notes = [
            {"source": m["source"], "text": d}
            for d, m, dist in zip(res["documents"][0], res["metadatas"][0], res["distances"][0])
            if dist <= MAX_DIST
        ]
        return {"notes": notes}
    except Exception:
        return {"notes": []}


def decide_node(state):
    votes, lines = {}, []

    rb = state.get("rule_bias", "neutral")
    votes["rules"] = {"vote": {"bullish": 1, "bearish": -1}.get(rb, 0), "counted": True}
    lines.append(f"Rule-based signal: {rb}.")

    l = state.get("lstm", {})
    if l.get("ok"):
        p = l["probUp"]
        v = 1 if p >= LSTM_UP else -1 if p <= LSTM_DOWN else 0
        if l.get("edge") is None:
            counted, why = False, "not counted: no walk-forward test results yet"
        elif l["edge"] > LSTM_MIN_EDGE:
            counted, why = True, "counted: it beat the simple baselines in the walk-forward test"
        else:
            counted, why = False, "not counted: it has not clearly beaten simple baselines on this stock"
        votes["lstm"] = {"vote": v, "counted": counted}
        lines.append(f"LSTM: {p * 100:.0f}% chance of an up day ({why}).")
    else:
        votes["lstm"] = {"vote": None, "counted": False}
        lines.append(f"LSTM: unavailable ({l.get('error', 'no data')}).")

    s = state.get("sentiment", {})
    if s.get("ok"):
        net = s["net"]
        v = 1 if net > SENT_BAND else -1 if net < -SENT_BAND else 0
        votes["sentiment"] = {"vote": v, "counted": True}
        lines.append(f"News: {s['pos']} positive, {s['neg']} negative, {s['neu']} neutral out of {s['n']} headlines.")
    else:
        votes["sentiment"] = {"vote": None, "counted": False}
        lines.append("News sentiment: unavailable or no relevant headlines.")

    counted = [x["vote"] for x in votes.values() if x["counted"] and x["vote"] is not None]
    nonzero = [v for v in counted if v != 0]
    if nonzero and 1 in nonzero and -1 in nonzero:
        verdict = "Conflict: the sources disagree"
    elif len(nonzero) >= 2 and len(set(nonzero)) == 1:
        verdict = "Aligned bullish" if nonzero[0] == 1 else "Aligned bearish"
    else:
        verdict = "No clear agreement"
    return {"votes": votes, "verdict": verdict, "summary": lines}


_builder = StateGraph(State)
_builder.add_node("lstm", lstm_node)
_builder.add_node("sentiment", sentiment_node)
_builder.add_node("rag", rag_node)
_builder.add_node("decide", decide_node)
_builder.add_edge(START, "lstm")
_builder.add_edge("lstm", "sentiment")
_builder.add_edge("sentiment", "rag")
_builder.add_edge("rag", "decide")
_builder.add_edge("decide", END)
graph = _builder.compile()


class Body(BaseModel):
    symbol: str
    rule_bias: Optional[str] = "neutral"


@router.post("/run")
def run(body: Body):
    symbol = body.symbol.upper().strip()
    if symbol not in COMPANIES:
        raise HTTPException(400, "Unsupported symbol.")
    bias = body.rule_bias if body.rule_bias in ("bullish", "bearish", "neutral") else "neutral"
    out = graph.invoke({"symbol": symbol, "rule_bias": bias})
    return {
        "symbol": symbol,
        "verdict": out["verdict"],
        "votes": out["votes"],
        "summary": out["summary"],
        "notes": out.get("notes", []),
        "lstm": out.get("lstm"),
        "sentiment": out.get("sentiment"),
    }