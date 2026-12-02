"""QuantSentinel ML service. Run:  uvicorn main:app --port 8000"""
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from news import fetch_headlines, filter_relevant
from sentiment import Analyzer

app = FastAPI(title="QuantSentinel ML service")
# lets the React app (Vite dev server) call this service from the browser
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET"],
    allow_headers=["*"],
)
analyzer = Analyzer()  # FinBERT loads on the first /sentiment call


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/sentiment")
def sentiment(company: str = Query(..., min_length=2, description="e.g. Reliance Industries"),
              must: str = Query("", description="comma-separated words a headline must mention, e.g. reliance"),
              limit: int = Query(10, ge=1, le=25)):
    keywords = [k for k in must.split(",") if k.strip()] or [company.split()[0]]
    try:
        raw = fetch_headlines(company, min(limit * 4, 60))
    except Exception as exc:  # network problems, blocked feed, etc.
        raise HTTPException(status_code=502, detail=f"Could not fetch news: {exc}")
    headlines = filter_relevant(raw, keywords)[:limit]
    if not headlines:
        return {"company": company, "headlines": 0, "score": 0.0, "label": "Neutral",
                "counts": {"positive": 0, "negative": 0, "neutral": 0}, "items": [],
                "note": "No recent company-specific headlines found."}
    result = analyzer.analyze([h["title"] for h in headlines])
    for item, h in zip(result["items"], headlines):
        item.update({"source": h["source"], "published": h["published"], "link": h["link"]})
    return {"company": company, "headlines": len(headlines), "model": "ProsusAI/finbert",
            "news_source": "Google News RSS", **result,
            "disclaimer": "For learning only. Not investment advice."}


from lstm_api import router as lstm_router
app.include_router(lstm_router)



from rag import router as rag_router
app.include_router(rag_router)



from consensus import router as consensus_router
app.include_router(consensus_router)

