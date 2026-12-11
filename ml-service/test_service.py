r"""Tests that run WITHOUT downloading FinBERT or touching production ChromaDB.
Run:  C:\venvs\qs-ml\Scripts\python.exe test_service.py
"""
import os
import tempfile
from unittest.mock import patch

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

import consensus
import lstm_api
import main
import rag
from news import parse_rss
from sentiment import Analyzer, label_from_score

SAMPLE_RSS = """<?xml version="1.0"?><rss><channel>
<item><title>Reliance profit jumps 12% on retail growth - Economic Times</title>
<source url="x">Economic Times</source><pubDate>Mon, 30 Nov 2026 08:00:00 GMT</pubDate><link>http://a</link></item>
<item><title>Reliance profit jumps 12% on retail growth - Economic Times</title>
<source url="x">Economic Times</source><pubDate>Mon, 30 Nov 2026 08:05:00 GMT</pubDate><link>http://a2</link></item>
<item><title>Reliance faces probe over disclosures - Mint</title>
<source url="y">Mint</source><pubDate>Tue, 01 Dec 2026 09:00:00 GMT</pubDate><link>http://b</link></item>
<item><title>Reliance AGM date announced - Moneycontrol</title>
<source url="z">Moneycontrol</source><pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate><link>http://c</link></item>
</channel></rss>"""


def fake_classify(texts):
    out = []
    for t in texts:
        t = t.lower()
        if "jumps" in t:
            out.append({"positive": 0.9, "negative": 0.05, "neutral": 0.05})
        elif "probe" in t:
            out.append({"positive": 0.05, "negative": 0.85, "neutral": 0.10})
        else:
            out.append({"positive": 0.1, "negative": 0.1, "neutral": 0.8})
    return out


def test_parse_rss():
    items = parse_rss(SAMPLE_RSS, limit=10)
    assert len(items) == 3, "duplicate headline must be removed"
    assert items[0]["title"] == "Reliance profit jumps 12% on retail growth"  # source suffix stripped
    assert items[0]["source"] == "Economic Times"
    assert len(parse_rss(SAMPLE_RSS, limit=2)) == 2


def test_analyzer():
    a = Analyzer(classify=fake_classify)
    r = a.analyze([i["title"] for i in parse_rss(SAMPLE_RSS)])
    assert r["counts"] == {"positive": 1, "negative": 1, "neutral": 1}
    assert abs(r["items"][0]["score"] - 0.85) < 1e-9
    assert abs(r["items"][1]["score"] + 0.80) < 1e-9
    assert r["label"] == "Neutral"  # +0.85, -0.80, 0.0 average out near zero


def test_labels_and_empty():
    assert label_from_score(0.5) == "Positive"
    assert label_from_score(-0.5) == "Negative"
    assert label_from_score(0.0) == "Neutral"
    r = Analyzer(classify=fake_classify).analyze([])
    assert r["items"] == [] and r["label"] == "Neutral"


def test_health_and_sentiment_endpoints():
    client = TestClient(main.app)
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"

    fake_news = lambda company, limit: parse_rss(SAMPLE_RSS, limit)
    res_ok = main.score_company_news(
        "Reliance Industries",
        must="reliance",
        limit=10,
        news_fetcher=fake_news,
        active_analyzer=Analyzer(classify=fake_classify),
    )
    assert res_ok["available"] is True
    assert res_ok["headlines"] == 3
    assert "fetched_at" in res_ok

    res_empty = main.score_company_news(
        "Reliance Industries",
        must="nonexistentkeyword",
        limit=10,
        news_fetcher=fake_news,
        active_analyzer=Analyzer(classify=fake_classify),
    )
    assert res_empty["available"] is False
    assert res_empty["label"] == "Unavailable"
    assert res_empty["score"] is None


