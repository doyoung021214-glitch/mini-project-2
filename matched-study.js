(() => {
  const byId = id => document.getElementById(id);
  const range = byId('matched-range');
  const company = byId('matched-company');
  const date = byId('matched-date');
  const horizons = [1, 3, 5, 10];
  const signs = {1:'호재','-1':'악재',0:'판정 보류'};
  const dataset = () => range.value === 'wide' ? globalThis.matchedStudyWide : globalThis.matchedStudy;
  const percent = value => value == null ? '—' : (value > 0 ? '+' : '') + value.toFixed(2) + '%';
  const create = (tag,text,css) => {
    const node=document.createElement(tag);
    if (text != null) node.textContent=text;
    if (css) node.className=css;
    return node;
  };
  function renderRows(target,title,rows) {
    const table=create('table', null, 'cycle-table matched-table');
    table.setAttribute('aria-label',title);
    const head=create('thead');
    const columns=create('tr');
    for (const label of ['기간 · 분류',...horizons.map(n => n+'일')]) {
      const th=create('th',label);
      th.scope='col';
      columns.append(th);
    }
    head.append(columns);
    const body=create('tbody');
    for (const item of rows) {
      const row=create('tr');
      const th=create('th',`${item.period} · ${item.label}`);
      th.scope='row';
      th.append(create('small',`대조 ${item.pairs}/${item.total}`));
      row.append(th);
      for (const n of horizons) {
        const values=item.horizons[n];
        const td=create('td');
        td.append(create('span',percent(values.event),'cycle-positive'),create('span',percent(values.control),'matched-control'));
        if (values.delta != null) td.title=`발표일과 대조일 차이 ${values.delta.toFixed(2)}%p · ETF 차감 후 차이 ${values.excessDelta.toFixed(2)}%p`;
        row.append(td);
      }
      body.append(row);
    }
    table.append(head,body);
    target.replaceChildren(create('h4',title),table);
  }
  function renderCase() {
    const event=dataset().events.find(event => event.code===company.value && event.day===date.value);
    if (!event) return;
    const title=create('h4',event.title);
    const header=create('p',`${event.day} · ${signs[event.label]} · ${event.state}`,'evidence');
    const detail=create('p',event.reason);
    const sources=create('ul');
    for (const url of event.sources) {
      const link=create('a',new URL(url).hostname);
      link.href=url;
      link.target='_blank';
      link.rel='noopener noreferrer';
      const li=create('li');
      li.append(link);
      sources.append(li);
    }
    const matched=event.control ? create('p',`대조 기준일 ${event.control} · `+
      horizons.map(n => `${n}일 ${event.differences[n]>0 ? '+' : ''}${event.differences[n].toFixed(2)}%p`).join(' / ')+' (발표 후 수익률 − 대조일 수익률)','evidence') : null;
    const nodes=[header,title,detail];
    if (matched) nodes.push(matched);
    nodes.push(sources);
    byId('matched-case-result').replaceChildren(...nodes);
  }
  function setCompany() {
    const items=dataset().events.filter(event => event.code===company.value).slice().reverse();
    date.replaceChildren(...items.map(event => {
      const option=create('option',`${event.day} · ${event.title}`);
      option.value=event.day;
      return option;
    }));
    renderCase();
  }
  function render() {
    const current=dataset();
    renderRows(byId('matched-hynix'),'SK하이닉스',current.hynix);
    renderRows(byId('matched-others'),'다른 반도체 기업 · 삼성전자·DB하이텍·한미반도체',current.others);
    byId('matched-note').textContent=range.value==='wide' ?
      '허용폭을 넓히면 회복 확인 이전 하이닉스 악재 1일을 대조할 수 있었습니다. 한 사건의 결과입니다.' :
      '기본 범위에서는 하이닉스 호재 13일을 대조했습니다. 악재는 비슷한 대조일을 찾지 못했습니다.';
    renderCase();
  }
  company.addEventListener('change',setCompany);
  date.addEventListener('change',renderCase);
  range.addEventListener('change',render);
  setCompany();
  render();
})();
