import type {PlanFrame,PlanObservation} from '@neural-charts/core';
import type {ChartDrawing,ChartDrawingAnchor,ChartDrawingChange} from './drawing-types.js';
import type {ChartResult} from './types.js';
import {invalid,validateOptions} from './planning.js';
import {pointKey} from './identity.js';
import {escapeXml} from './xml.js';

export function applyChartDrawingChange(drawings:readonly ChartDrawing[], change:ChartDrawingChange):ChartResult<readonly ChartDrawing[]> {
  if(!Array.isArray(drawings)||!change||!['add','replace','remove'].includes(change.type))return invalid('INVALID_DRAWING_CHANGE','change');
  const id=change.type==='remove'?change.id:change.drawing?.id;
  const index=drawings.findIndex(drawing=>drawing?.id===id);
  if(change.type==='add'?index!==-1:index===-1)return invalid(change.type==='add'?'DUPLICATE_DRAWING_ID':'UNKNOWN_DRAWING_ID','change');
  const next=change.type==='add'?[...drawings,change.drawing]:
    change.type==='remove'?drawings.filter((_,position)=>position!==index):
      drawings.map((drawing,position)=>position===index?change.drawing:drawing);
  const checked=validateOptions({drawings:next});
  return checked.status==='invalid'?checked:{status:'ok',value:checked.value.drawings!};
}

type Point=Readonly<{x:number;y:number}>;
const pair=(point:Point)=>point.x+','+point.y;

export function drawingSvg(frame:PlanFrame,drawings:readonly ChartDrawing[],instanceId:string,foreground:string):string {
  if(!drawings.length)return '';
  const plot=frame.viewport?.plot??{x:0,y:0,width:frame.width,height:frame.height};
  let observations:Map<string,PlanObservation>|undefined;
  function project(anchor:ChartDrawingAnchor):Point|undefined{
    if(anchor.kind==='plot')return {x:plot.x+anchor.x*plot.width,y:plot.y+anchor.y*plot.height};
    observations??=new Map(frame.observations.map(item=>[pointKey(item.id),item]));
    const point=observations.get(pointKey(anchor.id));
    if(point)return {x:point.x+(anchor.dx??0),y:point.y+(anchor.dy??0)};
  }
  const result:string[]=[];
  for(const item of drawings){
    const {style}=item;
    const stroke=style?.stroke??foreground,fill=style?.fill??'none',lineWidth=style?.strokeWidth??1.5;
    const dash=style?.dash==='dashed'?' stroke-dasharray="6 4"':style?.dash==='dotted'?' stroke-dasharray="2 3"':'';
    const paint=`stroke="${stroke}" stroke-width="${lineWidth}" fill="${fill}"${dash}`;
    const open=`<g data-chart-drawing="${escapeXml(item.id)}" opacity="${style?.opacity??1}">`;
    let markup:string;
    if(item.kind==='line'||item.kind==='rect'){
      const start=project(item.from),end=project(item.to);
      if(!start||!end)continue;
      if(item.kind==='rect'){
        const width=Math.abs(start.x-end.x),height=Math.abs(start.y-end.y);
        markup=`<rect x="${Math.min(start.x,end.x)}" y="${Math.min(start.y,end.y)}" width="${width}" height="${height}" rx="${Math.min(item.radius??0,width/2,height/2)}" ${paint}/>`;
      }else{
        markup=`<path d="M${pair(start)} L${pair(end)}" ${paint}/>`;
        const length=Math.hypot(end.x-start.x,end.y-start.y);
        if(item.arrow&&length>0){
          const unit={x:(end.x-start.x)/length,y:(end.y-start.y)/length},size=Math.min(length,Math.max(6,lineWidth*3));
          const base={x:end.x-size*unit.x,y:end.y-size*unit.y};
          const a={x:base.x-size*.45*unit.y,y:base.y+size*.45*unit.x};
          const b={x:base.x+size*.45*unit.y,y:base.y-size*.45*unit.x};
          markup+=`<polygon points="${pair(end)} ${pair(a)} ${pair(b)}" fill="${stroke}"/>`;
        }
      }
    }else if(item.kind==='path'){
      const points=item.points.map(project);
      if(points.some(point=>!point))continue;
      markup=`<path d="M${points.map(point=>pair(point!)).join(' L')}${item.closed?' Z':''}" ${paint}/>`;
    }else{
      const at=project(item.at);
      if(!at)continue;
      markup=item.kind==='circle'?`<circle cx="${at.x}" cy="${at.y}" r="${item.radius}" ${paint}/>`:
        `<text x="${at.x}" y="${at.y}" font-size="${item.fontSize??12}" fill="${style?.fill??stroke}">${escapeXml(item.text)}</text>`;
    }
    result.push(open+markup+'</g>');
  }
  return result.length?`<g data-chart-drawings="" clip-path="url(#${instanceId}-clip)" pointer-events="none">${result.join('')}</g>`:'';
}
