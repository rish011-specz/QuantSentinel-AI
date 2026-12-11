import json
import math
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
RISK_MAX_ATR_PCT = 3.5                # daily ATR% above 3.5% triggers elevated swing risk veto
RISK_MAX_VOL_PCT = 35.0               # annualized 30-day volatility above 35% triggers veto
RISK_MAX_DD_PCT = -15.0               # 60-day max drawdown worse than -15% triggers veto


class State(TypedDict, total=False):
    symbol: str
    rule_bias: str
    risk_metrics: Optional[dict]
    weights: Optional[dict]
    lstm: dict
    sentiment: dict
    risk: dict
    notes: list
    votes: dict
    verdict: str
    weighted_score: Optional[float]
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
        from main import score_company_news

        name, must = COMPANIES.get(state["symbol"], (state["symbol"], state["symbol"]))
        data = score_company_news(name, must=must, limit=10)
        items = _find_items(data) or []
        labels = [str(i.get("label", "")).lower() for i in items]
        pos, neg, neu = labels.count("positive"), labels.count("negative"), labels.count("neutral")
        n = pos + neg + neu
        return {"sentiment": {"ok": n > 0, "pos": pos, "neg": neg, "neu": neu, "n": n,
                              "net": (pos - neg) / n if n else 0.0,
                              "fetchedAt": data.get("fetched_at"),
                              "error": None if n > 0 else data.get("note", "No relevant headlines")}}
    except Exception as e:
        return {"sentiment": {"ok": False, "error": str(e)}}


def _finite_float(v):
    if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(float(v)):
        return float(v)
    return None


def risk_node(state):
    rm = state.get("risk_metrics") or {}
    atr_pct = _finite_float(rm.get("atr_pct"))
    vol_pct = _finite_float(rm.get("volatility_pct"))
    dd_pct = _finite_float(rm.get("max_drawdown_pct"))

    if atr_pct is None and vol_pct is None and dd_pct is None:
        return {
            "risk": {
                "ok": False,
                "status": "unavailable",
                "approved": None,
                "metrics": {},
                "reasons": ["Risk telemetry unavailable (daily candle metrics not supplied)."],
            }
        }

    breaches, checks = [], []
    if atr_pct is not None:
        checks.append(f"ATR {atr_pct:.2f}% <= {RISK_MAX_ATR_PCT:.1f}%")
        if atr_pct > RISK_MAX_ATR_PCT:
            breaches.append(f"Daily ATR {atr_pct:.2f}% > {RISK_MAX_ATR_PCT:.1f}% limit")
    if vol_pct is not None:
        checks.append(f"Vol {vol_pct:.1f}% <= {RISK_MAX_VOL_PCT:.0f}%")
        if vol_pct > RISK_MAX_VOL_PCT:
            breaches.append(f"30D annualized volatility {vol_pct:.1f}% > {RISK_MAX_VOL_PCT:.0f}% limit")
    if dd_pct is not None:
        checks.append(f"60D DD {dd_pct:.1f}% >= {RISK_MAX_DD_PCT:.0f}%")
        if dd_pct < RISK_MAX_DD_PCT:
            breaches.append(f"60D max drawdown {dd_pct:.1f}% worse than {RISK_MAX_DD_PCT:.0f}% limit")

    approved = len(breaches) == 0
    return {
        "risk": {
            "ok": True,
            "status": "approved" if approved else "vetoed",
            "approved": approved,
            "metrics": {
                "atr_pct": round(atr_pct, 2) if atr_pct is not None else None,
                "volatility_pct": round(vol_pct, 2) if vol_pct is not None else None,
                "max_drawdown_pct": round(dd_pct, 2) if dd_pct is not None else None,
            },
            "reasons": breaches if breaches else checks,
        }
    }


def rag_node(state):
    try:
        from rag import MAX_DIST, collection

        col = collection()
        if col.count() == 0:
            return {"notes": []}
        sym = state.get("symbol", "")
        query = f"{sym} signal review notes limits of rule-based signals, news sentiment and prediction models".strip()
        res = col.query(query_texts=[query], n_results=3)
        notes = [
            {"source": m["source"], "text": d}
            for d, m, dist in zip(res["documents"][0], res["metadatas"][0], res["distances"][0])
            if dist <= MAX_DIST
        ]
        return {"notes": notes}
    except Exception:
        return {"notes": []}


