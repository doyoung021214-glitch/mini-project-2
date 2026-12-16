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
  const summarize = (rows, key) => {
    const compared = rows.filter(event => event[key]);
    return {
      size: compared.length,
      matches: compared.filter(event => event.sign * event[key].five > 0).length,
      baseline: compared.filter(event => event[key].five > 0).length
    };
  };
  const links = new Set(events.flatMap(event => event.documents.map(doc => doc.url)));
  const timedLinks = new Set(events.flatMap(event => event.documents.filter(doc => doc.time).map(doc => doc.url)));
  const dates = summarize(events, 'legacy');
  const timed = summarize(events, 'timed');
  const original = summarize(events.filter(event => !event.added), 'legacy');
  const matched = summarize(events.filter(event => event.timed), 'legacy');
  byId('timing-counts').append(
    metric(`${links.size}건`, '공개 기사·공시 출처'),
    metric(`${events.length}일`, '같은 날 문서를 묶은 발표일'),
    metric(`${dates.size}일`, '주가 방향 비교에 포함한 발표일')
  );
  byId('timing-coverage').textContent = `출처 ${links.size}건 중 ${timedLinks.size}건의 공개 시각을 확인했습니다. 시각을 적용해 다시 계산한 발표일은 ${timed.size}일입니다.`;
  for (const [label, value] of [['기존 날짜 기준', original], ['자료 보강 후 날짜 기준', dates], ['공개 시각 적용', timed]]) {
    const col = metric(`${value.size}일 중 ${value.matches}일`, label);
    col.append(element('small', `항상 상승 예상 · ${value.size}일 중 ${value.baseline}일`));
    byId('timing-comparison').append(col);
  }
  byId('timing-matched').textContent = `시각 비교가 가능한 같은 ${timed.size}일만 놓고 보면 날짜 기준 ${matched.matches}일, 공개 시각 기준 ${timed.matches}일이 일치했습니다. 이미 관찰한 표본에서 시작 시점을 바꿔 본 비교입니다.`;

  const filter = byId('timing-filter');
  const picker = byId('timing-event');
  const panel = byId('timing-event-panel');
  const visible = {
    all: () => true,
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
    if (event.timed) {
      summary.append(document.createTextNode(`　비교 시작 ${event.timed.entry} · 5거래일째 ${percentage(event.timed.five)}`));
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
})();
