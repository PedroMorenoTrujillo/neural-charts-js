import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateOptions} from '../dist/planning.js';
import {resolveResponsive} from '../dist/responsive.js';
import {numberFormatter,dateFormatter,tickFormatter} from '../dist/format.js';
import {describeChartData, renderChartSvg, exportChartCsv} from '../dist/index.js';
import {renderCartesianChartSvg} from '../dist/cartesian.js';

test('responsive rules restore base options and merge nested axes without mutating inputs', () => {
  const base={height:380,legend:{position:'right'},axes:{x:{title:'Month',visible:true},y:{title:'Value'}},responsive:[{maxWidth:430,options:{height:280,legend:{position:'bottom'},axes:{x:{visible:false}}}},{minWidth:320,maxWidth:375,options:{tooltip:{placement:'docked'}}}]};
  const before=JSON.stringify(base),checked=validateOptions(base);assert.equal(checked.status,'ok');
  const small=resolveResponsive(checked.value,350);assert.equal(small.height,280);assert.deepEqual(small.axes.x,{title:'Month',visible:false});assert.equal(small.axes.y.title,'Value');assert.equal(small.tooltip.placement,'docked');
  assert.equal(resolveResponsive(checked.value,430).height,280);assert.equal(resolveResponsive(checked.value,431).height,380);assert.equal(resolveResponsive(checked.value,900).legend.position,'right');assert.equal(JSON.stringify(base),before);
  for(const responsive of [null,{},[{minWidth:500,maxWidth:300,options:{}}],[{options:{width:400}}],[{options:{responsive:[]}}],[{options:{legend:{position:'bad'}}}],Array.from({length:33},()=>({options:{}}))])assert.equal(validateOptions({responsive}).status,'invalid');
});
test('number formatting is explicit, localized and does not round original exports', () => {
  assert.equal(numberFormatter({})(1234.5678901234),'1234.56789012');
  const options={locale:'es',formatting:{number:{style:'currency',currency:'EUR',maximumFractionDigits:2}}};
  assert.equal(validateOptions(options).status,'ok');assert.equal(numberFormatter(options)(1234.56789),new Intl.NumberFormat('es',options.formatting.number).format(1234.56789));
  assert.equal(numberFormatter({formatting:{number:{style:'percent',maximumFractionDigits:1}}})(.125),'12.5%');
  for(const number of [{style:'currency'},{style:'decimal',currency:'EUR'},{style:'currency',currency:'bad'},{minimumFractionDigits:4,maximumFractionDigits:1},{maximumFractionDigits:1.5},{notation:'bad'},{useGrouping:'yes'},{signDisplay:'bad'},{foo:true}])assert.equal(validateOptions({formatting:{number}}).status,'invalid');
  const data={type:'line',axes:{x:{type:'linear'},y:{type:'linear'}},series:[{id:'s',name:'Series',data:[{id:'p',x:1,y:1234.5678901234}]}]};
  const svg=renderChartSvg(data,{...options,appearance:{dataLabels:true},accessibility:{description:'A <safe> description'}},{instanceId:'format'});assert.equal(svg.status,'ok');assert(svg.value.includes('A &lt;safe&gt; description'));assert(svg.value.includes(numberFormatter(options)(1234.5678901234)));
  assert(exportChartCsv(data).value.includes('1234.5678901234'));
});
test('accessibility options reject ambiguous IDs and invalid policies', () => {
  assert.equal(validateOptions({accessibility:{keyboard:false,announceDataChanges:true,description:'Overview',seriesDescriptions:[{id:'s',description:'Forecast'}],pointDescriptions:[{id:{seriesId:'s',pointId:'p'},description:'Holiday'}]}}).status,'ok');
  for(const accessibility of [{keyboard:'no'},{announceDataChanges:1},{seriesDescriptions:[{id:'s',description:'A'},{id:'s',description:'B'}]},{pointDescriptions:[{id:{seriesId:'s'},description:'Incomplete'}]},{description:null},{extra:true}])assert.equal(validateOptions({accessibility}).status,'invalid');
});
test('date formatting has deterministic UTC default and validates timezone/fields', () => {
  const value=Date.UTC(2026,2,29,1,30),options={locale:'es',formatting:{date:{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}}};
  assert.equal(dateFormatter(options)(value),new Intl.DateTimeFormat('es',{...options.formatting.date,timeZone:'UTC'}).format(value));
  const madrid={...options,formatting:{date:{...options.formatting.date,timeZone:'Europe/Madrid'}}};assert.notEqual(dateFormatter(madrid)(value),dateFormatter(options)(value));
  const label=tickFormatter({...options,formatting:{...options.formatting,number:{style:'currency',currency:'EUR'}}});assert.equal(label({label:'old',value,type:'time'}),dateFormatter(options)(value));assert.equal(label({label:'1234.56789'}),'1234.56789');
  for(const date of [{timeZone:'Not/A_Timezone'},{hourCycle:'invalid'},{weekday:'numeric'},{minute:3},{unknown:true}])assert.equal(validateOptions({formatting:{date}}).status,'invalid');
});
test('stable series styles render real dash and marker shapes and reject unsafe styles', () => {
  const data={type:'line',axes:{x:{type:'linear'},y:{type:'linear'}},series:[{id:'s',name:'Series',data:[{id:'a',x:1,y:2},{id:'b',x:2,y:3}]}]};
  for(const marker of ['circle','square','diamond','triangle']) {
    const options={appearance:{series:[{id:'s',color:'#b32f42',dash:'dashed',marker,markerRadius:5}]}};
    const svg=renderChartSvg(data,options,{instanceId:'style'});assert.equal(svg.status,'ok');assert(svg.value.includes('stroke-dasharray="6 4"'));assert(svg.value.includes('#b32f42'));assert(svg.value.includes(marker==='circle'?'<circle':marker==='square'?'<rect':'<polygon'));
  }
  for(const series of [[{id:'s',color:'url(https://bad)'}],[{id:'s',dash:'bad'}],[{id:'s',marker:'bad'}],[{id:'s',markerRadius:0}],[{id:'s',fillOpacity:2}],[{id:'s'},{id:'s'}]])assert.equal(validateOptions({appearance:{series}}).status,'invalid');
});

