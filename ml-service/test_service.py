"""Tests that run WITHOUT downloading FinBERT (a fake classifier stands in for the model).
Run:  python test_service.py
"""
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


if __name__ == "__main__":
    for fn in (test_parse_rss, test_analyzer, test_labels_and_empty):
        fn()
        print("PASS", fn.__name__)
    print("3 tests passed")
