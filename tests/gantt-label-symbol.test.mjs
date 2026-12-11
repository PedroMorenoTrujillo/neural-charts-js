import assert from 'node:assert/strict';
import {test} from 'node:test';
import {planWebChart,renderChartSvg} from '../dist/index.js';

const day = 86_400_000;
const data = {type:'gantt',axes:{x:{type:'time',domain:[0,day]}},
  tasks:[{id:'cut',label:'Cut',start:0,end:day},{id:'ready',label:'Ready',start:day,milestone:true}]};
const size = {width:640,height:360};
const commands = [
  {type:'M',x:0,y:.5},{type:'L',x:.25,y:.125},
  {type:'Q',cx:.5,cy:0,x:.7,y:.1},{type:'C',c1x:.8,c1y:.3,c2x:1,c2y:.4,x:1,y:.5},{type:'Z'},
];
const symbol = {type:'path',commands,size:12,fill:true,strokeWidth:1,ariaLabel:'Safety & quality <ready>'};

function options(label = {}) {
  return {...size,gantt:{labels:[{taskId:'cut',text:'Cut',symbol,placement:'inside',...label},
    {taskId:'ready',text:'Ready',symbol:'flag'}]}};
}

test('Gantt serializes normalized custom path commands and keeps legacy symbols', () => {
  const result = renderChartSvg(data,options(),{instanceId:'gantt-custom'});
  assert.equal(result.status,'ok',JSON.stringify(result));
  assert.match(result.value,/data-gantt-custom-symbol="" role="img" aria-label="Safety &amp; quality &lt;ready&gt;"/);
  assert.match(result.value,/d="M0,6 L3,1\.5 Q6,0 /);
  assert.match(result.value,/C[^"]+12,6 Z"/);
  assert.match(result.value,/<title>Safety &amp; quality &lt;ready&gt;<\/title>/);
  assert.match(result.value,/data-gantt-task-label="ready"[^>]*><path d="M-4,5 V-5 H5 L2,-1 H-4"/);
});

test('an oversized inside icon is omitted, with its above placement still available', () => {
  const tooTall = {...symbol,size:32};
  const inside = renderChartSvg(data,options({symbol:tooTall}),{instanceId:'gantt-inside'});
  const above = renderChartSvg(data,options({symbol:tooTall,placement:'above',text:''}),{instanceId:'gantt-above'});
  assert.equal(inside.status,'ok');
  assert.equal(above.status,'ok');
  assert.doesNotMatch(inside.value,/data-gantt-custom-symbol/);
  assert.match(above.value,/data-gantt-custom-symbol/);
});

test('rejects raw SVG, unknown commands, malformed coordinates and invalid path order', () => {
  const malformed = [
    '<svg onload="event()"></svg>',
    {...symbol,d:'M0 0 L1 1'},
    {...symbol,commands:[{type:'M',x:0,y:0},{type:'script',href:'unsafe'}]},
    {...symbol,commands:[{type:'L',x:0,y:0},{type:'L',x:1,y:1}]},
    {...symbol,commands:[{type:'M',x:0,y:0},{type:'Q',x:1,y:1,cx:.5}]},
    {...symbol,commands:[{type:'M',x:0,y:0},{type:'L',x:1.1,y:1}]},
    {...symbol,commands:[{type:'M',x:0,y:0},{type:'Z'}]},
    {...symbol,strokeWidth:0,fill:false},
  ];
  for (const input of malformed) assert.equal(planWebChart(data,options({symbol:input}),size).status,'invalid');
});