def test_lstm_api_validation_and_prediction():
    client = TestClient(main.app)
    assert client.get("/lstm/predict?symbol=BAD!SYM").status_code == 400
    assert client.get("/lstm/predict?symbol=ZZZZZZ").status_code == 404

    with tempfile.TemporaryDirectory() as tmpdir:
        short_df = pd.DataFrame({
            "date": pd.date_range("2025-01-01", periods=50, freq="B").strftime("%Y-%m-%d"),
            "close": np.linspace(100, 120, 50),
            "volume": np.full(50, 10000),
        })
        short_df.to_csv(os.path.join(tmpdir, "SHORT.csv"), index=False)
        try:
            lstm_api._predict("SHORT", data_dir=tmpdir)
            assert False, "Expected 422 for short data"
        except Exception as exc:
            assert getattr(exc, "status_code", None) == 422

        rng = np.random.default_rng(42)
        n = 360
        closes = 100 * np.exp(np.cumsum(rng.normal(0.0005, 0.01, n)))
        ok_df = pd.DataFrame({
            "date": pd.date_range("2024-01-01", periods=n, freq="B").strftime("%Y-%m-%d"),
            "close": closes,
            "volume": rng.integers(50000, 200000, n),
        })
        ok_df.to_csv(os.path.join(tmpdir, "SYNTH.csv"), index=False)
        pred = lstm_api._predict("SYNTH", data_dir=tmpdir)
        assert pred["symbol"] == "SYNTH"
        assert 0.0 <= pred["probUp"] <= 1.0
        assert pred["direction"] in ("up", "down")
        assert pred["trainedOn"] >= 250
        assert "generatedAt" in pred

    res = client.get("/lstm/results")
    assert res.status_code == 200 and "per_symbol" in res.json()


def test_rag_index_and_search_isolated():
    import sqlite3
    import chromadb
    from chromadb.utils import embedding_functions

    ef = embedding_functions.SentenceTransformerEmbeddingFunction(model_name="all-MiniLM-L6-v2")
    temp_client = chromadb.EphemeralClient()
    temp_col = temp_client.get_or_create_collection(
        "quantsentinel_test", embedding_function=ef, metadata={"hnsw:space": "cosine"}
    )
    with tempfile.TemporaryDirectory() as fbdir:
        fb_db = os.path.join(fbdir, "feedback.db")
        con = sqlite3.connect(fb_db)
        con.execute(
            "CREATE TABLE signal_feedback (id INTEGER PRIMARY KEY, symbol TEXT, bias TEXT, verdict TEXT, note TEXT, created_at TEXT)"
        )
        con.execute(
            "INSERT INTO signal_feedback VALUES (1, 'INFY', 'bullish', 'disagree', 'IT earnings guidance remains weak', '2026-12-05')"
        )
        con.commit()
        con.close()

        with patch.dict(os.environ, {"QS_FEEDBACK_DB_PATH": fb_db}), patch.object(rag, "collection", return_value=temp_col):
            client = TestClient(main.app)
            idx_res = client.post("/rag/index")
            assert idx_res.status_code == 200
            assert idx_res.json()["indexed"] > 0

            search_res = client.get("/rag/search?q=maximum%20drawdown&k=2")
            assert search_res.status_code == 200
            hits = search_res.json()["hits"]
            assert len(hits) >= 1
            assert any(h["source"] == "glossary.md" for h in hits)

            v2_res = client.get("/rag/search?q=Backtest%20V2%20test%20period%20strategies&k=3")
            assert v2_res.status_code == 200
            v2_hits = v2_res.json()["hits"]
            assert len(v2_hits) >= 1
            assert any(h["source"] == "backtest-v2.json" for h in v2_hits)

            fb_post = client.post("/rag/feedback", json={
                "id": 99,
                "symbol": "TCS",
                "bias": "bearish",
                "verdict": "agree",
                "note": "Margins compressed below SMA200",
                "created_at": "2026-12-05",
            })
            assert fb_post.status_code == 200 and fb_post.json()["id"] == "hitl-99"

            hitl_res = client.get("/rag/search?q=TCS%20human%20reviewer%20Margins%20SMA200&k=3")
            assert hitl_res.status_code == 200
            assert any(h["source"] == "signal-review-hitl" for h in hitl_res.json()["hits"])


