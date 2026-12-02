"""QuantSentinel ML service. Run:  uvicorn main:app --port 8000"""
from fastapi import FastAPI, HTTPException, Query

from news import fetch_headlines
from sentiment import Analyzer

app = FastAPI(title="QuantSentinel ML service")
analyzer = Analyzer()  # FinBERT loads on the first /sentiment call


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/sentiment")
def sentiment(company: str = Query(..., min_length=2, description="e.g. Reliance Industries"),
              limit: int = Query(10, ge=1, le=25)):
    try:
        headlines = fetch_headlines(company, limit)
    except Exception as exc:  # network problems, blocked feed, etc.
        raise HTTPException(status_code=502, detail=f"Could not fetch news: {exc}")
    if not headlines:
        return {"company": company, "headlines": 0, "score": 0.0, "label": "Neutral",
                "counts": {"positive": 0, "negative": 0, "neutral": 0}, "items": [],
                "note": "No recent headlines found."}
    result = analyzer.analyze([h["title"] for h in headlines])
    for item, h in zip(result["items"], headlines):
        item.update({"source": h["source"], "published": h["published"], "link": h["link"]})
    return {"company": company, "headlines": len(headlines), "model": "ProsusAI/finbert",
            "news_source": "Google News RSS", **result,
            "disclaimer": "For learning only. Not investment advice."}
