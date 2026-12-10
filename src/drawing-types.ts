import type {ChartPointId} from './types.js';

export type ChartDrawingAnchor =
  | Readonly<{kind:'plot';x:number;y:number}>
  | Readonly<{kind:'point';id:ChartPointId;dx?:number;dy?:number}>;

export interface ChartDrawingStyle {
  readonly stroke?:string;
  readonly fill?:string;
  readonly strokeWidth?:number;
  readonly opacity?:number;
  readonly dash?:'solid'|'dashed'|'dotted';
}

interface Base {
  readonly id:string;
  readonly style?:ChartDrawingStyle;
}

export type ChartDrawing = Base & (
  | Readonly<{kind:'line';from:ChartDrawingAnchor;to:ChartDrawingAnchor;arrow?:boolean}>
  | Readonly<{kind:'rect';from:ChartDrawingAnchor;to:ChartDrawingAnchor;radius?:number}>
  | Readonly<{kind:'circle';at:ChartDrawingAnchor;radius:number}>
  | Readonly<{kind:'path';points:readonly ChartDrawingAnchor[];closed?:boolean}>
  | Readonly<{kind:'text';at:ChartDrawingAnchor;text:string;fontSize?:number}>
);

export type ChartDrawingChange =
  | Readonly<{type:'add'|'replace';drawing:ChartDrawing}>
  | Readonly<{type:'remove';id:string}>;
