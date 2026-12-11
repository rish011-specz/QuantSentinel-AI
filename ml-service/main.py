"""QuantSentinel ML service. Run:  uvicorn main:app --port 8000"""
from datetime import datetime, timezone
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from news import fetch_headlines, filter_relevant
from sentiment import Analyzer

app = FastAPI(title="QuantSentinel ML service")
# lets the React app (Vite dev server) call this service from the browser
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
analyzer = Analyzer()  # FinBERT loads on the first /sentiment call


def score_company_news(company: str, must: str = "", limit: int = 10, news_fetcher=fetch_headlines, active_analyzer=None):
    """Fetch recent Google News headlines and score them with FinBERT."""
    use_analyzer = active_analyzer or analyzer
    keywords = [k for k in must.split(",") if k.strip()] or [company.split()[0]]
    raw = news_fetcher(company, min(limit * 4, 60))
    headlines = filter_relevant(raw, keywords)[:limit]
    fetched_at = datetime.now(timezone.utc).isoformat()
    if not headlines:
        return {
            "company": company,
            "available": False,
            "headlines": 0,
            "model": "ProsusAI/finbert",
            "news_source": "Google News RSS",
            "fetched_at": fetched_at,
            "score": None,
            "label": "Unavailable",
            "counts": {"positive": 0, "negative": 0, "neutral": 0},
            "items": [],
            "note": "No recent company-specific headlines found.",
            "disclaimer": "For learning only. Not investment advice.",
        }
    result = use_analyzer.analyze([h["title"] for h in headlines])
    for item, h in zip(result["items"], headlines):
        item.update({"source": h["source"], "published": h["published"], "link": h["link"]})
    return {
        "company": company,
        "available": True,
        "headlines": len(headlines),
        "model": "ProsusAI/finbert",
        "news_source": "Google News RSS",
        "fetched_at": fetched_at,
        **result,
        "disclaimer": "For learning only. Not investment advice.",
    }


@app.get("/health")
def health():
    return {"status": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}


@app.get("/sentiment")
def sentiment(company: str = Query(..., min_length=2, description="e.g. Reliance Industries"),
              must: str = Query("", description="comma-separated words a headline must mention, e.g. reliance"),
              limit: int = Query(10, ge=1, le=25)):
    try:
        return score_company_news(company, must, limit)
    except Exception as exc:  # network problems, blocked feed, etc.
        raise HTTPException(status_code=502, detail=f"Could not fetch news: {exc}")


from lstm_api import router as lstm_router
app.include_router(lstm_router)



from rag import router as rag_router
app.include_router(rag_router)



from consensus import router as consensus_router
app.include_router(consensus_router)

