"use strict";

const data = globalThis.researchData;
const byId = (id) => document.getElementById(id);
const groups = ["기사 비중만 증가", "검색 관심도만 증가", "둘 다 증가", "둘 다 늘지 않음"];
const dayCount = (count, n) => n ? `${n}일 중 ${count}일` : "비교 자료 부족";
const percent = (n, unit = "%") => n == null ? "—" : `${n > 0 ? "+" : ""}${n.toFixed(2)}${unit}`;

function option(select, value, label = value) {
  select.add(new Option(label, value));
}

function table(id, headers, rows) {
  const grid = document.createElement("table");
  const header = grid.createTHead().insertRow();
  for (const title of headers) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = title;
    header.append(cell);
  }
  const body = grid.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) {
      const cell = row.insertCell();
      cell.dataset.label = headers[cell.cellIndex];
      cell.textContent = value ?? "—";
      if (/^[+-]?\d+(?:\.\d+)?%p?$/.test(cell.textContent)) cell.className = "number";
    }
  }
  byId(id).replaceChildren(grid);
}

function countCard(label, count, note) {
  const card = document.createElement("article");
  card.className = "card";
  const heading = document.createElement("h3");
  heading.textContent = label;
  const figure = document.createElement("strong");
  figure.className = "figure";
  figure.textContent = count;
  const caption = document.createElement("p");
  caption.textContent = note;
  card.append(heading, figure, caption);
  return card;
}

function attentionCards(metric, note, both, neither) {
  return [
    countCard("반도체 기사 비중과 검색이 모두 늘어난 날", dayCount(both[metric], both[0]), note),
    countCard("둘 다 늘지 않은 날", dayCount(neither[metric], neither[0]), note),
  ];
}

function renderAttention() {
  const period = data.attention[byId("period").value];
  const rows = period.counts[4];
  const both = rows[2];
  const neither = rows[3];
  const comparison = (column) => {
    if (!both[0] || !neither[0]) return null;
    return ["더 드물었습니다", "같았습니다", "더 잦았습니다"][
      Math.sign(both[column] / both[0] - neither[column] / neither[0]) + 1
    ];
  };
  const absolute = comparison(1);
  const relative = comparison(2);
  byId("attention-answer").textContent = absolute
    ? `보도와 검색이 함께 늘어난 뒤 주가 상승은 ${absolute}.`
    : "두 그룹을 비교할 표본이 부족합니다.";
  byId("period-note").textContent = period.start + " ~ " + period.end + " · " + period.publishers.join("·");
  byId("cards").replaceChildren(...attentionCards(1, "5거래일 뒤 주가가 오른 날", both, neither));
  byId("relative-answer").textContent = relative
    ? `보도와 검색이 함께 늘어난 날에는 둘 다 늘지 않은 날보다 하이닉스가 업종을 앞선 경우가 ${relative}.`
    : "두 그룹의 업종 대비 성과를 비교할 표본이 부족합니다.";
  byId("relative-cards").replaceChildren(...attentionCards(2, "KRX 반도체 지수보다 높은 수익률", both, neither));
  const horizon = Number(byId("attention-horizon").value);
  table("attention-table", ["그룹", "주가 상승", "업종을 앞섬"], period.counts[horizon - 1].map(
    ([n, up, ahead], i) => [groups[i], dayCount(up, n), dayCount(ahead, n)]
  ));
}

function eventCount(match) {
  if (!match) return "비교 자료 부족";
  const [count, total] = match.split("/");
  return `${total}건 중 ${count}건`;
}

function rangeTable(container, title, labels, values) {
  const grid = document.createElement("table");
  if (title) grid.createCaption().textContent = title;
  const head = grid.createTHead().insertRow();
  for (const name of labels) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = name;
    head.append(th);
  }
  const body = grid.createTBody();
  for (const [label, triple] of values) {
    const row = body.insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = label;
    row.append(th);
    for (const value of triple || [null, null, null]) row.insertCell().textContent = percent(value);
  }
  container.append(grid);
}