test('dumbbell markers style semantic endpoints independently, including clipped and equal intervals', () => {
  const values = ['both', 'top', 'equal'].map(id => ({id}));
  const points = [
    {id:'both', x:'both', low:2, high:8},
    {id:'top', x:'top', low:-2, high:0},
    {id:'equal', x:'equal', low:4, high:4},
  ];
  const style = {id:'s', dumbbellMarkers:{
    low:{shape:'square', radius:5, fill:'#aabbcc', stroke:'#112233', strokeWidth:0},
    high:{shape:'diamond', radius:7, fill:'#445566'},
  }};
  for (const reversed of [false, true]) {
    const data = {type:'dumbbell', axes:{x:{type:'category', values}, y:{type:'linear', domain:[0,10], nice:false, reversed}},
      series:[{id:'s', name:'Intervals', data:points}]};
    const options = {appearance:{series:[style]}, selectedPoints:[{seriesId:'s', pointId:'both'}]};
    const svg = renderChartSvg(data, options, {instanceId:'styled-dumbbell'});
    assert.equal(svg.status, 'ok', JSON.stringify(svg.diagnostic));
    assert.equal(Array.from(svg.value.matchAll(/<rect\b[^>]*data-dumbbell-endpoint="low" fill="#aabbcc" stroke="#112233" stroke-width="0"/g)).length, 2);
    assert.equal(Array.from(svg.value.matchAll(/<polygon\b[^>]*data-dumbbell-endpoint="high" fill="#445566"/g)).length, 2);
    assert.match(svg.value, /<rect\b[^>]*data-dumbbell-focus="low"/);
    assert.match(svg.value, /<polygon\b[^>]*data-dumbbell-focus="high"/);
  }
  for (const dumbbellMarkers of [null, {middle:{}}, {low:null}, {high:{shape:'star'}}, {low:{radius:0}},
    {high:{fill:'url(https://example.com)'}}, {low:{strokeWidth:9}}]) {
    assert.equal(validateOptions({appearance:{series:[{id:'s', dumbbellMarkers}]}}).status, 'invalid');
  }
});

