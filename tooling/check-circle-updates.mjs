// Executed inside each Playwright browser against the installed package pair.
export function checkCircleUpdates() {
  const host = document.getElementById('host');
  const assert = (ok, reason) => { if (!ok) throw Error(reason); };
  const check = result => { assert(result.status === 'ok', JSON.stringify(result.diagnostic)); return result.value; };
  for (const type of ['scatter', 'bubble']) {
    const data = (phase, count = 180) => ({
      type,
      axes: {x: {type: 'linear', domain: [0, 100]}, y: {type: 'linear', domain: [0, 100]}},
      series: ['a', 'b'].map((id, series) => ({
        id, name: id, data: Array.from({length: count}, (_, i) => ({
          id: 'item-' + (i + phase), x: 5 + i % 18 * 5 + series, y: 5 + Math.floor(i / 18) * 9 + phase + series,
          ...(type === 'bubble' ? {z: 1 + (i + phase) % 4, label: id + phase + i} : {}),
        })),
      })),
    });
    const options = {height: 450, animation: {enabled: false}, viewport: {axes: 'xy'}};
    const events = [];
    const chart = check(NC.createChart(host, data(0), options, {instanceId: 'live', onPointActivate: e => events.push(e)}));
    const nodes = () => [...host.querySelectorAll('circle[data-observation]')].filter(n => !n.closest('[data-layer="focus"]'));
    function verify() {
      const expected = new DOMParser().parseFromString(chart.exportSvg(), 'image/svg+xml');
      const live = nodes(), exported = expected.querySelectorAll('circle[data-observation]:not([fill="none"])');
      assert(live.length === chart.getFrame().observations.length && live.length === exported.length, type + ' missing circles');
      for (let i = 0; i < live.length; i++) {
        for (const attr of ['data-observation','cx','cy','r','fill','stroke','stroke-width']) {
          assert(live[i].getAttribute(attr) === exported[i].getAttribute(attr), type + ' mismatched ' + attr + ' at ' + i);
        }
      }
    }
    const original = nodes()[42];
    check(chart.update(data(1), options));
    verify();
    assert(nodes()[42] === original, 'Expected reused circle for ' + type);
    if (type === 'scatter') {
      const box = original.getBoundingClientRect();
      const position = {clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, bubbles: true};
      original.dispatchEvent(new PointerEvent('pointermove', {...position, pointerType: 'mouse'}));
      assert(host.querySelector('[role="tooltip"]:not([hidden])')?.textContent.length, 'Missing tooltip after move');
      original.dispatchEvent(new MouseEvent('click', position));
      assert(events.at(-1)?.id.pointId === 'item-43', 'Stale circle hit after update');
    }
    check(chart.update(data(2), {...options, theme: 'dark', appearance: {series: [{id: 'a', color: '#f63b52'}]}}));
    verify();
    check(chart.zoomBy(2));
    verify();
    check(chart.resetViewport());
    verify();
    check(chart.update(data(3, 32), options));
    verify();
    chart.destroy();
  }
  const source = phase => ({
    type: 'line', axes: {x: {type: 'linear', domain: [0, 4]}, y: {type: 'linear', domain: [0, 100]}},
    series: ['North', 'South'].map((name, i) => ({
      id: name, name, data: [1, 2, 3].map(x => ({id: phase + '-' + x, x, y: 10 + i * 30 + phase * 25 + x})),
    })),
  });
  const events = [];
  const options = {animation: {enabled: false}, appearance: {markers: true}, tooltip: {content: 'shared'}};
  const chart = check(NC.createChart(host, source(0), options, {instanceId: 'lines', onPointActivate: e => events.push(e)}));
  for (const phase of [0, 1]) {
    if (phase) check(chart.update(source(phase), options));
    const marker = host.querySelector('circle[data-observation="1"]');
    const box = marker.getBoundingClientRect();
    const position = {clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, bubbles: true};
    // Dispatch to the plot itself so coordinate lookup cannot use the marker's DOM index.
    marker.ownerSVGElement.dispatchEvent(new MouseEvent('click', position));
    assert(events.at(-1)?.id.pointId === phase + '-2', 'Stale spatial index');
    const tooltip = host.querySelector('[role="tooltip"]').textContent;
    assert(tooltip.includes('North') && tooltip.includes('South'), 'Shared tooltip lost a peer');
    const root = host.querySelector('[data-nc-web]');
    for (const key of ['ArrowDown', 'Enter']) root.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles: true}));
    assert(events.at(-1)?.id.seriesId === 'South' && events.at(-1).id.pointId === phase + '-2', 'Stale keyboard navigation');
  }
  chart.destroy();
}
