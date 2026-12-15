"""Event grouping and return calculations for caller-supplied daily quotes."""

from collections import defaultdict
from datetime import date
from math import isfinite
import re

TOPICS = {"수출": r"수출", "규제": r"규제|인허가", "투자": r"투자|거점\s*확대|공장\s*신설"}


def read_events(snapshot, references):
    links = defaultdict(list)
    events = {}
    for row in references:
        links[row["event_id"]].append(row)
        if row.get("event"):
            events[row["event_id"]] = {"id": row["event_id"], "title": row["title"],
                                        "date": date.fromisoformat(row["date"]),
                                        "topics": [row["topic"]]}
    seen_titles = {}
    for row in snapshot["rows"]:
        key = "motir-" + row["url"].split("/")[-2]
        day = date.fromisoformat(row["date"])
        title = re.sub(r"^\(참고자료\)\s*", "", row["title"]).strip()
        match_key = (day, re.sub(r"[^\w]", "", title).casefold())
        # shortcut: same-day near-duplicates are linked in references.json after review.
        key = seen_titles.setdefault(match_key, key)
        topics = [topic for topic, pattern in TOPICS.items() if re.search(pattern, title)]
        events.setdefault(key, {"id": key, "date": day, "title": title,
                                 "topics": topics or ["기타"]})
        links[key].append({**row, "source": "산업통상부", "note": "목록 HTML 자동 수집"})
    return [dict(event, sources=links[event["id"]]) for event in
            sorted(events.values(), key=lambda row: (row["date"], row["id"]))]



def return_window(event_day, count, sessions, quotes, stock=False):
    if not sessions or event_day < sessions[0]:
        return [], None, "가격 확인 범위 밖"
    window = [day for day in sessions if day > event_day][:count]
    if len(window) != count:
        return window, None, "후속 거래일 부족"
    bars = [quotes.get(day) for day in window]
    if any(bar is None or not all(type(v) in (int, float) and isfinite(v) and v > 0
                                  for v in bar[:2]) for bar in bars):
        return window, None, "가격 공백 또는 유효 가격 미확인"
    if stock and (any(not all(type(v) in (int, float) and v > 0 for v in bar[2:])
                      for bar in bars) or len({bar[2] for bar in bars}) > 1
                  or any(abs(nxt[0] / prev[1] - 1) > 0.35
                         for prev, nxt in zip(bars, bars[1:]))):
        return window, None, "상장 주식 수 또는 가격 연속성 확인 필요"
    return window, (bars[-1][1] / bars[0][0] - 1) * 100, None


def price_range(event_day, count, sessions, quotes, stock=True):
    """Percentage changes from the first open. Bars are open, high, low, close[, shares]."""
    if count < 1 or not sessions or event_day < sessions[0]:
        return None
    dates = [day for day in sessions if day > event_day][:count]
    if len(dates) != count:
        return None
    bars = [quotes.get(day) for day in dates]
    for bar in bars:
        if not bar or len(bar) < 4 + int(stock):
            return None
        if not all(type(x) in (int, float) and isfinite(x) and x > 0 for x in bar[:4]):
            return None
        op, high, low, close = bar[:4]
        if not low <= min(op, close) <= max(op, close) <= high:
            return None
    pairs = {day: (bar[0], bar[3], *bar[4:5]) for day, bar in zip(dates, bars)}
    _, close_return, issue = return_window(event_day, count, sessions, pairs, stock)
    if issue:
        return None
    entry = bars[0][0]
    return [(max(bar[1] for bar in bars) / entry - 1) * 100,
            (min(bar[2] for bar in bars) / entry - 1) * 100, close_return]
