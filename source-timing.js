(() => {
  const study = globalThis.cycleStudy;
  const sources = new Map(globalThis.sourceTiming.map(event => [event.date, event]));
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

  const picker = byId('timing-event');
  const filter = byId('timing-filter');
  const panel = byId('timing-event-panel');
  const eligibility = {
    all: () => true,
    positive: event => event.label === 1,
    negative: event => event.label === -1,
    hold: event => event.label === 0,
    before: event => event.period === 'before',
    after: event => event.period === 'after'
  };
  function lag(minutes) {
    if (minutes == null) return '—';
    if (minutes === 0) return '기준';
    const hours = Math.floor(minutes / 60);
    return `${hours ? hours + '시간 ' : ''}${minutes % 60}분 뒤`;
  }
  function renderEvent() {
    const event = study.events.find(row => row.day === picker.value);
    if (!event) {
      panel.replaceChildren(el('p', '해당하는 발표일이 없습니다.'));
      return;
    }
    const source = sources.get(event.day);
    const header = el('div', null, 'timing-event-header');
    header.append(el('p', `${event.category} · ${labels[event.label]} · ${event.period === 'before' ? '회복 확인 이전' : '회복 확인 이후'}`, 'evidence'),
      el('h4', event.title), el('p', event.reason));
    const sample = event.entry ? `주가 비교 시작 ${event.entry} · ` + horizons.map(n => `${n}일 ${number(event.moves[n].ret,'%')}`).join(' / ') :
      `5년 수익률 비교 제외 · ${event.excluded}`;
    header.append(el('p', sample, 'evidence'), el('p', `가장 이른 확인 시각 · ${source.first ?? '시각 미확인'}`, 'evidence'));
    const list = el('ul', null, 'timing-docs');
    for (const doc of source.documents) {
      const row = el('li');
      const link = el('a', doc.title);
      const url = new URL(doc.url);
      if (['http:', 'https:'].includes(url.protocol)) {
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      row.append(el('strong', doc.publisher), link,
        el('span', doc.time ? `${doc.time} · ${doc.basis}` : '시각 미확인', 'evidence'),
        el('span', lag(doc.minutes), 'timing-lag'));
      list.append(row);
    }
    panel.replaceChildren(header, list);
  }
  function filterEvents(choose) {
    const rows = study.events.filter(eligibility[filter.value]).slice().reverse();
    picker.replaceChildren(...rows.map(event => {
      const option = el('option', `${event.day} · ${event.title}`);
      option.value = event.day;
      return option;
    }));
    if (rows.some(event => event.day === choose)) picker.value = choose;
    renderEvent();
  }

  metric.addEventListener('change', renderComparison);
  filter.addEventListener('change', () => filterEvents(picker.value));
  picker.addEventListener('change', renderEvent);
  renderComparison();
  filterEvents('2026-06-01');
})();