test('scatter jitter moves overlapping geometry with stable IDs and rejects configuration on other families', () => {
  const axis = {type:'linear', domain:[1, 100], nice:false};
  const data = {type:'scatter', axes:{x:axis,y:axis}, series:[{id:'s', name:'Readings', data:[
    {id:'a', x:30, y:30}, {id:'b', x:30, y:30},
  ]}]};
  const settings = {instanceId:'scatter-jitter'};
  const render = (source, options) => {
    const svg = renderChartSvg(source, options, settings);
    assert.equal(svg.status, 'ok', JSON.stringify(svg.diagnostic));
    return [...svg.value.matchAll(/<circle\b[^>]*\bcx="([^"]+)" cy="([^"]+)"/g)].map(([,x,y]) => [x,y]);
  };
  const initial = render(data, {});
  assert.equal(initial.length, 2);
  assert.deepEqual(initial[0], initial[1]);
  for (const scales of [undefined, {x:{type:'log'}, y:{type:'log'}}]) {
    const options = {layout:{jitter:{seed:23, x:10, y:7}}, ...(scales ? {scales} : {})};
    const result = render(data, options);
    assert.notDeepEqual(result[0], result[1]);
    const reordered = {...data, series:[{...data.series[0], data:[...data.series[0].data].reverse()}]};
    assert.deepEqual(render(reordered, options), [...result].reverse());
    assert.match(exportChartCsv(data).value, /"a","30","30"/);
  }
  for (const jitter of [null, {x:4}, {seed:0.1}, {seed:-1}, {seed:0x100000000}, {seed:0,x:65}, {seed:0,z:4}]) {
    assert.equal(validateOptions({layout:{jitter}}).status, 'invalid');
  }
  assert.equal(renderChartSvg({...data, type:'line'}, {layout:{jitter:{seed:23, x:10}}}, settings).status, 'invalid');
});

test('regression degree changes the derived SVG curve and preserves raw data exports', () => {
  const axis = {type:'linear', domain:[-3, 10], nice:false};
  const data = {type:'regression', axes:{x:axis,y:axis}, series:[{id:'p', name:'Measured', data:[-2,-1,0,1,2].map(x => ({id:'x'+x, x, y:x*x}))}]};
  const settings = {instanceId:'polynomial-fit'};
  const render = (options) => {
    const output = renderChartSvg(data, options, settings);
    assert.equal(output.status, 'ok', JSON.stringify(output.diagnostic));
    return output.value;
  };
  const original = render({});
  assert.equal(render({layout:{regressionDegree:1}}), original);
  for (const degree of [2,3]) {
    const svg = render({layout:{regressionDegree:degree}});
    const fit = svg.match(/<g data-series="ols:p">.*?<path[^>]+d="([^"]+)"/)?.[1];
    assert.ok(fit && (fit.match(/L/g)?.length ?? 0) > 16);
    assert.match(svg, /<g data-series="p">[^<]*<circle/);
  }
  const csv = exportChartCsv(data).value;
  assert.match(csv, /"x-2","-2","4"/);
  assert.doesNotMatch(csv, /ols:p|curve:/);
  for (const regressionDegree of [null, 0, 2.5, '2', 4]) {
    assert.equal(validateOptions({layout:{regressionDegree}}).status, 'invalid');
  }
  assert.equal(renderChartSvg({...data, type:'scatter'}, {layout:{regressionDegree:2}}, settings).status, 'invalid');
});