function averageRanges(node, events, periods, scope) {
  node.className = "range-grid";
  node.replaceChildren();
  for (const days of periods) {
    const rows = [];
    for (const label of ["호재", "악재"]) {
      const group = events.filter(e => e.label === label);
      if (!group.length) continue;
      const sample = group.map(e => e.ranges[days - 1]).filter(Boolean);
      const means = sample.length ? [0, 1, 2].map(i =>
        sample.reduce((sum, r) => sum + r[i], 0) / sample.length) : null;
      rows.push([`${label} ${sample.length}건`, means]);
    }
    rangeTable(node, `${scope} · ${days}거래일 평균`, ["구분", "최고가", "최저가", "종가"], rows);
  }
}

function eventRanges(node, ranges, periods) {
  node.className = "range-grid";
  node.replaceChildren();
  rangeTable(node, "", ["기간", "최고가", "최저가", "종가"],
    periods.map(n => [`${n}일`, ranges[n - 1]]));
}

function renderDirection() {
  const horizon = byId("direction-horizon").value;
  const scope = byId("scope").value;
  const results = data.directions[horizon][scope];
  const news = ["cases", "directionSources"].flatMap(key => data[key].map((event, i) => ({
    label: (event.label ?? event.direction) === "긍정" ? "호재" :
      (event.label ?? event.direction) === "부정" ? "악재" : null,
    scope: event.scope ?? "추가 수집", ranges: data.ranges[key][i]
  })));
  averageRanges(byId("direction-range"), news.filter(e =>
    e.ranges[0] && e.ranges[4] && (scope === "전체" || e.scope === scope)),
    [Number(horizon)], scope);
  const agreement = (label) => results.find((row) => row["판정"] === label)?.["방향 일치"];
  const positive = agreement("긍정");
  const negative = agreement("부정");
  const matches = [positive, negative].filter(Boolean).map(value => value.split("/").map(Number));
  const hits = matches.reduce((sum, pair) => sum + pair[0], 0);
  const total = matches.reduce((sum, pair) => sum + pair[1], 0);
  byId("direction-title").textContent = total
    ? `호재·악재 ${total}건 중 ${hits}건에서 뉴스와 주가의 방향이 일치했습니다.`
    : "선택한 범위의 주가 비교 자료가 부족합니다.";
  byId("direction-cards").replaceChildren(
    countCard("호재 뒤 주가 상승", eventCount(positive), "발표 다음 거래일 시가보다 높은 종가"),
    countCard("악재 뒤 주가 하락", eventCount(negative), "발표 다음 거래일 시가보다 낮은 종가")
  );
  byId("direction-window").textContent = `발표 다음 거래일 시가 → ${horizon === "1" ? "당일" : "5거래일째"} 종가 · ${scope === "전체" ? "전체 사건" : scope}`;
  byId("direction-note").textContent = scope === "기존 사건"
    ? "호재와 악재가 각각 1건뿐이어서 일반화하기 어렵습니다."
    : "6월 10일에 나온 악재 두 건은 같은 기간의 주가로 계산했습니다. 다른 뉴스와 업종의 영향도 함께 반영됩니다.";
  table("direction-table", ["판정", "수집 건수", "분석 건수", "방향 일치", "평균 수익률", "업종 대비"],
    results.map((row) => [row["판정"], row["사건 수"], row["주가 확인"],
      row["방향 일치"] ? eventCount(row["방향 일치"]) : "—",
      percent(row["하이닉스 평균 (%)"]), percent(row["지수 초과 평균 (%p)"], "%p")]));
}

