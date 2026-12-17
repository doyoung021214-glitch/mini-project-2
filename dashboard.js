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
  const knownViews = ["attention", "direction", "cases", "timing", "methods"];
  const request = location.hash.slice(1);
  const study = new URLSearchParams(location.search).get("study");
  const active = knownViews.includes(request) ? request :
    (["sk","other","withoutSamsung","year","surprise","profit","legacy"].includes(study) ? "direction" : "timing");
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
window.addEventListener("hashchange", ()=>{
  navigate();
  if(!byId('direction').hidden)showEvent();
});

function plot(id, rows, labels, frequency) {
  const colors = ["var(--accent)","var(--compare)"];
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
  return data.study.filter(e=>['year','surprise','profit'].includes(key)?e.track===key:
    e.track==='news' && (e.code==='000660')===(key==='sk') && (key!=='withoutSamsung'||e.code!=='005930'))
    .sort((a,b)=>b.date.localeCompare(a.date));
}
function renderTimeline(rows,signal){
  byId('prediction-label').textContent=signal+' 기반 예측';
  const grid=byId('day-grid');
  const buttons=rows.map((e,index)=>{
    const button=document.createElement('button');
    button.type='button';
    button.dataset.index=index;
    const predicted=e[horizon]*e.sign>0;
    const baseline=e[horizon]>0;
    button.title=e.date+' · '+e.name+' · '+e.title+' · '+percent(e[horizon]);
    button.setAttribute('aria-label',button.title+' · '+signal+' 방향 '+(predicted?'일치':'불일치')+
      ' · 단순 상승 예측 '+(baseline?'일치':'불일치'));
    for(const hit of [predicted,baseline]){
      const cell=document.createElement('i');
      if(hit)cell.className='hit';
      button.append(cell);
    }
    button.addEventListener('click',()=>{
      byId('event-select').value=String(index);
      showEvent();
    });
    return button;
  });
  grid.classList.toggle('compact',rows.length<=32);
  grid.replaceChildren(...buttons.reverse());
  updateDayHint(grid);

}
function showSelection(e){
  const grid=byId('day-grid');
  for(const button of grid.children){
    const active=button.dataset.index===byId('event-select').value;
    if(button.getAttribute('aria-pressed')!==String(active))button.setAttribute('aria-pressed',String(active));
    if(active){
      const left=button.offsetLeft;
      if(left<grid.scrollLeft || left+button.offsetWidth>grid.scrollLeft+grid.clientWidth)
        grid.scrollLeft=left-grid.clientWidth/2+button.offsetWidth/2;
    }
  }
  const info=byId('day-info');
  const link=document.createElement('button');
  link.type='button';
  link.textContent=e.date+' · '+e.name+' · '+e.title+' ↘';
  link.onclick=()=>byId('source-title').focus();
  const value=document.createElement('strong');
  value.textContent=horizon+'거래일 '+percent(e[horizon]);
  value.className=tone(e[horizon]);
  info.replaceChildren(link,value);
}
function showEvent(){
  const e=studyRows()[Number(byId('event-select').value)];
  if(!e)return;
  showSelection(e);
  byId('event-text').textContent=e.name+' · '+e.date+' 발표 — '+e.reason.replace(/\.?$/,'.')+' 관찰 기간 '+e.entry+' ~ '+e.exit;
  byId('event-links').replaceChildren(...e.sources.map(s=>{
    const a=document.createElement('a');
    a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';
    a.textContent=s.title+' ↗';return a;
  }));
  byId('event-results').innerHTML=[['1일째 종가','1'],['5일째 종가','5'],['최고가','high'],['최저가','low']]
    .map(([name,k])=>`<div>${name}<strong class="${tone(e[k])}">${percent(e[k])}</strong></div>`).join('');
}
let horizon=5;
const tone=v=>v>0?'gain':v<0?'loss':'flat';
function renderComparison(rows,labels){
  const mode=byId('return-mode').value;
  const unit=mode?'%p':'%';
  const prior=Number(byId('lookback').value);
  const samples=labels.map((label,i)=>{
    const all=rows.filter(r=>r.sign===(i?-1:1));
    const paired=all.filter(r=>r[-prior]!=null && r[horizon]!=null);
    const avg=h=>paired.reduce((total,r)=>total+r[mode+h],0)/paired.length;
    return {label,n:paired.length,excluded:all.length-paired.length,values:[avg(-prior),avg(horizon)]};
  });
  const values=samples.flatMap(s=>s.values);
  const top=Math.max(0,...values), bottom=Math.min(0,...values);
  const span=top-bottom||1;
  const zero=32+118*top/span;
  byId('paired-bars').style.setProperty('--zero',zero+'px');
  byId('paired-bars').innerHTML=samples.map(({label,n,values})=>
    `<section><h4>${label} <span>${n}건</span></h4>${values.map((v,i)=>
      `<div class="column ${tone(v)}"><span>${i?'후':'전'} ${i?horizon:prior}거래일</span>
      <div class="block" style="height:${118*Math.abs(v)/span}px"><strong>${percent(v,unit)}</strong></div></div>`).join('')}</section>`
  ).join('');
  const {label,n,values:[pre,post],excluded}=samples[0];
  const subject=({증가:'영업이익이 늘어난',개선:'실적이 개선된',서프라이즈:'서프라이즈로 분류한'})[label]||'호재로 분류한';
  const message=prior===horizon && !mode && pre>0 && post>0 && pre/post>1.5 && pre/post<10
    ? `${subject} ${n}건은 발표 전 평균 상승폭이 발표 후의 약 ${Number((pre/post).toFixed(1))}배였습니다.`
    : `${subject} ${n}건의 ${mode?'업종 대비 평균 수익률':'평균 수익률'}은 발표 전 ${percent(pre,unit)}, 발표 후 ${percent(post,unit)}였습니다.`;
  byId('matched-note').textContent=message;
  const all=rows.filter(e=>e.sign===1);
  const fullMean=percent(all.reduce((sum,e)=>sum+e[mode+horizon],0)/all.length,unit);
  const omitted=samples.reduce((n,s)=>n+s.excluded,0);
  byId('sample-note').textContent=omitted?
    `상장주식 수가 바뀐 ${omitted}건을 뺐습니다. ${label} 전체 ${all.length}건의 발표 후 평균은 ${fullMean}입니다.`:'발표 전후에 같은 사건을 비교했습니다.';
  byId('study-rule').textContent=`2024. 12. 7. ~ 2026. 12. 6. 발표 기준 · 발표 전은 직전 거래일 종가까지, 발표 후는 다음 거래일 시가부터 ${horizon}거래일째 종가까지 계산했습니다.`+(mode?' 그래프는 종목 수익률에서 같은 기간의 지수 수익률을 뺀 값입니다.':'');
}
function studyLabels(){
  return ({profit:['증가','감소'],year:['개선','악화'],surprise:['서프라이즈','쇼크']})[byId('study-choice').value]||['호재','악재'];
}
let lastNews='sk';
for(const tab of document.querySelectorAll('[data-track]'))tab.addEventListener('click',()=>{
  byId('study-choice').value=tab.dataset.track==='sk'?lastNews:tab.dataset.track;
  renderStudy();
});
function renderStudy(reset=true){
  const key=byId('study-choice').value;
  const market=key==='surprise',year=key==='year',profit=key==='profit'||year;
  if(!profit&&!market)lastNews=key;
  for(const tab of document.querySelectorAll('[data-track]'))tab.setAttribute('aria-pressed',String(tab.dataset.track===(market?'surprise':profit?'year':'sk')));
  const summary=byId('track-summary');
  summary.hidden=!(year||market);
  summary.textContent=market?'발표 전 시장 예상 영업이익보다 20% 이상 높으면 서프라이즈, 20% 이상 낮으면 쇼크입니다.':'전년 동기와 비교해 흑자·적자로 전환하거나, 흑자였던 영업이익이 50% 이상 변한 분기입니다.';
  byId('study-sample-scope').hidden=key!=='sk';
  byId('legacy').hidden=key!=='legacy';
  byId('expanded').hidden=byId('window-switch').hidden=key==='legacy';
  if(key==='legacy')return;
  const rows=studyRows(),labels=studyLabels();
  const hits=rows.filter(r=>r[horizon]*r.sign>0).length;
  const base=rows.filter(r=>r[horizon]>0).length;
  const diff=hits-base;
  const signal=market?'실적 차이':profit?'영업이익':'뉴스';
  const headline=byId('study-title');
  const emphasis=document.createElement('em');
  emphasis.textContent=diff?Math.abs(diff)+'건 '+(diff>0?'더':'덜'):'같은 수를';
  headline.replaceChildren(signal+' 방향을 따랐을 때 ',emphasis,' 맞혔습니다.');
  if(!diff){
    emphasis.textContent=rows.length+'건 중 '+hits+'건';
    headline.replaceChildren('두 방법 모두 ',emphasis,' 맞혔습니다.');
  }else if(market||year){
    headline.replaceChildren('실적을 기준으로 예측할 때 ',emphasis,' 맞혔습니다.');
  }
  const rules=market?['서프라이즈는 상승, 쇼크는 하락으로 예상','실적과 관계없이 모두 상승으로 예상']:profit
    ? ['영업이익이 늘면 상승, 줄면 하락으로 예상','영업이익과 관계없이 모두 상승으로 예상']
    : ['호재는 상승, 악재는 하락으로 예상','뉴스와 관계없이 모두 상승으로 예상'];
  byId('comparison-reason').textContent=(market?'시장 예상치와의 차이가':profit?'영업이익 변화가':'뉴스 분석이')+
    ' 주가 방향 예측에 도움이 되는지 확인하기 위해, 매번 상승을 예상한 결과와 비교했습니다.';
  byId('study-cards').replaceChildren(...[hits,base].map((n,i)=>{
    const rate=(100*n/rows.length).toFixed(1)+'%';
    const unit=key==='sk'?'일':'건';
    const card=countCard(i?'단순 상승 예측':signal+' 기반 예측',rows.length+unit+' 중 '+n+unit,rules[i]);
    const ring=document.createElement('div');
    ring.className='ring';
    ring.style.setProperty('--v',rate);
    ring.innerHTML=`<b><span>적중률</span>${rate}</b>`;
    card.prepend(ring);
    return card;
  }));
  const detail=labels.map((l,k)=>{
    const g=rows.filter(e=>e.sign===(k?-1:1));
    return l+' 후 '+(k?'하락':'상승')+' '+g.length+'건 중 '+g.filter(r=>r[horizon]*r.sign>0).length+'건';
  });
  const note={
    sk:'같은 날의 발표는 한 번만 셌습니다. 이 표본만으로 예측력을 단정하기 어렵습니다.',
    other:'46개 기업의 악재 26건 중 삼성전자가 7건입니다. 호재가 악재보다 약 7배 많습니다.',
    withoutSamsung:'45개 기업의 발표입니다. 삼성전자를 제외해도 호재가 악재보다 약 9배 많습니다.',
    surprise:'3개 기업 6건만 비교했습니다. 표본이 작아 예측력을 판단하기 어렵습니다.',
    year:'66개 기업의 311건이 100일에 몰려 있습니다. 같은 날의 시장 움직임이 여러 기업에 반영됩니다.',
    profit:'전년 동기 대비 영업이익 증감과 주가를 비교했습니다. 시장 기대치는 반영하지 않았습니다.'
  }[key];
  byId('study-limit').innerHTML=`<strong>${detail.join('</strong><strong>')}</strong><span>${note}</span>`;
  renderComparison(rows,labels);
  renderTimeline(rows,signal);
  if(reset){
    const select=byId('event-select');select.replaceChildren();
    rows.forEach((e,i)=>option(select,i,e.date+' · '+e.name+' · '+labels[e.sign>0?0:1]+' · '+e.title));
  }
  showEvent();
}
document.querySelectorAll('[data-study]').forEach(link=>link.addEventListener('click',()=>{
  byId('study-choice').value=link.dataset.study;
  renderStudy();
}));
byId('study-choice').addEventListener('change',()=>renderStudy());
for(const id of ['return-mode','lookback'])byId(id).addEventListener('change',()=>renderComparison(studyRows(),studyLabels()));
const switches=document.querySelectorAll('#window-switch button');
switches.forEach(button=>button.addEventListener('click',()=>{
  horizon=Number(button.dataset.days);
  switches.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  byId('lookback').value=String(horizon);
  renderStudy(false);
}));
byId('event-select').addEventListener('change',showEvent);
const requestedStudy=new URLSearchParams(location.search).get('study');
if(['sk','other','withoutSamsung','year','surprise','profit','legacy'].includes(requestedStudy)) byId('study-choice').value=requestedStudy;
renderStudy();

function updateDayHint(grid){
  if(!grid.clientWidth)return;
  const clipped=grid.scrollWidth>grid.clientWidth+1;
  byId('day-hint').textContent='시간순 · 한 열에 발표 1건 · '+(clipped?'좌우로 넘겨 보세요':'열을 선택해 결과 보기');
  const current=grid.querySelector('[aria-pressed=true]');
  if(clipped && current)grid.scrollLeft=current.offsetLeft-grid.clientWidth/2+current.offsetWidth/2;
}
new ResizeObserver(([entry])=>updateDayHint(entry.target)).observe(byId('day-grid'));