test('gauge compositions preserve readouts, targets, missing values and original CSV rows', () => {
  const data = {type:'gauge', readings:[
    {id:'speed', label:'Velocidad', value:50, domain:[0,100], unit:'km/h', target:{value:75}},
    {id:'temperature', label:'Temperatura', value:null, domain:[-40,40], unit:'°C'},
    {id:'yield', label:'Rendimiento', value:.8, domain:[0,1]},
  ]};
  const settings = {instanceId:'combined-gauge'};
  const appearance = {series:[{id:'speed',color:'#216940'}]};
  const config = {locale:'es',appearance,layout:{preset:'ring',style:'solid',gaugeReadings:[{id:'speed',ends:'round',thickness:.8}]}};
  const solid = renderChartSvg(data, config, settings);
  assert.equal(solid.status, 'ok', JSON.stringify(solid.diagnostic));
  assert.match(solid.value, /data-gauge-composition="solid"/);
  assert.match(solid.value, /data-series="speed"[^>]*><path[^>]+fill="#216940"/);
  assert.match(solid.value, /data-series="gauge:target:speed"/);
  assert.match(solid.value, /data-gauge-readout="temperature" data-gauge-state="missing"><title>Temperatura · Medición ausente/);
  assert.match(solid.value, /Velocidad · 50 km\/h/);
  const needle = renderChartSvg(data,{...config,layout:{style:'needle',gaugeReadings:[{id:'speed',tickCount:5},{id:'yield',tickCount:0}]}},settings);
  assert.equal(needle.status, 'ok', JSON.stringify(needle.diagnostic));
  assert.match(needle.value, /data-gauge-composition="needle"/);
  assert.match(needle.value, /data-gauge-scale="speed"/);
  assert.doesNotMatch(needle.value, /data-gauge-scale="yield"/);
  const csv = exportChartCsv(data).value;
  assert.match(csv, /"speed","50","0","100","km\/h","75"/);
  assert.match(csv, /"temperature","Missing measurement","-40","40","°C"/);
  assert.deepEqual(describeChartData(data, [], 'es').value.rows[1].slice(0,6),
    ['Temperatura', 'temperature', 'Medición ausente', '-40', '40', '°C']);
  for (const style of [{id:'speed',tickCount:1},{id:'speed',thickness:2},{id:'speed',trackColor:'url(https://example.com)'},
    {id:'speed',ends:'invalid'},{id:'speed',radiusRatio:.1}]) {
    assert.equal(validateOptions({layout:{gaugeReadings:[style]}}).status, 'invalid');
  }
  assert.equal(renderChartSvg(data,{layout:{gaugeReadings:[{id:'unknown'}]}},settings).status, 'invalid');
  assert.equal(renderChartSvg({type:'gauge',value:42,domain:[0,100]},config,settings).status, 'invalid');
  assert.equal(renderChartSvg({type:'gauge',value:42,domain:[0,100]}, {}, settings).status, 'ok');
});

test('column placement keeps original values and shares geometry across the Web entry points', () => {
  const axes = {x:{type:'category',values:[{id:'one'}]},y:{type:'linear'}};
  const data = {type:'column',axes,series:[{id:'baseline',name:'Baseline',data:[{id:'a',x:'one',y:8}]},
    {id:'observed',name:'Observed',data:[{id:'b',x:'one',y:4}]}]};
  const layout = {columnPlacement:{grouping:'overlay',series:[{id:'baseline',width:50},{id:'observed',width:20}]}};
  const settings = {instanceId:'fixed-columns'};
  const svg = renderChartSvg(data,{layout},settings);
  assert.equal(svg.status,'ok',JSON.stringify(svg.diagnostic));
  assert.equal(renderCartesianChartSvg(data,{layout},settings).value,svg.value);
  assert.match(svg.value,/<g data-series="baseline"><rect[^>]+width="50"/);
  assert.match(svg.value,/<g data-series="observed"><rect[^>]+width="20"/);
  assert.match(exportChartCsv(data).value,/"a","one","8"/);
  for(const columnPlacement of [{grouping:'stacked'},{series:[{id:'baseline',width:0}]},{series:[{id:'baseline',offset:.51}]}]) {
    assert.equal(validateOptions({layout:{columnPlacement}}).status,'invalid');
  }
  assert.equal(renderChartSvg(data,{layout:{...layout,stacking:'sum'}},settings).status,'invalid');
  assert.equal(renderChartSvg(data,{layout:{stacking:'sum'}},settings).status,'ok');
});