def test_consensus_decide_and_endpoint():
    out = consensus.decide_node({
        "symbol": "TCS",
        "rule_bias": "bullish",
        "lstm": {"ok": True, "probUp": 0.40, "edge": -0.02},
        "sentiment": {"ok": True, "pos": 0, "neg": 5, "neu": 1, "n": 6, "net": -0.83},
    })
    assert out["verdict"] == "Conflict: the sources disagree"
    assert out["votes"]["rules"]["counted"] is True
    assert out["votes"]["lstm"]["counted"] is False
    assert out["votes"]["sentiment"]["counted"] is True

    risk_ok = consensus.risk_node({"risk_metrics": {"atr_pct": 1.5, "volatility_pct": 22.0, "max_drawdown_pct": -8.0}})["risk"]
    assert risk_ok["approved"] is True and risk_ok["status"] == "approved"

    out2 = consensus.decide_node({
        "symbol": "TCS",
        "rule_bias": "bullish",
        "lstm": {"ok": True, "probUp": 0.70, "edge": 0.05},
        "sentiment": {"ok": False, "error": "Feed offline"},
        "risk": risk_ok,
    })
    assert out2["verdict"] == "Aligned bullish"
    assert out2["votes"]["sentiment"]["vote"] is None
    assert out2["votes"]["risk"]["approved"] is True

    risk_bad = consensus.risk_node({"risk_metrics": {"atr_pct": 4.2, "volatility_pct": 38.0, "max_drawdown_pct": -18.5}})["risk"]
    assert risk_bad["approved"] is False and risk_bad["status"] == "vetoed"
    out3 = consensus.decide_node({
        "symbol": "TCS",
        "rule_bias": "bullish",
        "lstm": {"ok": True, "probUp": 0.70, "edge": 0.05},
        "sentiment": {"ok": False, "error": "Feed offline"},
        "risk": risk_bad,
    })
    assert out3["verdict"] == "Vetoed by Risk Guardrail (Aligned bullish)"
    assert out3["votes"]["risk"]["approved"] is False

    # Learned weights resolving conflict toward rules, while Risk Guardrail R=0 STILL vetoes!
    out4 = consensus.decide_node({
        "symbol": "TCS",
        "rule_bias": "bullish",
        "weights": {"version": 2, "rules": 0.65, "lstm": 0.15, "sentiment": 0.20},
        "lstm": {"ok": True, "probUp": 0.40, "edge": -0.02},
        "sentiment": {"ok": True, "pos": 0, "neg": 5, "neu": 1, "n": 6, "net": -0.83},
        "risk": risk_ok,
    })
    assert out4["verdict"] == "Weighted bullish (conflict resolved)"
    assert out4["weighted_score"] > 0.25

    out5 = consensus.decide_node({
        "symbol": "TCS",
        "rule_bias": "bullish",
        "weights": {"version": 2, "rules": 0.65, "lstm": 0.15, "sentiment": 0.20},
        "lstm": {"ok": True, "probUp": 0.70, "edge": 0.05},
        "sentiment": {"ok": True, "pos": 5, "neg": 0, "neu": 1, "n": 6, "net": 0.83},
        "risk": risk_bad,
    })
    assert out5["verdict"] == "Vetoed by Risk Guardrail (Aligned bullish)"

    client = TestClient(main.app)
    assert client.post("/consensus/run", json={"symbol": "FAKE", "rule_bias": "bullish"}).status_code == 400


if __name__ == "__main__":
    for fn in (
        test_parse_rss,
        test_analyzer,
        test_labels_and_empty,
        test_health_and_sentiment_endpoints,
        test_lstm_api_validation_and_prediction,
        test_rag_index_and_search_isolated,
        test_consensus_decide_and_endpoint,
    ):
        fn()
        print("PASS", fn.__name__)
    print("All 7 ML service tests passed")
