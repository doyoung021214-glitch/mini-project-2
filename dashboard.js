"use strict";
const data = globalThis.researchData;
const byId = (id) => document.getElementById(id);
const groups = ["기사 비중만 상승", "검색 관심도만 상승", "둘 다 상승", "둘 다 오르지 않음"];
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
    for (const value of values) row.insertCell().textContent = value ?? "—";
  }
  byId(id).replaceChildren(grid);
}

function attentionCard(title, metric, term, groupsAtFive) {
  const card = document.createElement("article");
  card.className = "card";
  const heading = document.createElement("h3");
  heading.textContent = title;
  card.append(heading);
  [2, 3].forEach((index) => {
    const values = groupsAtFive[index];
    const line = document.createElement("div");
    line.className = "measure";
    const label = document.createElement("span");
    label.textContent = index === 2 ? "기사 비중·검색 둘 다 상승" : groups[index];
    const count = document.createElement("strong");
    count.textContent = values[0] ? dayCount(values[metric], values[0]) + " " + term : "비교 자료 부족";
    line.append(label, count);
    const track = document.createElement("div");
    track.className = index === 2 ? "track" : "track secondary";
    track.setAttribute("aria-hidden", "true");
    const bar = document.createElement("span");
    bar.style.width = values[0] ? `${100 * values[metric] / values[0]}%` : "0%";
    track.append(bar);
    card.append(line, track);
  });
  return card;
}

function renderAttention() {
  const period = data.attention[byId("period").value];
  const rows = period.counts[4];
  const both = rows[2];
  const neither = rows[3];
  const frequency = (metric) => Math.sign(both[metric] / both[0] - neither[metric] / neither[0]);
  const up = ["더 드물었고", "비슷했고", "더 잦았고"][frequency(1) + 1];
  const relative = ["더 드물었습니다", "비슷했습니다", "더 잦았습니다"][frequency(2) + 1];
  byId("attention-answer").textContent = both[0] && neither[0]
    ? `기사 비중과 검색이 함께 오른 날은 둘 다 오르지 않은 날보다 주가 상승이 ${up}, 업종을 앞선 경우는 ${relative}.`
    : "두 그룹을 비교할 표본이 부족합니다.";
  byId("period-note").textContent = `${period.start}~${period.end} · 기준일 종가부터 5거래일 뒤 종가 · SBS·미디어오늘·프레시안`;
  byId("cards").replaceChildren(
    attentionCard("하이닉스 주가가 오른 날", 1, "상승", rows),
    attentionCard("반도체 업종을 앞선 날", 2, "초과", rows)
  );
  table("attention-table", ["그룹", "주가 상승", "업종 초과"],
    period.counts[Number(byId("attention-horizon").value) - 1].map(([n, up, ahead], i) => [groups[i], dayCount(up, n), dayCount(ahead, n)]));
}

function eventCount(match) {
  if (!match) return "비교 자료 부족";
  const [count, total] = match.split("/");
  return `${total}건 중 ${count}건`;
}

function renderDirection() {
  const results = data.directions[byId("direction-horizon").value][byId("scope").value];
  const agreement = (label) => eventCount(results.find((row) => row["판정"] === label)?.["방향 일치"]);
  byId("direction-answer").textContent = `호재 뒤 상승은 ${agreement("긍정")}, 악재 뒤 하락은 ${agreement("부정")}입니다.`;
  table("direction-table", ["판정", "사건", "주가 확인", "판정과 방향 일치", "평균 수익률", "업종 대비 평균"],
    results.map((row) => [row["판정"], row["사건 수"], row["주가 확인"],
      row["방향 일치"] ? eventCount(row["방향 일치"]) : "—", percent(row["하이닉스 평균 (%)"]), percent(row["지수 초과 평균 (%p)"], "%p")]));
}

function renderCase() {
  const item = data.cases[Number(byId("case-picker").value)];
  const [stock, sector, excess] = item.returns[4];
  byId("case-answer").textContent = stock == null ? `${item.title} · 5거래일 비교 자료 부족`
    : `${item.title} · 5거래일 주가 수익률 ${percent(stock)}${excess == null ? "" : ` · 업종 대비 ${percent(excess, "%p")}`}`;
  byId("case-reason").textContent = `${item.label} · ${item.reason}`;
  const link = byId("case-source");
  link.hidden = !item.url;
  if (item.url) {
    link.href = item.url;
    link.textContent = `${item.source} 원문`;
  } else {
    link.removeAttribute("href");
  }
  table("case-table", ["기간", "SK하이닉스", "KRX 반도체", "코스피", "업종 대비"],
    item.returns.map(([a, b, c, d], i) => [`${i + 1}거래일`, percent(a), percent(b), percent(d), percent(c, "%p")]));
}

function filterCases() {
  const picker = byId("case-picker");
  picker.replaceChildren();
  const label = byId("case-label").value;
  data.cases.forEach((item, index) => {
    if (label === "전체" || item.label === label) option(picker, index, `${item.date} · ${item.title}`);
  });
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

Object.keys(data.attention).forEach((period) => option(byId("period"), period));
for (let day = 1; day <= 5; day++) option(byId("attention-horizon"), day, `${day}거래일`);
byId("attention-horizon").value = "5";
[["period", renderAttention], ["attention-horizon", renderAttention], ["direction-horizon", renderDirection],
  ["scope", renderDirection], ["case-label", filterCases], ["case-picker", renderCase]]
  .forEach(([id, action]) => byId(id).addEventListener("change", action));
table("week-table", ["주 시작일", "매체", "반도체 기사", "전체 기사", "기사 비중"],
  data.weekly.map(({week, publisher, count, related}) => [week, publisher, related < 0 ? "—" : related, count < 0 ? "—" : count,
    count > 0 ? `${(related / count * 100).toFixed(1)}%` : "—"]));
table("signals", ["기간", "진입 방식", "거래 수", "비용 차감 수익률", "최대 낙폭"],
  data.signals.map(([period, rule, n, net, drawdown]) => [period, rule, n, percent(net), percent(drawdown)]));
renderAttention();
renderDirection();
filterCases();
navigate();
window.addEventListener("hashchange", navigate);