test('horizontal column range puts original categories on the left and preserves interval endpoints', () => {
  const data={type:'columnrange',axes:{x:{type:'category',values:[{id:'a',label:'Morning'},{id:'b',label:'Evening'}]},y:{type:'linear',domain:[-10,10]}},
    series:[{id:'range',name:'Temperatures',data:[{id:'p',x:'a',low:-2,high:8},{id:'q',x:'b',low:0,high:2}]}]};
  const options={layout:{orientation:'horizontal'},axes:{x:{title:'Period'}, y:{title:'Temperature'}}};
  const settings={instanceId:'horizontal-intervals'};
  const svg=renderChartSvg(data,options,settings);
  assert.equal(svg.status,'ok',JSON.stringify(svg.diagnostic));
  const mark=svg.value.match(/<g data-series="range"><rect[^>]+width="([\d.]+)" height="([\d.]+)"/);
  assert.ok(mark && Number(mark[1])>Number(mark[2]));
  assert.match(svg.value, /<text[^>]+x="-12"[^>]+>.*?Morning<\/text>/);
  assert.match(svg.value, /transform="rotate\(-90[^>]+>.*?Period<\/text>/);
  assert.match(exportChartCsv(data).value,/"p","a","-2","8"/);
});

test('series and sector gradients emit scoped stable SVG definitions with checked stops', () => {
  const stops=[{offset:0,color:'#ff0000'},{offset:1,color:'#0000ff',opacity:.8}];
  const data={type:'donut',data:[{id:'first&one',label:'First',value:2},{id:'second',label:'Second',value:3}]};
  const styles=[{id:'first&one',fillGradient:{type:'linear',angle:90,stops}},{id:'second',fillGradient:{type:'radial',cx:.25,cy:.4,radius:.65,stops}}];
  const render = (source, series, instanceId) => {
    const output=renderChartSvg(source,{appearance:{series}}, {instanceId});
    assert.equal(output.status,'ok',JSON.stringify(output.diagnostic));
    return output.value;
  };
  const svg=render(data,styles,'gradient-a');
  const linear=svg.match(/<linearGradient id="([^"]+)" x1="0\.5" y1="0" x2="0\.5" y2="1"/)?.[1];
  const radial=svg.match(/<radialGradient id="([^"]+)" cx="0\.25" cy="0\.4" r="0\.65"/)?.[1];
  assert.ok(linear&&radial&&linear!==radial);
  assert.ok(svg.includes('fill="url(#'+linear+')"'));
  assert.ok(svg.includes('fill="url(#'+radial+')"'));
  assert.match(svg,/<stop offset="1" stop-color="#0000ff" stop-opacity="0\.8"/);
  const reordered=render({...data,data:[...data.data].reverse()},[...styles].reverse(),'gradient-a');
  assert.ok(reordered.includes('id="'+linear+'"')&&reordered.includes('id="'+radial+'"'));
  assert.ok(!render(data,styles,'gradient-b').includes('id="'+linear+'"'));
  const patterned=render(data,[{...styles[0],pattern:'dots'}],'pattern-wins');
  assert.match(patterned,/<pattern id="/);
  assert.doesNotMatch(patterned,/<linearGradient id="/);
  for(const fillGradient of [null,{type:'unknown',stops},{type:'linear',stops:[...stops].reverse()},
    {type:'linear',stops:[stops[0]]},{type:'linear',stops:[stops[0],{offset:1,color:'url(https://example.com)'}]},
    {type:'radial',radius:2.1,stops},{type:'radial',cx:-.1,stops}]){
    assert.equal(validateOptions({appearance:{series:[{id:'s',fillGradient}]}}).status,'invalid');
  }
});

test('series entrance options accept linear timelines and reject malformed effects', ()=>{
  const options=entranceAnimation=>({appearance:{series:[{id:'s',entranceAnimation}]}});
  for(const type of ['auto','fade','wipe','none'])assert.equal(validateOptions(options({type,duration:360,delay:120})).status,'ok');
  for(const value of [null,{type:'spring'},{duration:2001},{delay:-1},{easing:'ease-in'}])assert.equal(validateOptions(options(value)).status,'invalid');
});
test('axis policies and legend policies validate and render without putting presentation into data',()=>{
  const data={type:'line',axes:{x:{type:'linear'},y:{type:'linear'}},series:[{id:'s',name:'Series',data:[{id:'a',x:1,y:2000},{id:'b',x:2,y:3000}]}]};
  const options={axes:{x:{labels:{rotation:-45,maxLines:1,maxCharacters:8},numberFormat:{minimumFractionDigits:2}},y:{numberFormat:{notation:'compact'}}},legend:{interactive:false,reverse:true,maxLabelCharacters:8,itemSpacing:12}};
  const svg=renderChartSvg(data,options,{instanceId:'axis'});assert.equal(svg.status,'ok');assert(svg.value.includes('rotate(-45'));assert(svg.value.includes('1.00'));assert(svg.value.includes('2K'));
  for(const axes of [{x:{labels:{rotation:100}}},{y:{labels:{maxLines:0}}},{x:{labels:{maxCharacters:2}}},{y:{numberFormat:{currency:'EUR'}}},{secondaryY:{labels:{extra:true}}}])assert.equal(validateOptions({axes}).status,'invalid');
  for(const legend of [{interactive:'false'},{reverse:1},{maxLabelCharacters:1},{itemSpacing:-1}])assert.equal(validateOptions({legend}).status,'invalid');
  for(const pattern of ['diagonal','dots','crosshatch'])assert.equal(validateOptions({appearance:{series:[{id:'s',pattern}]}}).status,'ok');assert.equal(validateOptions({appearance:{series:[{id:'s',pattern:'external'}]}}).status,'invalid');
});

test('configuration rejects malformed palettes, accessibility content and selection with actionable diagnostics', () => {
  const point = { seriesId: 's', pointId: 'a' };
  for (const [options, reason] of [
    [{ legend: [] }, 'OBJECT_REQUIRED'],
    [{ layout: 1 }, 'OBJECT_REQUIRED'],
    [{ appearance: { colors: [] } }, 'HEX_PALETTE_REQUIRED'],
    [{ appearance: { colors: Array(65).fill('#445577') } }, 'HEX_PALETTE_REQUIRED'],
    [{ appearance: { bandColors: '#445577' } }, 'HEX_PALETTE_REQUIRED'],
    [{ appearance: { points: [{ ...point, seriesId: '', color: '#445577' }] } }, 'INVALID_POINT_STYLE_ID'],
    [{ appearance: { points: [{ ...point, pointId: 'p'.repeat(257), color: '#445577' }] } }, 'INVALID_POINT_STYLE_ID'],
    [{ accessibility: { seriesDescriptions: [{ id: 's' }] } }, 'TEXT_REQUIRED'],
    [{ accessibility: { seriesDescriptions: [{ id: '', description: 'Missing identity' }] } }, 'INVALID_SERIES_ID'],
    [{ annotations: [{ id: 'missing-point', text: 'Missing point' }] }, 'ANNOTATION_IDENTITY_REQUIRED'],
    [{ animation: { revision: -1 } }, 'INVALID_ANIMATION_REVISION'],
    [{ animation: { revision: Number.MAX_SAFE_INTEGER + 1 } }, 'INVALID_ANIMATION_REVISION'],
    [{ hiddenSeriesIds: 's' }, 'INVALID_HIDDEN_IDS'],
    [{ hiddenSeriesIds: ['s', 3] }, 'INVALID_HIDDEN_IDS'],
    [{ selectedPoints: point }, 'INVALID_SELECTION'],
    [{ selectedPoints: [{ seriesId: 's' }] }, 'INVALID_SELECTION'],
    [{ selectedPoints: [{ ...point, pointId: 3 }] }, 'INVALID_SELECTION'],
    [{ referenceBandStyles: [{ id: 'missing', opacity: 0.4 }] }, 'INVALID_REFERENCE_BAND_STYLE_ID'],
  ]) {
    const result = validateOptions(options);
    assert.equal(result.status, 'invalid', JSON.stringify(options));
    assert.equal(result.diagnostic.reason, reason);
  }
  const options = {
    appearance: { colors: Array(64).fill('#445577'), points: [{ ...point, color: '#445577' }] },
    accessibility: { seriesDescriptions: [{ id: 's', description: 'Measurements' }] },
    annotations: [{ id: 'first', point, text: 'First reading', dx: -5, dy: 0 }],
    animation: { revision: Number.MAX_SAFE_INTEGER },
    hiddenSeriesIds: [],
    selectedPoints: [point],
  };
  const result = validateOptions(options);
  assert.equal(result.status, 'ok');
  assert.deepEqual(result.value.selectedPoints, [point]);
  assert(Object.isFrozen(result.value.selectedPoints[0]));
});
