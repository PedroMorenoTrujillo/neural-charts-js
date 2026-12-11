import assert from 'node:assert/strict';
import {test} from 'node:test';
import {exportChartCsv,planWebChart,renderChartSvg} from '../dist/index.js';

const data = {type:'regression',axes:{x:{type:'linear'},y:{type:'linear'}},series:[{
  id:'measured',name:'Measured',data:Array.from({length:9},(_,i)=>({id:'m'+i,x:i-4,y:(i-4)**3+2*(i-4)**2+25})),
}]};
const size = {width:640,height:420};
const options = {...size,layout:{regressionDegrees:[1,2,3]}};

test('compares derived degrees while CSV retains only original measurements',()=>{
  const planned=planWebChart(data,options,size);
  assert.equal(planned.status,'ok',JSON.stringify(planned));
  assert.deepEqual(planned.value.regression.degrees,[1,2,3]);
  assert.deepEqual(planned.value.regression.models.map(model=>model.fitDegree),[1,2,3]);
  const markup=renderChartSvg(data,options,{instanceId:'regression-comparison'});
  assert.equal(markup.status,'ok',JSON.stringify(markup));
  assert.equal((markup.value.match(/data-regression-fit="ols:[123]:measured"/g)??[]).length,3);
  assert.match(markup.value,/data-series="measured"/);
  const csv=exportChartCsv(data);
  assert.equal(csv.status,'ok');
  assert.equal(csv.value.trim().split('\n').length,10);
  assert.doesNotMatch(csv.value,/OLS|ols:/);
});

test('validates degree lists at the layout boundary and keeps the single-fit form',()=>{
  for (const layout of [{regressionDegrees:[]},{regressionDegrees:[2,2]},{regressionDegrees:[4]},
    {regressionDegrees:[1],regressionDegree:2}]) {
    assert.equal(planWebChart(data,{...options,layout},size).status,'invalid');
  }
  const single=planWebChart(data,{...options,layout:{regressionDegree:2}},size);
  assert.equal(single.status,'ok');
  assert.equal(single.value.regression.models[0].fitSeriesId,'ols:measured');
});
