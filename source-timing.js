(() => {
  const events = globalThis.sourceTiming;
  const byId = id => document.getElementById(id);
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const percentage = value => `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
  const metric = (value, label) => {
    const node = element('div', null, 'panel timing-metric');
    node.append(element('strong', value), element('span', label));
    return node;
  };
  const periods = [
    ['최근 2년', events.filter(event => event.period === 'recent')],
    ['이전 3년', events.filter(event => event.period === 'older')],
    ['전체 5년', events]
  ];
  const links = new Set(events.flatMap(event => event.documents.map(doc => doc.url)));
  const dated = events.filter(event => event.legacy);
  const timed = events.filter(event => event.timed);
  byId('timing-counts').append(
    metric(`${links.size}건`, '공개 기사·공시 출처'),
    metric(`${events.length}일`, '같은 날 문서를 묶은 발표일'),
    metric(`${dated.length}일`, '날짜 기준 주가 방향 비교')
  );
  const archive = globalThis.sourceArchive;
  const newsroom = archive.reduce((total, period) => total + period.newsroom, 0);
  const kind = archive.reduce((total, period) => total + period.kind, 0);
  byId('timing-coverage').textContent = `이전 3년 뉴스룸 게시물 ${newsroom.toLocaleString('ko-KR')}개와 거래소 공시 ${kind.toLocaleString('ko-KR')}건을 검토했습니다. 전체 ${timed.length}일은 공개 시각을 적용해 주가를 비교했습니다.`;

  function renderComparison() {
    const key = byId('timing-basis').value;
    const horizon = byId('timing-horizon').value;
    const relative = horizon === 'one' ? 'exOne' : 'exFive';
    const panels = periods.map(([label, rows]) => {
      const selected = rows.filter(event => event[key]);
      const matches = selected.filter(event => event.sign * event[key][horizon] > 0).length;
      const rising = selected.filter(event => event[key][horizon] > 0).length;
      const withBenchmark = selected.filter(event => event[key][relative] != null);
      const excess = withBenchmark.filter(event => event.sign * event[key][relative] > 0).length;
      const docs = rows.flatMap(event => event.documents);
      const verified = docs.filter(doc => doc.time).length;
      const node = metric(`${selected.length}일 중 ${matches}일`, label);
      node.append(element('small', `항상 상승 예상 · ${selected.length}일 중 ${rising}일`),
        element('small', `업종 대비 방향 일치 · ${withBenchmark.length}일 중 ${excess}일`),
        element('small', `시각 확인 출처 · ${docs.length}건 중 ${verified}건`));
      return node;
    });
    byId('timing-comparison').replaceChildren(...panels);
    const sameDate = timed.filter(event => event.sign * event.legacy[horizon] > 0).length;
    const sameTime = timed.filter(event => event.sign * event.timed[horizon] > 0).length;
    byId('timing-matched').textContent = `시각 비교가 가능한 같은 ${timed.length}일만 보면 날짜 기준 ${sameDate}일, 확인 시각 기준 ${sameTime}일이 일치했습니다. 두 결과는 같은 과거 표본에서 비교를 시작하는 날을 바꿔 계산했습니다.`;
    renderEvent();
  }
  const filter = byId('timing-filter');
  const picker = byId('timing-event');
  const panel = byId('timing-event-panel');
  const visible = {
    all: () => true,
    older: event => event.period === 'older',
    recent: event => event.period === 'recent',
    added: event => event.added,
    multiple: event => event.documents.length > 1,
    timed: event => Boolean(event.timed),
    unknown: event => !event.first
  };
  const trailing = minutes => minutes == null ? '—' : minutes === 0 ? '기준' :
    `${Math.floor(minutes / 60) ? Math.floor(minutes / 60) + '시간 ' : ''}${minutes % 60}분 뒤`;

  function renderEvent() {
    const event = events.find(row => row.date === picker.value);
    if (!event) {
      panel.replaceChildren(element('p', '해당하는 발표일이 없습니다.'));
      return;
    }
    const direction = event.sign > 0 ? '호재' : event.sign < 0 ? '악재' : '방향 미확정';
    const header = element('div', null, 'timing-event-header');
    header.append(element('p', `${event.category} · ${direction} · ${event.phase}`, 'evidence'),
      element('h4', event.title), element('p', event.reason));
    const summary = element('p', `가장 이른 확인 시각 · ${event.first ?? '시각 미확인'}`, 'evidence');
    const selectedBasis = byId('timing-basis').value;
    const selectedHorizon = byId('timing-horizon').value;
    const result = event[selectedBasis];
    if (result) {
      summary.append(document.createTextNode(`　비교 시작 ${result.entry} · ${selectedHorizon === 'one' ? '1' : '5'}거래일째 ${percentage(result[selectedHorizon])}`));
    } else if (event.sign && selectedBasis === 'timed') {
      summary.append(document.createTextNode('　시각 기준 주가 비교 제외'));
    }
    header.append(summary);
    const list = element('ul', null, 'timing-docs');
    for (const doc of event.documents) {
      const row = element('li');
      const link = element('a', doc.title);
      const url = new URL(doc.url);
      if (['http:', 'https:'].includes(url.protocol)) {
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      row.append(element('strong', doc.publisher), link,
        element('span', `${doc.time ?? '시각 미확인'} · ${doc.basis}`, 'evidence'),
        element('span', trailing(doc.minutes), 'timing-lag'));
      list.append(row);
    }
    panel.replaceChildren(header, list);
  }

  function filterEvents(choose) {
    const rows = events.filter(visible[filter.value]).slice().reverse();
    picker.replaceChildren(...rows.map(event => {
      const option = element('option', `${event.date} · ${event.title}`);
      option.value = event.date;
      return option;
    }));
    if (rows.some(event => event.date === choose)) picker.value = choose;
    renderEvent();
  }
  filter.addEventListener('change', () => filterEvents(picker.value));
  picker.addEventListener('change', renderEvent);
  filterEvents('2026-06-01');
  byId('timing-basis').addEventListener('change', renderComparison);
  byId('timing-horizon').addEventListener('change', renderComparison);
  renderComparison();
})();
