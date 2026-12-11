import assert from 'node:assert/strict';
import {test} from 'node:test';
import {inflateSync} from 'node:zlib';
import {renderChartSvg} from '../dist/index.js';

const data={
  type:'heatmap',
  axes:{
    x:{type:'category',reversed:true,values:[{id:'a'},{id:'b'}]},
    y:{type:'category',reversed:true,values:[{id:'first'},{id:'second'}]},
  },
  data:[
    {id:'low',rowId:'first',columnId:'a',value:0},
    {id:'high',rowId:'second',columnId:'b',value:10},
    {id:'missing',rowId:'second',columnId:'a',value:null},
  ],
};
const options={
  layout:{raster:true},
  colorAxis:{type:'continuous',domain:[0,10],missingColor:'#abcdef',stops:[{at:0,color:'#123456'},{at:1,color:'#fedcba'}]},
};
const settings={instanceId:'raster-colors'};

test('embeds ordered lossless pixels and leaves unsupplied cells transparent',()=>{
  const result=renderChartSvg(data,options,settings);
  assert.equal(result.status,'ok',JSON.stringify(result.diagnostic));
  assert.doesNotMatch(result.value,/data-observation=/);
  const image=result.value.match(/data-heatmap-raster=""[^>]+href="data:image\/png;base64,([^"]+)"/);
  assert.ok(image);
  const png=Buffer.from(image[1],'base64');
  assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(png.readUInt32BE(16),2);
  assert.equal(png.readUInt32BE(20),2);
  const length=png.readUInt32BE(33);
  assert.equal(png.subarray(37,41).toString(),'IDAT');
  assert.deepEqual([...inflateSync(png.subarray(41,41+length))],[
    0,254,220,186,255,171,205,239,255,
    0,0,0,0,0,18,52,86,255,
  ]);
});

test('rejects gaps and interpolation in the raster mode',()=>{
  assert.equal(renderChartSvg(data,{...options,layout:{raster:true,gapRatio:.12}},settings).status,'invalid');
  assert.equal(renderChartSvg(data,{...options,appearance:{heatmapInterpolation:'bilinear'}},settings).status,'invalid');
});
