"""수업용 산업통상부 HTML 목록 수집. 상세 본문과 첨부는 요청하지 않는다."""

import argparse
from calendar import monthrange
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import re
import tempfile
import time
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser

from lxml import html


HOST = "https://www.motir.go.kr"
BOARD = "/kor/article/ATCL3f49a5a8c"
AGENT = "CourseStockStudy/1.0"
OUTPUT = Path(__file__).with_name("motir_events.json")
KST = timezone(timedelta(hours=9))


def six_months_before(day):
    year, month0 = divmod(day.year * 12 + day.month - 7, 12)
    month = month0 + 1
    return date(year, month, min(day.day, monthrange(year, month)[1]))


def fetch(url):
    with urlopen(Request(url, headers={"User-Agent": AGENT}), timeout=15) as response:
        final_url = urlsplit(response.url)
        if final_url.scheme != "https" or final_url.hostname != "www.motir.go.kr":
            raise ValueError("공식 사이트 밖으로 이동했습니다.")
        body = response.read(2_000_001)
        if len(body) > 2_000_000:
            raise ValueError("응답이 예상보다 큽니다.")
        return body.decode(response.headers.get_content_charset() or "utf-8")


def parse_page(body, start, end, retrieved_at):
    document = html.fromstring(body)
    rows = []
    for tr in document.xpath("//table//tr[td]"):
        cells = tr.xpath("./td")
        if len(cells) != 7:
            continue
        anchors = cells[2].xpath(".//a[@href]")
        if not anchors:
            continue
        href = urlsplit(urljoin(HOST, anchors[0].get("href")))
        if href.scheme != "https" or href.netloc != "www.motir.go.kr":
            continue
        if not re.fullmatch(BOARD + r"/[0-9]+/view", href.path):
            continue
        title = " ".join(anchors[0].text_content().split())
        posted = date.fromisoformat(cells[4].text_content().strip())
        if not title or not start <= posted <= end:
            raise ValueError("제목이나 검색 기간을 확인할 수 없습니다.")
        rows.append({"title": title, "date": posted.isoformat(),
                     "url": HOST + href.path, "retrieved_at": retrieved_at})
    if not rows:
        raise ValueError("목록 행이 없습니다. 검색 조건과 페이지 구조를 확인하세요.")
    return rows


def collect(start, end, pages=20, keyword="반도체"):
    if not 1 <= pages <= 20 or not six_months_before(end) <= start <= end <= datetime.now(KST).date():
        raise ValueError("최대 6개월, 최대 20페이지를 조회할 수 있습니다.")
    robots = RobotFileParser()
    robots.parse(fetch(HOST + "/robots.txt").splitlines())
    records = {}
    total = None
    for page in range(1, pages + 1):
        query = urlencode({"pageIndex": page, "searchCondition": 1, "searchKeyword": keyword,
                           "startDtD": start.isoformat(), "endDtD": end.isoformat()})
        url = HOST + BOARD + "?" + query
        if not robots.can_fetch(AGENT, url):
            raise ValueError("robots.txt에서 대상 목록 조회를 제한하고 있습니다.")
        if page > 1:
            time.sleep(max(1, robots.crawl_delay(AGENT) or 0))
        body = fetch(url)
        fetched_at = datetime.now(timezone.utc).isoformat()
        document = html.fromstring(body)
        displayed_conditions = [
            document.xpath(f'//input[@name="{field}"]/@value')
            for field in ("startDtD", "endDtD", "searchKeyword")
        ]
        if displayed_conditions != [[start.isoformat()], [end.isoformat()], [keyword]]:
            raise ValueError("공식 목록이 요청한 기간과 검색어를 표시하는지 확인할 수 없습니다.")
        counts = [
            int(match[1].replace(",", ""))
            for span in document.xpath("//span")
            if (match := re.fullmatch(r"전체\s*([\d,]+)\s*건", span.text_content().strip()))
        ]
        if len(counts) != 1 or (total is not None and counts[0] != total):
            raise ValueError("공식 목록의 전체 건수를 확인할 수 없거나 수집 중 건수가 바뀌었습니다.")
        total = counts[0]
        if total > pages * 10:
            raise ValueError(f"공식 결과 {total}건을 받으려면 페이지 한도를 늘리거나 기간을 줄이세요.")
        if total == 0:
            break
        rows = parse_page(body, start, end, fetched_at)
        expected_count = min(10, total - len(records))
        new_rows = {row["url"]: row for row in rows if row["url"] not in records}
        if len(rows) != expected_count or len(new_rows) != len(rows):
            raise ValueError(f"{page}페이지에 누락 또는 중복이 있어 저장하지 않습니다.")
        records.update(new_rows)
        if len(records) == total:
            break
    if total is None or len(records) != total:
        raise ValueError("전체 검색 결과가 확인되지 않아 저장하지 않습니다.")
    return {"start": start.isoformat(), "end": end.isoformat(), "keyword": keyword,
            "reported_total": total, "retrieved_at": fetched_at, "rows": list(records.values())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start", type=date.fromisoformat)
    parser.add_argument("--end", type=date.fromisoformat, default=datetime.now(KST).date())
    parser.add_argument("--pages", type=int, default=20)
    args = parser.parse_args()
    snapshot = collect(args.start or six_months_before(args.end), args.end, args.pages)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=OUTPUT.parent,
                                     delete=False) as temp:
        json.dump(snapshot, temp, ensure_ascii=False, indent=2)
    Path(temp.name).replace(OUTPUT)
    print(f"보도자료 {len(snapshot['rows'])}건 저장 → {OUTPUT.name}")


if __name__ == "__main__":
    main()
