(() => {
  const byId = id => document.getElementById(id);
  const range = byId('matched-range');
  const horizons = [1, 3, 5, 10];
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
  function render() {
    const current=dataset();
    renderRows(byId('matched-hynix'),'SK하이닉스',current.hynix);
    renderRows(byId('matched-others'),'다른 반도체 기업 · 삼성전자·DB하이텍·한미반도체',current.others);
    const overall = label => current.hynix.find(item => item.period === '전체' && item.label === label);
    const good = overall('호재');
    const bad = overall('악재');
    const scope = range.value === 'wide' ? '허용폭을 1.5배로 넓히면' : '기본 범위에서는';
    const negative = bad.pairs
      ? `악재 ${bad.total}일 중 ${bad.pairs}일에 대조일을 찾았습니다.`
      : `악재 ${bad.total}일은 대조일을 찾지 못했습니다.`;
    byId('cycle-matched-note').textContent =
      `${scope} 하이닉스 호재 ${good.total}일 중 ${good.pairs}일에 대조일을 찾았습니다. ${negative}`;
  }
  range.addEventListener('change',render);
  render();
})();
