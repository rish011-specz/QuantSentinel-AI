"""Fetch recent news headlines for a company from Google News RSS (no API key needed)."""
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

RSS_URL = "https://news.google.com/rss/search?q={q}&hl=en-IN&gl=IN&ceid=IN:en"


def parse_rss(xml_text, limit=10):
    """Turn Google News RSS XML into a list of {title, source, published, link}."""
    root = ET.fromstring(xml_text)
    items = []
    seen = set()
    for item in root.iter("item"):
        raw_title = (item.findtext("title") or "").strip()
        if not raw_title:
            continue
        source = (item.findtext("source") or "").strip()
        title = raw_title
        # Google News titles look like "Headline text - Source Name"
        if source and title.endswith(" - " + source):
            title = title[: -len(" - " + source)].strip()
        key = title.lower()
        if key in seen:
            continue
        seen.add(key)
        published = None
        pub = item.findtext("pubDate")
        if pub:
            try:
                published = parsedate_to_datetime(pub).isoformat()
            except (TypeError, ValueError):
                published = pub
        items.append(
            {
                "title": title,
                "source": source,
                "published": published,
                "link": (item.findtext("link") or "").strip(),
            }
        )
        if len(items) >= limit:
            break
    return items


def fetch_headlines(company, limit=10, days=7, timeout=10):
    """Download the latest headlines about a company (last `days` days)."""
    query = f"{company} stock when:{days}d"
    url = RSS_URL.format(q=urllib.parse.quote(query))
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 QuantSentinel-AI"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        xml_text = resp.read().decode("utf-8", errors="replace")
    return parse_rss(xml_text, limit)


NOISE_PHRASES = ("live nse", "news, quote and history")


def filter_relevant(items, keywords):
    """Keep only headlines that mention the company (any keyword) and drop price-page noise."""
    kws = [k.strip().lower() for k in keywords if k and k.strip()]
    out = []
    for item in items:
        title = item["title"].lower()
        if any(p in title for p in NOISE_PHRASES):
            continue
        if kws and not any(k in title for k in kws):
            continue
        out.append(item)
    return out
