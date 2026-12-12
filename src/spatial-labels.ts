import type {PlanFrame, PlanSpaceAxis} from '@neural-charts/core';
import type {ChartOptions} from './types.js';
import {escapeXml} from './xml.js';
import {themeTokens} from './theme.js';

export const spatialMargin = 36;
const n = (value: number) => String(Math.round(value * 100) / 100);
const halfWidth = (text: string) => 1.5 + [...text].reduce((sum,c) =>
  sum + (/[.,: ilI]/.test(c) ? 2 : /[MW@%]/.test(c) ? 5.7 : /[0-9]/.test(c) ? 3.45 : c.charCodeAt(0)>0x2fff ? 6.5 : 3.9),0);

type Box = {x:number; y:number; w:number; h:number; u:number; v:number};
const radius = (box: Box, u: number, v: number) =>
  box.w * Math.abs(box.u * u + box.v * v) + box.h * Math.abs(box.u * v - box.v * u);

function overlaps(a: Box, b: Box) {
  const close = (u:number,v:number) =>
    Math.abs((a.x-b.x)*u+(a.y-b.y)*v) < radius(a,u,v) + radius(b,u,v);
  return close(1,0) && close(0,1) && close(a.u,a.v) && close(-a.v,a.u) &&
    close(b.u,b.v) && close(-b.v,b.u);
}

export function spatialLabels(frame: PlanFrame, options: ChartOptions, left: number) {
  const scene = frame.space!;
  const tokens = themeTokens(options);
  const used: Box[] = [];
  const labels: string[] = [];
  const margin = scene.axes?.length ? spatialMargin - 2 : 0;
  const color = escapeXml(tokens.muted), background = escapeXml(tokens.background);
  function place(x:number,y:number,value:string,attr:string,angle = 0,title = false) {
    const box: Box = {x,y,w:halfWidth(value),h:8,u:Math.cos(angle),v:Math.sin(angle)};
    const rx = radius(box,1,0), ry = radius(box,0,1);
    if (x-rx < (scene.axes?.length ? 2-left : 0) || x+rx > frame.width+margin || y-ry < -margin || y+ry > frame.height+margin ||
        used.some(other=>overlaps(box,other))) return false;
    used.push(box);
    const rotate = angle ? ` transform="rotate(${n(angle*180/Math.PI)} ${n(x)} ${n(y)})"` : '';
    labels.push(`<text ${attr} x="${n(x)}" y="${n(y)}" dy="0.35em" text-anchor="middle" fill="${title ? escapeXml(tokens.foreground) : color}" stroke="${background}" stroke-width="3" paint-order="stroke" font-size="${title ? 12 : 11}"${rotate}>${escapeXml(value)}</text>`);
    return true;
  }
  const axes = (scene.axes ?? []).filter(({axis}) =>
    (axis === 'z' ? options.space?.zAxis : options.axes?.[axis])?.visible !== false);
  const depthFormat = new Intl.NumberFormat(options.locale,{maximumSignificantDigits:6});
  const groups = axes.map(edge => {
    const {axis, normal} = edge;
    const ticks = scene.labels.filter(t=>t.axis===axis).map(t=>{
      const raw = axis === 'z' ? depthFormat.format(Number(t.label)) : t.label;
      const value = raw.length > 23 ? raw.slice(0,22)+'…' : raw;
      const distance = Math.abs(normal.x)*halfWidth(value) + Math.abs(normal.y)*7 + 4;
      return {x:t.x, y:t.y, value, distance};
    });
    return {edge,ticks};
  });
  const tick = (edge: PlanSpaceAxis, t: {x:number;y:number;value:string;distance:number}) => {
    const {normal,axis} = edge;
    for (const shift of [0,5,11,17]) {
      const d = t.distance + shift;
      if (place(t.x+normal.x*d,t.y+normal.y*d,t.value,`data-spatial-tick="${axis}"`)) break;
    }
  };
  // Endpoints carry the range. Interior marks yield when an edge is foreshortened.
  for (const {edge,ticks} of groups) {
    if (ticks.length) tick(edge,ticks[0]!);
    if (ticks.length>1) tick(edge,ticks[ticks.length-1]!);
  }
  for (const {edge,ticks} of groups) {
    const {start,end,axis,normal} = edge;
    const title = axis === 'z' ? options.space?.zAxis?.title : options.axes?.[axis]?.title;
    if (!title) continue;
    const dx = end.x-start.x, dy = end.y-start.y;
    const angle = Math.atan2(dy,dx);
    const upright = Math.abs(angle)>Math.PI/2 ? angle-Math.sign(angle)*Math.PI : angle;
    const clearance = ticks.reduce((d,t)=>Math.max(d,2*t.distance),0);
    const attr = `data-spatial-title="${axis}"`;
    const short = title.length>28 ? title.slice(0,27)+'…' : title;
    const placed = [clearance+7,clearance+12,clearance+2,29,20].some(d =>
      [.5,.4,.6,.3,.7].some(t => place(start.x+t*dx+normal.x*d,start.y+t*dy+normal.y*d,short,attr,upright,true)));
    if (!placed) {
      const horizontal = Math.abs(normal.y) > Math.abs(normal.x);
      place(horizontal ? frame.width/2 : normal.x<0 ? -23 : frame.width+23,
        horizontal ? normal.y<0 ? -23 : frame.height+23 : frame.height/2,short,attr,horizontal ? 0 : -Math.PI/2,true);
    }
  }
  for (const {edge,ticks} of groups) {
    // Fill the longest intervals first so reduced scales keep their midpoint.
    const ranges: [number, number][] = [[0, ticks.length - 1]];
    for (const [lo, hi] of ranges) {
      if (hi - lo <= 1) continue;
      const mid = Math.floor((lo + hi) / 2);
      tick(edge,ticks[mid]!);
      ranges.push([lo,mid],[mid,hi]);
    }
  }
  return {
    addValue(x:number,y:number,value:string) {
      if (x>=0 && x<=frame.width && y>=0 && y<=frame.height) place(x,y,value,'data-spatial-value=""');
    },
    markup: () => labels.join(''),
  };
}