function renderReviewedDirection() {
  const target = byId("reviewed-target").value;
  const { priceLabel, cases } = data.reviewedDirection[target];
  averageRanges(byId("reviewed-range"), cases.map((item, i) => ({
    label: item.label, ranges: data.ranges[target][i]
  })), [1, 5], priceLabel);
  const positives = cases.filter((item) => item.label === "호재").length;
  byId("reviewed-counts").textContent = `호재 ${positives}건 · 악재 ${cases.length - positives}건 · ${priceLabel} 기준`;
  const makeCard = (label, period) => {
    const observed = cases.filter((item) => item[period] != null);
    const matches = observed.filter((item) => item.label === "호재" ? item[period] > 0 : item[period] < 0).length;
    return countCard(label, eventCount(observed.length ? `${matches}/${observed.length}` : null), "호재 뒤 상승 또는 악재 뒤 하락");
  };
  byId("reviewed-cards").replaceChildren(makeCard("1거래일 방향 일치", "day1"), makeCard("5거래일 방향 일치", "day5"));
  byId("reviewed-cases").replaceChildren(...cases.map((item, index) => {
    const row = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = item.title;
    const meta = document.createElement("p");
    meta.className = "case-meta";
    meta.textContent = `${item.date} · ${item.target} · ${item.label}`;
    const returns = document.createElement("div");
    eventRanges(returns, data.ranges[target][index], [1, 5]);
    const reason = document.createElement("p");
    const source = document.createElement("a");
    source.href = item.url;
    source.textContent = item.source;
    reason.append(`${item.reason} `, source);
    row.append(meta, title, returns, reason);
    return row;
  }));
}

const pageSize = 5;
let casePage = 0;
let caseIndex = 0;
let filteredCases = [];

function renderCase() {
  const item = data.cases[caseIndex];
  eventRanges(byId("case-range"), data.ranges.cases[caseIndex], [1, 2, 3, 4, 5]);
  const [stock, , excess] = item.returns[4];
  byId("case-meta").textContent = `${item.date} · ${item.label}`;
  byId("case-title").textContent = item.title;
  byId("case-stock").textContent = stock == null ? "자료 부족" : percent(stock);
  byId("case-excess").textContent = excess == null ? "자료 부족" : percent(excess, "%p");
  byId("case-reason").textContent = item.reason +
    (["긍정", "부정"].includes(item.label) && !data.ranges.cases[caseIndex][4]
      ? " 상장주식 수가 바뀌어 호재·악재의 두 기간 비교에서 제외했습니다." : "");
  const link = byId("case-source");
  link.hidden = !item.url;
  if (item.url) {
    link.href = item.url;
    link.textContent = `${item.source} 원문`;
  } else {
    link.removeAttribute("href");
  }
  const headers = ["기간", "하이닉스", "KRX 반도체", "코스피", "업종 대비"];
  const values = item.returns.map(([stock, sector, excess, kospi], i) =>
    [`${i + 1}일`, percent(stock), percent(sector), percent(kospi), percent(excess, "%p")]
  );
  table("case-table", headers, values);
  for (const button of byId("case-picker").querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.index) === caseIndex));
  }
}

function renderCaseList() {
  const start = casePage * pageSize;
  const batch = filteredCases.slice(start, start + pageSize);
  const list = byId("case-picker");
  list.replaceChildren();
  for (const index of batch) {
    const item = data.cases[index];
    const row = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.index = String(index);
    button.setAttribute("aria-pressed", String(index === caseIndex));
    const meta = document.createElement("small");
    meta.textContent = `${item.date} · ${item.label}`;
    const title = document.createElement("strong");
    title.textContent = item.title;
    button.append(meta, title);
    button.addEventListener("click", () => {
      caseIndex = index;
      renderCase();
      const selectedTitle = byId("case-title");
      selectedTitle.tabIndex = -1;
      selectedTitle.focus();
    });
    row.append(button);
    list.append(row);
  }
  byId("case-prev").disabled = casePage === 0;
  byId("case-next").disabled = start + pageSize >= filteredCases.length;
  byId("case-count").textContent = `총 ${filteredCases.length}건 중 ${start + 1}–${start + batch.length}건`;
}

function filterCases() {
  const label = byId("case-label").value;
  filteredCases = data.cases.flatMap((item, index) => label === "전체" || item.label === label ? [index] : []);
  casePage = 0;
  caseIndex = filteredCases[0];
  renderCaseList();
  renderCase();
}