def _effective_weights(raw):
    if not isinstance(raw, dict):
        return None
    out = {}
    for k in ("rules", "lstm", "sentiment"):
        v = _finite_float(raw.get(k))
        if v is None or v < 0:
            return None
        out[k] = max(0.15, min(0.65, v))
    total = out["rules"] + out["lstm"] + out["sentiment"]
    if total <= 0:
        return None
    return {
        "version": raw.get("version", 1),
        "rules": round(out["rules"] / total, 4),
        "lstm": round(out["lstm"] / total, 4),
        "sentiment": round(out["sentiment"] / total, 4),
    }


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

    r = state.get("risk", {})
    if r.get("ok"):
        approved = bool(r.get("approved"))
        votes["risk"] = {"vote": 1 if approved else 0, "approved": approved, "status": r.get("status"), "counted": True}
        reason_str = "; ".join(r.get("reasons", []))
        if approved:
            lines.append(f"Risk guardrail: Within limits (R=1; {reason_str}).")
        else:
            lines.append(f"Risk guardrail: Vetoed (R=0; {reason_str}).")
    else:
        votes["risk"] = {"vote": None, "approved": None, "status": "unavailable", "counted": False}
        lines.append("Risk guardrail: unavailable (no risk telemetry).")

    directional = [
        x["vote"]
        for k, x in votes.items()
        if k != "risk" and x["counted"] and x["vote"] is not None
    ]
    nonzero = [v for v in directional if v != 0]

    w = _effective_weights(state.get("weights"))
    weighted_score = None
    if w is not None:
        w_sum = 0.0
        w_acc = 0.0
        for k in ("rules", "lstm", "sentiment"):
            item = votes.get(k, {})
            if item.get("counted") and item.get("vote") is not None:
                w_sum += w[k]
                w_acc += w[k] * item["vote"]
        weighted_score = round(w_acc / w_sum, 4) if w_sum > 0 else 0.0

    if nonzero and 1 in nonzero and -1 in nonzero:
        if weighted_score is not None and abs(weighted_score) >= 0.25:
            base_verdict = "Weighted bullish (conflict resolved)" if weighted_score > 0 else "Weighted bearish (conflict resolved)"
        else:
            base_verdict = "Conflict: the sources disagree"
    elif len(nonzero) >= 2 and len(set(nonzero)) == 1:
        base_verdict = "Aligned bullish" if nonzero[0] == 1 else "Aligned bearish"
    elif weighted_score is not None and abs(weighted_score) >= 0.50 and len(nonzero) == 1:
        base_verdict = "Weighted bullish" if weighted_score > 0 else "Weighted bearish"
    else:
        base_verdict = "No clear agreement"

    # Risk Guardrail (R in {0,1}) is strictly independent and NEVER bypassed by learned weights.
    if r.get("ok") and not r.get("approved"):
        verdict = f"Vetoed by Risk Guardrail ({base_verdict})"
    else:
        verdict = base_verdict

    return {"votes": votes, "verdict": verdict, "weighted_score": weighted_score, "weights": w, "summary": lines}


_builder = StateGraph(State)
_builder.add_node("lstm", lstm_node)
_builder.add_node("sentiment", sentiment_node)
_builder.add_node("risk", risk_node)
_builder.add_node("rag", rag_node)
_builder.add_node("decide", decide_node)
_builder.add_edge(START, "lstm")
_builder.add_edge("lstm", "sentiment")
_builder.add_edge("sentiment", "risk")
_builder.add_edge("risk", "rag")
_builder.add_edge("rag", "decide")
_builder.add_edge("decide", END)
graph = _builder.compile()


class RiskMetrics(BaseModel):
    atr_pct: Optional[float] = None
    volatility_pct: Optional[float] = None
    max_drawdown_pct: Optional[float] = None


class WeightsBody(BaseModel):
    version: Optional[int] = 1
    rules: float = 0.4
    lstm: float = 0.3
    sentiment: float = 0.3


class Body(BaseModel):
    symbol: str
    rule_bias: Optional[str] = "neutral"
    risk_metrics: Optional[RiskMetrics] = None
    weights: Optional[WeightsBody] = None


@router.post("/run")
def run(body: Body):
    symbol = body.symbol.upper().strip()
    if symbol not in COMPANIES:
        raise HTTPException(400, "Unsupported symbol.")
    bias = body.rule_bias if body.rule_bias in ("bullish", "bearish", "neutral") else "neutral"
    payload = {
        "symbol": symbol,
        "rule_bias": bias,
        "risk_metrics": body.risk_metrics.model_dump() if body.risk_metrics else None,
        "weights": body.weights.model_dump() if body.weights else None,
    }
    out = graph.invoke(payload)
    return {
        "symbol": symbol,
        "verdict": out["verdict"],
        "votes": out["votes"],
        "weights": out.get("weights"),
        "weightedScore": out.get("weighted_score"),
        "summary": out["summary"],
        "notes": out.get("notes", []),
        "lstm": out.get("lstm"),
        "sentiment": out.get("sentiment"),
        "risk": out.get("risk"),
    }