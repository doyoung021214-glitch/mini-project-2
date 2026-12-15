"use strict";

const data = globalThis.researchData;
const byId = (id) => document.getElementById(id);
const dayCount = (count, n) => n ? `${n}일 중 ${count}일` : "비교 자료 부족";
const percent = (n, unit = "%") => n == null ? "—" : `${n > 0 ? "+" : ""}${n.toFixed(2)}${unit}`;

function option(select, value, label = value) {
  select.add(new Option(label, value));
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
    countCard("기사 비중과 검색이 함께 증가", dayCount(both[metric], both[0]), note),
    countCard("둘 다 증가하지 않음", dayCount(neither[metric], neither[0]), note),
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
  drawAttention(period, both, neither);
}

function eventCount(match) {
  if (!match) return "비교 자료 부족";
  const [count, total] = match.split("/");
  return `${total}건 중 ${count}건`;
}

function averageRanges(node, events, periods) {
  const rows = ["호재","악재"].map(label => {
    const samples = events.filter(e=>e.label===label).map(e=>e.ranges[periods[0]-1]);
    return [label, ...[0,1].map(i=>samples.reduce((s,r)=>s+r[i],0)/samples.length)];
  });
  const max = Math.max(1,...rows.flatMap(r=>r.slice(1).map(Math.abs)));
  node.innerHTML = rows.map(([label,high,low]) =>
    `<div class="return-block"><b>${label} · ${periods[0]}거래일</b>${[high,low].map((n,i)=>
      `<div class="delta">${i?'저가':'고가'}<div><i style="width:${50*Math.abs(n)/max}%;${n<0?'right:50%;background:#355dea':'left:50%;background:#d95242'}"></i></div><b>${percent(n)}</b></div>`).join('')}</div>`
  ).join('');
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
  drawReturns(scope, horizon);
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
}

function renderReviewedDirection(){
  byId('review-bars').innerHTML=Object.values(data.reviewedDirection).map(({cases,priceLabel})=>
    `<div><strong>${priceLabel}</strong>${[1,5].map(h=>{
      const observed=cases.filter(e=>e['day'+h]!=null);
      const hits=observed.filter(e=>e['day'+h]*(e.label==='호재'?1:-1)>0).length;
      return `<div class="bar"><div>${h}거래일 <b>${observed.length}건 중 ${hits}건</b></div><div class="track"><i style="width:${100*hits/observed.length}%"></i></div></div>`;
    }).join('')}</div>`
  ).join('');
}

const collections={main:[]};
for(const key of ['cases','directionSources',...Object.keys(data.reviewedDirection)]){
  const main = key==='cases'||key==='directionSources';
  const list=main?data[key]:data.reviewedDirection[key].cases;
  const entries=list.map((c,i)=>({...c,main,source:c.source||c.publisher,
    label:({긍정:'호재',부정:'악재'})[c.label||c.direction]||c.label,
    ranges:data.ranges[key][i]}));
  if(main)collections.main.push(...entries);
  else collections[key]=entries;
}
collections.main.sort((a,b)=>a.date.localeCompare(b.date));
let items;
function setCollection(){
  items=collections[byId('collection').value];
  const select=byId('case-label');
  select.replaceChildren();
  for(const label of new Set(['전체',...items.map(c=>c.label)]))option(select,label);
  filterCases();
}

const pageSize = 5;
let casePage = 0;
let caseIndex = 0;
let filteredCases = [];

function renderCase() {
  const item=items[caseIndex];
  const name=item.target==='국내 반도체 업종'?'KRX 반도체':item.target||'SK하이닉스';
  const values=item.returns ? item.returns.map(r=>r.slice(0,2)) : item.ranges.map(r=>[r?.[2]??null]);
  plot('case-chart',values,item.returns?[name,'KRX 반도체']:[name],false);
  byId('case-meta').textContent=item.date+' · '+item.label+' · '+name;
  byId('case-title').textContent=item.title;
  byId('case-first').textContent=percent(values[0][0]);
  byId('case-stock').textContent=percent(values[4][0]);
  byId('case-reason').textContent=item.reason+
    (item.main && ['호재','악재'].includes(item.label) && !item.ranges[4] ?
      ' 상장주식 수가 바뀌어 두 기간의 방향 비교에서 제외했습니다.' : '');
  const link = byId("case-source");
  link.hidden = !item.url;
  if (item.url) {
    link.href = item.url;
    link.textContent = `${item.source} 원문`;
  } else {
    link.removeAttribute("href");
  }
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
    const item = items[index];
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
  filteredCases = items.flatMap((item, index) => label === "전체" || item.label === label ? [index] : []);
  casePage = 0;
  caseIndex = filteredCases[0];
  renderCaseList();
  renderCase();
}