function navigate() {
  const request = location.hash.slice(1);
  const active = ["attention", "direction", "cases"].includes(request) ? request : "attention";
  document.querySelectorAll("nav a").forEach((link) => {
    const name = link.dataset.view;
    byId(name).hidden = name !== active;
    if (name === active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

for (let day = 1; day <= 5; day++) option(byId("attention-horizon"), day, `${day}거래일 뒤`);
byId("attention-horizon").value = "5";
[["period", renderAttention], ["attention-horizon", renderAttention], ["direction-horizon", renderDirection],
  ["scope", renderDirection], ["reviewed-target", renderReviewedDirection], ["case-label", filterCases]]
  .forEach(([id, action]) => byId(id).addEventListener("change", action));
byId("case-prev").addEventListener("click", () => { casePage--; renderCaseList(); });
byId("case-next").addEventListener("click", () => { casePage++; renderCaseList(); });
const samePeriod = data.samePeriodComparison;
const legacyNote = samePeriod.baselineMatchesArchive
  ? "기존 조합 재집계가 당시 6개월 집계와 일치했습니다."
  : "이 표의 교체 전 수치는 같은 날짜의 공개 목록을 다시 집계한 값입니다. 당시 보관 수치와 일부 차이가 있습니다.";
byId("same-period-note").textContent = samePeriod.start + " ~ " + samePeriod.end
  + " · 매체별 기사 목록 " + samePeriod.newsDays + "일 확인 · " + legacyNote;
const samePeriodRows = [
  ["미디어오늘 포함", samePeriod.baseline[4]],
  ["동아일보 포함", samePeriod.replacement[4]],
].flatMap(([label, rows]) => [2, 3].map((group) =>
  [label, groups[group], dayCount(rows[group][1], rows[group][0]), dayCount(rows[group][2], rows[group][0])]
));
table("same-period-table", ["매체 구성", "기사·검색", "주가 상승", "업종을 앞섬"], samePeriodRows);
const sourceStudy = data.sourceComparison;
table("outlet-sample", ["매체", "집계 범위", "확인 일수", "전체 기사", "반도체 기사"],
  ["미디어오늘", "동아일보", "한국경제", "연합뉴스", "이투데이"].map((name) => {
    const row = sourceStudy.sources[name];
    return [name, row.section, row.days + "/" + row.expected_days + "일",
      row.articles.toLocaleString("ko-KR"), row.related.toLocaleString("ko-KR")];
  })
);
table("outlet-impact", ["매체 구성", "함께 증가 후 상승", "둘 다 늘지 않은 뒤 상승", "비교한 날짜"],
  Object.entries(sourceStudy.variants).map(([label, row]) => {
    const [n1, count1] = row.counts[4][2];
    const [n2, count2] = row.counts[4][3];
    return [label === "기존" ? "미디어오늘 포함" : label, dayCount(count1, n1), dayCount(count2, n2), row.days + "일"];
  })
);
table("week-table", ["주 시작일", "매체", "반도체 기사", "전체 기사", "기사 비중"],
  data.weekly.map(({week, publisher, count, related}) => [week, publisher, related < 0 ? "—" : related,
    count < 0 ? "—" : count, count > 0 ? `${(related / count * 100).toFixed(1)}%` : "—"]));
table("signals", ["기간", "진입 방식", "거래 수", "비용 차감 수익률", "최대 낙폭"],
  data.signals.map(([period, rule, n, net, drawdown]) => [period, rule, n, percent(net), percent(drawdown)]));
for (const [index, {date, direction, title, reason, publisher, url}] of data.directionSources.entries()) {
  const item = document.createElement("li");
  const source = document.createElement("a");
  source.href = url;
  source.textContent = publisher;
  item.append(`${date} · ${direction} · ${title}. ${reason} `, source);
  const ranges = document.createElement("div");
  eventRanges(ranges, data.ranges.directionSources[index], [1, 5]);
  if (!data.ranges.directionSources[index][4]) item.append(" 상장주식 수가 바뀌어 호재·악재의 두 기간 비교에서 제외했습니다.");
  item.append(ranges);
  byId("direction-sources").append(item);
}
renderAttention();
renderDirection();
renderReviewedDirection();
filterCases();
navigate();
window.addEventListener("hashchange", navigate);
