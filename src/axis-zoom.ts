import type {PlanViewportIntent,PlanViewportState} from '@neural-charts/core';
import {bindListeners} from './listeners.js';
import {svgNamespace} from './svg.js';

const clamp=(value:number)=>Math.max(0,Math.min(1,value));
const selector='[data-axis-zoom]';
type Drag={
  id:number;start:number;end:number;length:number;origin:number;vertical:boolean;
  state:PlanViewportState;band:SVGRectElement;preview:SVGRectElement;
};

/** Converts a physical axis selection into Core's logical zoom anchor. */
export function axisZoomIntent(from:number,to:number,reversed:boolean):PlanViewportIntent|undefined{
  const left=clamp(Math.min(from,to)),right=clamp(Math.max(from,to)),size=right-left;
  if(!(size>0&&size<1))return;
  const start=reversed?1-right:left;
  return {type:'zoom',factor:1/size,anchor:{x:clamp(start/(1-size))}};
}

export function createAxisZoom(
  target:HTMLElement,
  read:()=>PlanViewportState|undefined,
  start:()=>void,
  apply:(intent:PlanViewportIntent,state:PlanViewportState)=>void,
){
  const doc=target.ownerDocument,win=doc.defaultView!;
  let drag:Drag|undefined;
  function bandOf(event:Event):SVGRectElement|undefined{
    const node=event.target;
    return node instanceof win.SVGElement&&node.localName==='rect'&&node.matches(selector)?node as SVGRectElement:undefined;
  }
  function cancel():void{
    const previous=drag;drag=undefined;
    if(!previous)return;
    previous.preview.remove();
    if(target.hasPointerCapture(previous.id))target.releasePointerCapture(previous.id);
  }
  function down(event:PointerEvent):void{
    if(drag||!event.isPrimary||event.button!==0)return;
    const band=bandOf(event),state=read();
    if(!band||!state||state.axes==='y')return;
    const vertical=band.getAttribute('data-axis-zoom')==='vertical', box=band.getBoundingClientRect();
    const origin=vertical?box.top:box.left,length=vertical?box.height:box.width;
    if(!(length>0))return;
    const fraction=clamp(((vertical?event.clientY:event.clientX)-origin)/length);
    const preview=doc.createElementNS(svgNamespace,'rect');
    preview.setAttribute('data-axis-zoom-preview','');
    preview.setAttribute('aria-hidden','true');
    preview.setAttribute('pointer-events','none');
    band.after(preview);
    event.stopImmediatePropagation();
    event.preventDefault();
    target.setPointerCapture(event.pointerId);
    drag={id:event.pointerId,start:fraction,end:fraction,length,origin,vertical,state,band,preview};
    start();
    band.focus({preventScroll:true});
  }
  function move(event:PointerEvent):void{
    const state=drag;
    if(!state||event.pointerId!==state.id)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const {band,preview,vertical}=state, axis=vertical?'y':'x',extent=vertical?'height':'width';
    const opposite=vertical?'x':'y',breadth=vertical?'width':'height';
    state.end=clamp(((vertical?event.clientY:event.clientX)-state.origin)/state.length);
    const begin=Math.min(state.start,state.end),span=Math.abs(state.end-state.start);
    const offset=Number(band.getAttribute(axis)),size=Number(band.getAttribute(extent));
    preview.setAttribute(axis,String(offset+begin*size));
    preview.setAttribute(extent,String(span*size));
    preview.setAttribute(opposite,band.getAttribute(opposite)??'0');
    preview.setAttribute(breadth,band.getAttribute(breadth)??'0');
  }
  function up(event:PointerEvent):void{
    const state=drag;
    if(!state||event.pointerId!==state.id)return;
    move(event);cancel();
    const intent=Math.abs(state.start-state.end)*state.length>=4&&axisZoomIntent(state.start,state.end,state.state.reversed.x);
    if(intent&&state.state===read())apply(intent,state.state);
  }
  function keyboard(event:KeyboardEvent):void{
    if(event.key==='Escape'&&drag){event.preventDefault();event.stopPropagation();cancel();return;}
    if(!bandOf(event)?.hasAttribute('tabindex'))return;
    const state=read();
    if(!state||!['+','=','-','Home'].includes(event.key))return;
    event.preventDefault();event.stopPropagation();
    apply(event.key==='Home'?{type:'reset'}:{type:'zoom',factor:event.key==='-'?.5:2},state);
  }
  const remove=bindListeners([
    [target,'pointerdown',down,true],[target,'pointermove',move,true],[target,'pointerup',up,true],
    [target,'pointercancel',(event:PointerEvent)=>{if(event.pointerId===drag?.id)cancel();}],
    [target,'lostpointercapture',(event:PointerEvent)=>{if(event.target===target&&event.pointerId===drag?.id)cancel();}],
    [target,'touchmove',(event:TouchEvent)=>{if(drag&&event.cancelable)event.preventDefault();},{passive:false}],
    [target,'keydown',keyboard],
  ]);
  return {cancel,destroy(){cancel();remove();}};
}