function navigate() {
  const request = location.hash.slice(1) || "direction";
  const active = ["attention", "direction", "cases", "methods"].includes(request) ? request : "attention";
  window.scrollTo(0,0);
  document.querySelectorAll("nav a").forEach((link) => {
    const name = link.dataset.view;
    byId(name).hidden = name !== active;
    if (name === active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

for(const [id,fn] of Object.entries({period:renderAttention,'direction-horizon':renderDirection,
  scope:renderDirection,collection:setCollection,'case-label':filterCases})){
  byId(id).addEventListener('change',fn);
}
byId("case-prev").addEventListener("click", () => { casePage--; renderCaseList(); });
byId("case-next").addEventListener("click", () => { casePage++; renderCaseList(); });
renderAttention();
renderDirection();
renderReviewedDirection();
setCollection();
navigate();
window.addEventListener("hashchange", navigate);

function plot(id, rows, labels, frequency) {
  const colors = ["#355dea","#008475"];
  const nums = rows.flat().filter(n => n != null);
  const step = frequency ? 25 : Math.max(1, Math.ceil((Math.max(...nums,0)-Math.min(...nums,0))/4));
  const lo = frequency ? 0 : Math.floor(Math.min(...nums,0)/step)*step;
  const hi = frequency ? 100 : Math.max(lo+step,Math.ceil(Math.max(...nums,0)/step)*step);
  const x = i => 49+i*87;
  const y = v => 179-(v-lo)/(hi-lo)*155;
  let svg = '';
  for(let n=lo;n<=hi;n+=step) {
    svg += `<path d="M44 ${y(n)}H405" stroke="${n===0?'#b9c5da':'#e6eaf3'}"/><text x="38" y="${y(n)+5}" text-anchor="end">${n}%</text>`;
  }
  rows.forEach((row,i)=>{
    svg += `<text x="${x(i)}" y="201" text-anchor="middle">${i+1}일</text>`;
    row.forEach((v,k)=>{
      if(v==null)return;
      const prev=rows[i-1]?.[k];
      if(prev!=null)svg+=`<path d="M${x(i-1)} ${y(prev)} L${x(i)} ${y(v)}" stroke="${colors[k]}" stroke-width="3" ${k?'stroke-dasharray="6 3"':''}/>`;
      svg+=`<circle cx="${x(i)}" cy="${y(v)}" r="5" stroke="white" stroke-width="2" fill="${colors[k]}"><title>${labels[k]} · ${i+1}거래일 ${v.toFixed(1)}%</title></circle>`;
    });
  });
  const desc=rows.map((r,i)=> (i+1)+'거래일 '+r.map((v,k)=>labels[k]+' '+(v==null?'자료 없음':v.toFixed(1)+'%')).join(', ')).join('. ');
  byId(id).innerHTML=`<div class="legend">${labels.map(l=>`<span>${l}</span>`).join('')}</div><svg viewBox="0 0 420 212" role="img" aria-label="${desc}">${svg}</svg>`;
}

function drawAttention(period, both, neither){
  const labels=['함께 증가','둘 다 늘지 않음'];
  const share=(r,k)=>100*r[k]/r[0];
  byId('industry-bars').replaceChildren();
  [both,neither].forEach((r,i)=>{
    const card=byId('cards').children[i];
    const v=share(r,1).toFixed(1);
    card.insertAdjacentHTML('beforeend',`<div class="ring" style="--v:${v}%"><b>${v}%</b></div>`);
    const w=share(r,2).toFixed(1);
    byId('industry-bars').insertAdjacentHTML('beforeend',`<div class="bar"><div>${labels[i]} <b>${dayCount(r[2],r[0])} · ${w}%</b></div><div class="track"><i style="width:${w}%"></i></div></div>`);
  });
  plot('trend',period.counts.map(rs=>rs.slice(2).map(r=>share(r,1))),labels,true);
}
function drawReturns(scope,horizon){
  const pairs=['1','5'].map(h=>data.directions[h][scope].filter(r=>r['방향 일치']).map(r=>r['하이닉스 평균 (%)']));
  const max=Math.max(1,...pairs.flat().map(Math.abs));
  byId('returns-chart').innerHTML=pairs.map((vs,i)=>`<div class="return-block ${Number(horizon)===(i?5:1)?'chosen':''}"><b>${i?5:1}거래일</b>${vs.map((n,k)=>`<div class="delta">${k?'악재':'호재'}<div><i style="width:${Math.abs(n)*50/max}%;${n<0?'right:50%;background:#355dea':'left:50%;background:#d95242'}"></i></div><b>${percent(n)}</b></div>`).join('')}</div>`).join('');
}

function studyRows(){
  const key=byId('study-choice').value;
  return data.study.filter(e=>key==='profit'?e.track==='profit':
    e.track==='news' && (e.code==='000660')===(key==='sk'))
    .sort((a,b)=>b.date.localeCompare(a.date));
}
function showEvent(){
  const e=studyRows()[Number(byId('event-select').value)];
  if(!e)return;
  byId('event-text').textContent=e.name+' · '+e.date+' 발표 — '+e.reason.replace(/\.?$/,'.')+' 관찰 기간 '+e.entry+' ~ '+e.exit;
  byId('event-links').replaceChildren(...e.sources.map(s=>{
    const a=document.createElement('a');
    a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';
    a.textContent=s.title+' ↗';return a;
  }));
  byId('event-results').innerHTML=[['1일째 종가','1'],['5일째 종가','5'],['최고가','high'],['최저가','low']]
    .map(([name,k])=>`<div>${name}<strong>${percent(e[k])}</strong></div>`).join('');
}
function chartValues(rows,hs){
  const mode=byId('return-mode').value;
  const points=hs.map(h=>[1,-1].map(s=>{
    const values=rows.filter(r=>r.sign===s && r[mode+h]!=null).map(r=>r[mode+h]);
    return {n:values.length,v:values.reduce((a,b)=>a+b,0)/values.length};
  }));
  return points;
}
function studyChart(id,labels,hs,points,max){
  const mode=byId('return-mode').value;
  byId(id).innerHTML=points.map((pair,i)=>`<div class="study-row"><b>${Math.abs(hs[i])}거래일</b>${pair.map(({n,v},k)=>
    `<div class="delta"><span>${labels[k]} ${n}건</span><div><i style="width:${Math.abs(v)*50/max}%;${v<0?'right:50%;background:#355dea':'left:50%;background:#d95242'}"></i></div><b>${percent(v,mode?'%p':'%')}</b></div>`).join('')}</div>`).join('');
}
function renderStudy(reset=true){
  const key=byId('study-choice').value;
  byId('legacy').hidden=key!=='legacy';
  byId('expanded').hidden=key==='legacy';
  if(key==='legacy')return;
  const rows=studyRows(),profit=key==='profit',labels=profit?['증가','감소']:['호재','악재'];
  const hits=(r,h)=>r.filter(e=>e[h]*e.sign>0).length;
  const name={sk:'SK하이닉스',other:'다른 7개 기업',profit:'9개 기업의 영업이익'}[key];
  byId('study-title').textContent=name+' · '+rows.length+'건 중 '+hits(rows,5)+'건에서 5거래일 뒤 주가 방향이 일치했습니다.';
  byId('study-cards').replaceChildren(...[1,5].map(h=>{
    const detail=labels.map((l,k)=>{
      const g=rows.filter(e=>e.sign===(k?-1:1));
      return l+' 후 '+(k?'하락 ':'상승 ')+g.length+'건 중 '+hits(g,h)+'건';
    });
    return countCard(h+'거래일 방향 일치',rows.length+'건 중 '+hits(rows,h)+'건',detail.join(' · '));
  }));
  byId('study-limit').textContent={
    sk:'모든 날에 상승을 예상했다면 21건 중 11건이 맞습니다. 뉴스 방향을 따랐을 때는 2건 더 맞았지만, 기존 6개월보다 앞선 기간의 7건이 모두 호재라 예측력을 단정하기 어렵습니다.',
    other:'호재 30건에 악재는 1건입니다. 악재 평균은 단 한 기업의 사례이므로 일반화할 수 없습니다.',
    profit:'전년 동기보다 영업이익이 늘면 상승, 줄면 하락을 예상한 단순 비교입니다. 시장 기대치와의 차이는 반영하지 않았습니다.'
  }[key];
  const before=[-10,-5,-3,-1],after=[1,5];
  const pre=chartValues(rows,before),post=chartValues(rows,after);
  const scale=Math.max(1,...[...pre,...post].flat().map(p=>Math.abs(p.v)));
  studyChart('prior-chart',labels,before,pre,scale);
  studyChart('after-chart',labels,after,post,scale);
  const mode=byId('return-mode').value;
  const matched=rows.filter(e=>e.sign===1 && e['-5']!=null);
  const avg=h=>percent(matched.reduce((a,e)=>a+e[mode+h],0)/matched.length,mode?'%p':'%');
  byId('matched-note').textContent=key==='sk'
    ? `호재 13건 중 2건은 발표 전 상장주식 수가 바뀌었습니다. 같은 11건만 비교하면 5거래일 평균은 발표 전 ${avg(-5)}, 발표 후 ${avg(5)}입니다.`
    : '두 그래프는 같은 눈금을 사용합니다. 발표 전후의 움직임만으로 뉴스의 영향을 단정할 수 없습니다.';
  if(reset){
    const select=byId('event-select');select.replaceChildren();
    rows.forEach((e,i)=>option(select,i,e.date+' · '+e.name+' · '+labels[e.sign>0?0:1]+' · '+e.title));
    showEvent();
  }
}
document.querySelectorAll('[data-study]').forEach(link=>link.addEventListener('click',()=>{
  byId('study-choice').value=link.dataset.study;
  renderStudy();
}));
byId('study-choice').addEventListener('change',()=>renderStudy());
byId('return-mode').addEventListener('change',()=>renderStudy(false));
byId('event-select').addEventListener('change',showEvent);
renderStudy();
