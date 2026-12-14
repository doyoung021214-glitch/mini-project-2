"""Collect weekly news counts from a bounded set of public category listings."""

from collections import Counter
from datetime import date, datetime, timedelta
from pathlib import Path
from time import sleep
from urllib.parse import parse_qs, urlsplit
from urllib.robotparser import RobotFileParser
import argparse
import json
import re

from lxml import html
import requests

from collect_sbs_economy import AGENT, KEYWORDS, KST, fetch


START = date(2026, 10, 12)
END = date(2026, 12, 6)
KEYWORDS_LOWER = tuple(word.casefold() for word in KEYWORDS)


def get_robots(client, url):
    root = urlsplit(url)
    robots = RobotFileParser()
    robots.parse(fetch(client, f"{root.scheme}://{root.netloc}/robots.txt").decode("utf-8-sig").splitlines())
    return robots


def parse_mt(body):
    document = html.fromstring(body)
    if len(document.xpath('//*[@id="section-list"]')) != 1:
        raise ValueError("미디어오늘 기사 목록 구조가 변경됐습니다.")
    for row in document.xpath('//*[@id="section-list"]/ul/li'):
        link, = row.xpath(".//h4/a")
        published = datetime.strptime(row.xpath('normalize-space(.//em[@class="replace-date"])'), "%Y.%m.%d %H:%M")
        article_id, = parse_qs(urlsplit(link.get("href")).query)["idxno"]
        yield article_id, published, link.text_content().strip()


MT = (
    "미디어오늘", "경제/IT", "https://www.mediatoday.co.kr/news/articleList.html?sc_multi_code=S1&view_type=sm",
    lambda p: f"https://www.mediatoday.co.kr/news/articleList.html?page={p}&sc_multi_code=S1&view_type=sm", parse_mt, 15,
)


def parse_etoday(body):
    document = html.fromstring(body)
    if len(document.xpath('//*[@id="list_W"]')) != 1:
        raise ValueError("이투데이 경제 목록 구조가 변경됐습니다.")
    for row in document.xpath('//*[@id="list_W"]/li[@class="sp_newslist"]'):
        link, = row.xpath('.//div[contains(@class,"cluster_text_headline21")]/a')
        published = datetime.strptime(row.xpath('normalize-space(.//div[@class="cluster_text_press21"])'), "%Y-%m-%d %H:%M")
        article_id = urlsplit(link.get("href")).path
        if not re.fullmatch(r"/news/view/\d+", article_id):
            raise ValueError("이투데이 기사 ID 구조가 변경됐습니다.")
        yield article_id, published, link.text_content().strip()


ET = (
    "이투데이", "경제", "https://www.etoday.co.kr/economy?page=1",
    lambda p: f"https://www.etoday.co.kr/economy?page={p}", parse_etoday, 100,
)


def parse_pressian(body):
    document = html.fromstring(body)
    links = document.xpath('//ul[@class="list"]/li/div[@class="box"]/p[@class="title"]/a')
    for link in links:
        box = link.getparent().getparent()
        article_id = urlsplit(link.get("href")).path
        if not re.fullmatch(r"/pages/articles/\d+", article_id):
            raise ValueError("프레시안 경제 기사 ID 구조가 변경됐습니다.")
        published = datetime.strptime(box.xpath('normalize-space(.//p[@class="date"])'), "%Y.%m.%d %H:%M:%S")
        yield article_id, published, link.text_content().strip()


PRESSIAN = (
    "프레시안", "경제", "https://www.pressian.com/pages/news-economy-list",
    lambda p: f"https://www.pressian.com/pages/news-economy-list?page={p}", parse_pressian, 25,
)


def collect_listing(source):
    publisher, section, homepage, url_for, parse, limit = source
    matches = Counter()
    counts = Counter()
    seen = set()
    oldest = None
    page_signatures = set()
    with requests.Session() as client:
        client.headers["User-Agent"] = AGENT
        robots = get_robots(client, homepage)
        for page in range(1, limit + 1):
            url = url_for(page)
            if not robots.can_fetch(AGENT, url):
                raise ValueError(f"{publisher} 목록 자동 조회가 허용되지 않습니다.")
            sleep(max(1, robots.crawl_delay(AGENT) or 0))
            articles = list(parse(fetch(client, url)))
            signature = tuple(row[0] for row in articles)
            if not articles or signature in page_signatures:
                raise ValueError(f"{publisher} 목록 경계 확인 실패 ({page}페이지)")
            if page == 1 and max(row[1].date() for row in articles) < END:
                raise ValueError(f"{publisher} 목록 최신 날짜를 확인할 수 없습니다.")
            page_signatures.add(signature)
            for article_id, published, title in articles:
                if article_id in seen:
                    continue
                if not title or oldest and published > oldest:
                    raise ValueError(f"{publisher} 목록 게시일 순서 오류 ({page}페이지)")
                oldest = published
                seen.add(article_id)
                day = published.date()
                if START <= day <= END:
                    counts[day] += 1
                    matches[day] += any(word in title.casefold() for word in KEYWORDS_LOWER)
            if oldest and oldest.date() < START:
                break
            if page % 10 == 0:
                print(f"{publisher} {page}페이지 · {oldest.date()}까지 확인", flush=True)
        else:
            raise ValueError(f"{publisher} 페이지 상한에 도달했습니다. 가장 오래된 날짜 {oldest.date()}")
    return {
        "publisher": publisher, "section": section, "url": homepage,
        "pages": page, "retrieved_at": datetime.now(KST).isoformat(), "keywords": KEYWORDS,
        "days": [
            {"date": day.isoformat(), "economy": counts[day], "semiconductor": matches[day]}
            for day in (START + timedelta(days=i) for i in range((END - START).days + 1))
        ],
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", choices=["mt","etoday","pressian"])
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    result = collect_listing({'mt':MT,'etoday':ET,'pressian':PRESSIAN}[args.source])
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(result["publisher"], result["pages"], sum(row["economy"] for row in result["days"]), flush=True)
