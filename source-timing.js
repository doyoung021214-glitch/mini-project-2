(() => {
  const study = globalThis.cycleStudy;
  const byId = id => document.getElementById(id);
  const el = (tag, text, css) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (css) node.className = css;
    return node;
  };
  const horizons = [1, 3, 5, 10];
  const number = (v, unit) => v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(2) + unit;
  const labels = {1:'호재','-1':'악재',0:'판정 보류'};
  const metric = byId('cycle-metric');

  function renderComparison() {
    const unit = metric.value === 'ret' ? '%' : '%p';
    const table = el('table', null, 'cycle-table');
    table.setAttribute('aria-label', '업황 회복 확인 전후 호재와 악재 평균 수익률');
    const header = el('tr');
    for (const label of ['기간', ...horizons.map(n => n + '일')]) {
      const cell = el('th', label);
      cell.scope = 'col';
      header.append(cell);
    }
    const head = el('thead');
    head.append(header);
    const body = el('tbody');
    for (const period of study.summary[metric.value]) {
      const row = el('tr');
      const title = el('th', period.name);
      title.scope = 'row';
      title.append(el('small', `${period.total}일 · 호재 ${period.positive} / 악재 ${period.negative}`));
      row.append(title);
      for (const n of horizons) {
        const stats = period.horizons[n];
        const cell = el('td');
        cell.append(el('span', number(stats.means['1'], unit), 'cycle-positive'),
          el('span', number(stats.means['-1'], unit), 'cycle-negative'));
        row.append(cell);
      }
      body.append(row);
    }
    table.append(head, body);
    byId('cycle-comparison').replaceChildren(table);
  }

  metric.addEventListener('change', renderComparison);
  renderComparison();
})();
