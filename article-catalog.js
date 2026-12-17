(() => {
  const catalog = globalThis.articleCatalog.events;
  const byId = id => document.getElementById(id);
  const company = byId('catalog-company'), kind = byId('catalog-kind');
  const sign = byId('catalog-sign'), search = byId('catalog-search');
  const select = byId('catalog-event'), result = byId('catalog-result');
  const range = byId('matched-range');
  const labels = {'1':'호재','-1':'악재','0':'판정 보류'};
  const days = [1,3,5,10];
  const node = (tag,text,css) => {
    const element = document.createElement(tag);
    if (text != null) element.textContent = text;
    if (css) element.className = css;
    return element;
  };
  const option = (value,text) => {
    const element=node('option',text);
    element.value=value;
    return element;
  };
  function fill(select, values) {
    select.replaceChildren(option('','전체'),...values.map(value => option(value,value)));
  }
  function pct(value,unit='%') {
    return value == null ? '—' : (value > 0 ? '+' : '')+value.toFixed(2)+unit;
  }
  function card(label) {
    const element=node('div',null,'catalog-card');
    element.append(node('h4',label));
    return element;
  }
  function duration(minutes) {
    if (minutes===0) return '시간차 기준';
    const hours=Math.floor(minutes/60);
    return (hours ? hours+'시간 ' : '')+(minutes%60)+'분 뒤';
  }
  function renderEvent() {
    const item=catalog.find(row => row.id===select.value);
    if (!item) {
      result.replaceChildren(node('p','조건에 맞는 발표가 없습니다.'));
      return;
    }
    const headline=node('h4',item.title,'catalog-headline');
    const sourceLine=node('p',`${item.day} · ${item.name} · ${item.origin}`,'evidence');
    const cards=node('div',null,'catalog-cards');
    const classification=card('사건 유형');
    classification.append(node('strong',item.group),node('p',item.category));
    const direction=card('기업에 미치는 방향');
    direction.append(node('strong',labels[item.direction]),node('p',item.rule),
      node('p','발표 근거 · '+item.reason,'evidence'));
    const reaction=card('실제 주가 반응');
    reaction.append(node('p',(item.entry ? `비교 시작 ${item.entry} · ` : '')+item.priceBasis,'evidence'));
    const values=node('dl',null,'catalog-returns');
    for (const day of days) {
      const info=item.returns[day];
      const block=node('div');
      block.append(node('dt',`${day}거래일`),node('dd',pct(info.value),
        info.value == null ? '' : info.value > 0 ? 'cycle-positive' : info.value < 0 ? 'cycle-negative' : ''));
      if (info.reason) block.append(node('small',info.reason,'evidence'));
      values.append(block);
    }
    reaction.append(values);
    cards.append(classification,direction,reaction);
    const links=node('ul',null,'timing-docs');
    for (const doc of item.docs) {
      const li=node('li');
      const title=node('a',doc.title);
      const url=new URL(doc.url);
      if (url.protocol==='https:' || url.protocol==='http:') {
        title.href=url.href;
        title.target='_blank';
        title.rel='noopener noreferrer';
      }
      li.append(node('strong',doc.publisher),title,node('span',doc.time ? doc.time+' KST' : '발행 시각 미확인','evidence'));
      if (doc.minutes!=null) li.append(node('span',duration(doc.minutes),'timing-lag'));
      links.append(li);
    }

    const matchedData=range.value==='wide' ? globalThis.matchedStudyWide : globalThis.matchedStudy;
    const matched=item.origin==='5년 및 비교 기업 검토' ?
      matchedData.events.find(event => event.code===item.code && event.day===item.day) : null;
    const output=[sourceLine,headline,cards];
    if (matched?.control) output.push(node('p',
      `유사 대조일 ${matched.control} · 발표 후 수익률과의 차이 `+
      days.map(day => `${day}일 ${pct(matched.differences[day],'%p')}`).join(' / '),'evidence'));
    output.push(node('h4','기사·공시 원문'),links);
    result.replaceChildren(...output);
  }

  function update() {
    const previous=select.value;
    const query=search.value.trim().toLocaleLowerCase('ko-KR');
    const matches=catalog.filter(item =>
      (!company.value || item.name===company.value)
      && (!kind.value || item.group===kind.value)
      && (!sign.value || String(item.direction)===sign.value)
      && (!query || `${item.title} ${item.reason} ${item.name} ${item.day}`.toLocaleLowerCase('ko-KR').includes(query)));
    select.replaceChildren(...matches.map(item => option(item.id,`${item.day} · ${item.name} · ${item.title}`)));
    select.disabled=!matches.length;
    if (matches.some(item => item.id===previous)) select.value=previous;
    byId('catalog-count').textContent=`전체 ${catalog.length}개 중 ${matches.length}개`;
    renderEvent();
  }

  const values=field => [...new Set(catalog.map(row=>row[field]))].sort((a,b)=>a.localeCompare(b,'ko'));
  fill(company,values('name'));
  fill(kind,values('group'));
  company.value='SK하이닉스';
  for(const filter of [company,kind,sign]) filter.addEventListener('change',update);
  search.addEventListener('input',update);
  select.addEventListener('change',renderEvent);
  range.addEventListener('change',renderEvent);
  update();
})();
