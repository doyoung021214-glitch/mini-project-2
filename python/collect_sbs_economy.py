"""Count headlines in the public SBS Economy listings for two completed weeks."""

import argparse
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import re
import tempfile
from time import sleep
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.robotparser import RobotFileParser

from lxml import html
import requests


HOST = "https://news.sbs.co.kr"
SECTION = "/news/newsSection.do"
AGENT = "CourseStockStudy/1.0"
KST = timezone(timedelta(hours=9))
KEYWORDS = ("반도체", "하이닉스", "HBM", "D램", "DRAM", "낸드", "파운드리", "엔비디아", "TSMC")
OUTPUT = Path(__file__).with_name("sbs_economy_snapshot.json")


def fetch(client, url):
    with client.get(url, timeout=10, stream=True, allow_redirects=False) as response:
        if response.status_code != 200:
            raise ValueError(f"SBS 목록 조회 실패 (HTTP {response.status_code})")
        body = response.raw.read(1_000_001, decode_content=True)
    if len(body) > 1_000_000:
        raise ValueError("SBS 응답 크기 한도를 넘었습니다.")
    return body


def parse_page(body, day):
    document = html.fromstring(body)
    sections = document.xpath('//div[@class="w_news_list type_issue2"]')
    if len(sections) != 1 or len(document.xpath('//div[@class="w_section_top section02"]')) != 1:
        raise ValueError("SBS 경제 목록 구조를 확인할 수 없습니다.")
    stamp = day.strftime("%Y%m%d")
    pages = set()
    for link in document.xpath('//div[@class="w_paging_v2"]//a/@href'):
        parts = urlsplit(link)
        query = parse_qs(parts.query)
        if (parts.path == SECTION and query.get("pageDate") == [stamp] and
                query.get("sectionType") == ["02"]):
            pages.add(int(query["pageIdx"][0]))
    if pages and pages != set(range(1, max(pages) + 1)):
        raise ValueError("SBS 목록에서 연속된 페이지를 확인할 수 없습니다.")

    articles = []
    for item in sections[0].xpath("./ul/li"):
        href = item.xpath('./a[@class="news"]/@href')
        title = item.xpath('normalize-space(.//strong[@class="sub"])')
        shown = item.xpath('normalize-space(.//span[@class="date"])')
        link = urlsplit(href[0]) if len(href) == 1 else urlsplit("")
        ids = parse_qs(link.query).get("news_id", [])
        if ((link.scheme, link.netloc, link.path) != ("https", "news.sbs.co.kr", "/news/endPage.do")
                or len(ids) != 1 or not re.fullmatch(r"N\d+", ids[0])
                or not title or not re.fullmatch(r"\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}", shown)
                or datetime.strptime(shown, "%Y.%m.%d %H:%M").date() != day):
            raise ValueError(f"{day}의 기사 ID, 날짜 또는 제목을 확인할 수 없습니다.")
        articles.append((ids[0], title))
    if not 1 <= len(articles) <= 10:
        raise ValueError(f"{day}의 페이지 내 기사 수를 확인할 수 없습니다.")
    return max(pages, default=1), articles


def collect(start):
    end = start + timedelta(days=13)
    if start.weekday() != 0 or end >= datetime.now(KST).date():
        raise ValueError("완료된 2주를 조회할 월요일을 입력하세요.")
    remaining = 75
    daily = []
    keywords = tuple(word.casefold() for word in KEYWORDS)
    seen = set()

    with requests.Session() as client:
        client.headers["User-Agent"] = AGENT
        robots = RobotFileParser()
        robots.parse(fetch(client, HOST + "/robots.txt").decode("utf-8-sig").splitlines())
        delay = max(1, robots.crawl_delay(AGENT) or 0)

        def read(day, page):
            nonlocal remaining
            query = urlencode({"pageDate": day.strftime("%Y%m%d"), "pageIdx": page, "sectionType": "02"})
            url = f"{HOST}{SECTION}?{query}"
            if remaining == 0 or not robots.can_fetch(AGENT, url):
                raise ValueError("허용된 SBS 목록 요청 범위를 넘었습니다.")
            remaining -= 1
            sleep(delay)
            return parse_page(fetch(client, url), day)

        for offset in range(14):
            day = start + timedelta(days=offset)
            last_page, first_page = read(day, 1)
            if last_page > remaining + 1:
                raise ValueError("SBS 목록 요청 한도를 넘었습니다.")
            rows = list(first_page)
            for page in range(2, last_page + 1):
                declared_last, articles = read(day, page)
                if declared_last != last_page:
                    raise ValueError(f"{day}의 목록 페이지 수가 수집 도중 변경됐습니다.")
                rows.extend(articles)
            ids = {article_id for article_id, _ in rows}
            if len(ids) != len(rows) or ids & seen or len(rows) <= (last_page - 1) * 10:
                raise ValueError(f"{day}의 기사 중복 또는 페이지 누락을 확인해야 합니다.")
            seen.update(ids)
            sector = sum(any(word in title.casefold() for word in keywords) for _, title in rows)
            daily.append({"date": day.isoformat(), "economy": len(rows), "semiconductor": sector, "pages": last_page})
            print(f"{day} · {last_page}페이지 · 경제 {len(rows)}건 · 반도체 {sector}건", flush=True)

    return {"retrieved_at": datetime.now(KST).isoformat(), "keywords": KEYWORDS, "days": daily}


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("start", type=date.fromisoformat, help="완료된 첫 주의 월요일 (YYYY-MM-DD)")
    args = cli.parse_args()
    snapshot = collect(args.start)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=OUTPUT.parent, delete=False) as temp:
        json.dump(snapshot, temp, ensure_ascii=False, indent=2)
    Path(temp.name).replace(OUTPUT)


if __name__ == "__main__":
    main()
