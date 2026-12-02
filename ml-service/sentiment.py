"""FinBERT sentiment for financial headlines.

Model: ProsusAI/finbert (positive / negative / neutral).
The model is downloaded from Hugging Face the first time (about 440 MB).
"""

POS_NEG_THRESHOLD = 0.15  # overall score above +0.15 = Positive, below -0.15 = Negative


def _load_finbert():
    from transformers import pipeline  # imported here so tests run without torch

    pipe = pipeline("text-classification", model="ProsusAI/finbert", top_k=None, truncation=True)

    def classify(texts):
        out = pipe(list(texts))
        # out[i] = [{'label': 'positive', 'score': 0.9}, {...}, {...}]
        return [{d["label"].lower(): float(d["score"]) for d in row} for row in out]

    return classify


def label_from_score(score):
    if score > POS_NEG_THRESHOLD:
        return "Positive"
    if score < -POS_NEG_THRESHOLD:
        return "Negative"
    return "Neutral"


class Analyzer:
    """classify(texts) -> list of {'positive': p, 'negative': n, 'neutral': u}.
    Pass your own `classify` in tests; by default FinBERT is loaded on first use."""

    def __init__(self, classify=None):
        self._classify = classify

    def analyze(self, headlines):
        if not headlines:
            return {"score": 0.0, "label": "Neutral", "counts": {"positive": 0, "negative": 0, "neutral": 0}, "items": []}
        if self._classify is None:
            self._classify = _load_finbert()
        probs = self._classify(headlines)
        items = []
        counts = {"positive": 0, "negative": 0, "neutral": 0}
        for text, p in zip(headlines, probs):
            pos, neg, neu = p.get("positive", 0.0), p.get("negative", 0.0), p.get("neutral", 0.0)
            top = max(("positive", pos), ("negative", neg), ("neutral", neu), key=lambda x: x[1])[0]
            counts[top] += 1
            items.append({"headline": text, "label": top, "score": round(pos - neg, 4),
                          "positive": round(pos, 4), "negative": round(neg, 4), "neutral": round(neu, 4)})
        overall = sum(i["score"] for i in items) / len(items)
        return {"score": round(overall, 4), "label": label_from_score(overall), "counts": counts, "items": items}
