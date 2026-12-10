import type {PlanFrame, PlanObservation} from '@neural-charts/core';
import {bindListeners} from './listeners.js';
import {svgNamespace} from './svg.js';
import type {ChartNetworkData, ChartNetworkNodeEdit, ChartNetworkPosition} from './types.js';

type Plot = Readonly<{x:number;y:number;width:number;height:number}>;
type Context = Readonly<{
  data: ChartNetworkData;
  frame: PlanFrame;
  svg: SVGSVGElement;
  inset: Readonly<{left:number;top:number;width:number;height:number}>;
}>;
type CircleHit = Extract<NonNullable<PlanObservation['hit']>, {type:'circle'}>;
const direction = {
  ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0],
} as const;
const limit = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const clean = (value: number) => Number(value.toFixed(12));
const threshold = 4;

function world(frame: PlanFrame, point: ChartNetworkPosition): ChartNetworkPosition | undefined {
  const view = frame.viewport, plot = view?.plot, x = view?.displayed.x, y = view?.displayed.y;
  if (!plot || !x || !y) return;
  return {
    x:clean(limit(x[0] + (x[1] - x[0]) * (point.x - plot.x) / plot.width, 0, 1)),
    y:clean(limit(y[0] + (y[1] - y[0]) * (point.y - plot.y) / plot.height, 0, 1)),
  };
}

export function createNetworkEditor(
  target: HTMLElement,
  read: () => Context | undefined,
  start: () => void,
  propose: (event: ChartNetworkNodeEdit) => void,
) {
  const doc = target.ownerDocument, win = doc.defaultView!;
  type Session = {
    readonly pointer: number;
    readonly frame: PlanFrame;
    readonly obs: PlanObservation;
    readonly hit: CircleHit;
    readonly mark: SVGCircleElement;
    readonly marks: Element;
    readonly plot: Plot;
    readonly origin: ChartNetworkPosition;
    readonly scale: ChartNetworkPosition;
    latest: ChartNetworkPosition;
    preview?: {group:SVGGElement;circle:SVGCircleElement;links:SVGLineElement[];opacity:string|null};
  };
  let session: Session | undefined, raf = 0, suppressClick = false;
  target.dataset.networkEditing = '';

  function close(consume = false): void {
    const previous = session;
    session = undefined;
    if (raf) win.cancelAnimationFrame(raf);
    raf = 0;
    if (!previous) return;
    if (previous.preview) {
      const {group,opacity} = previous.preview;
      group.remove();
      if (opacity === null) previous.mark.removeAttribute('opacity');
      else previous.mark.setAttribute('opacity',opacity);
      suppressClick ||= consume;
    }
    if (target.hasPointerCapture(previous.pointer)) target.releasePointerCapture(previous.pointer);
  }

  function edit(data: ChartNetworkData, obs: PlanObservation, position: ChartNetworkPosition, from: ChartNetworkPosition, source: ChartNetworkNodeEdit['source']): void {
    if (position.x === from.x && position.y === from.y) return;
    if (data.nodes.some(node => node.id !== obs.id.pointId && node.position?.x === position.x && node.position.y === position.y)) return;
    propose(Object.freeze({id:obs.id,position:Object.freeze(position),source}));
  }

  function keyboard(event: KeyboardEvent, obs: PlanObservation | undefined, step: number): boolean {
    if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey ||
        !Object.hasOwn(direction,event.key) || obs?.hit?.type !== 'circle') return false;
    const context = read();
    if (!context) return false;
    const projected = world(context.frame,{x:obs.hit.cx,y:obs.hit.cy});
    if (!projected) return false;
    const previous = context.data.nodes.find(node => node.id === obs.id.pointId)?.position ?? projected;
    const [dx,dy] = direction[event.key as keyof typeof direction];
    event.preventDefault();
    edit(context.data,obs,{x:clean(limit(previous.x + dx * step,0,1)),y:clean(limit(previous.y + dy * step,0,1))},previous,'keyboard');
    return true;
  }

  function down(event: PointerEvent): void {
    if (session) return;
    suppressClick = false;
    if (!event.isPrimary || event.button !== 0) return;
    const context = read(), plot = context?.frame.viewport?.plot;
    const mark = event.target;
    if (!context || !plot || !(mark instanceof win.SVGElement) || mark.localName !== 'circle' || !mark.hasAttribute('data-observation')) return;
    const marks = mark.closest('[data-layer="marks"]');
    const obs = context.frame.observations[Number(mark.getAttribute('data-observation'))];
    const box = context.svg.getBoundingClientRect();
    if (!marks || obs?.hit?.type !== 'circle' || box.width <= 0 || box.height <= 0) return;
    event.stopImmediatePropagation();
    session = {pointer:event.pointerId,frame:context.frame,obs,hit:obs.hit,mark:mark as SVGCircleElement,marks,plot,
      origin:{x:event.clientX,y:event.clientY},latest:{x:obs.hit.cx,y:obs.hit.cy},
      scale:{x:context.inset.width / box.width,y:context.inset.height / box.height}};
  }

  function makePreview(state: Session, data: ChartNetworkData): NonNullable<Session['preview']> {
    const group = doc.createElementNS(svgNamespace,'g');
    group.setAttribute('data-network-drag','');
    group.setAttribute('pointer-events','none');
    const id = state.obs.id.pointId;
    const visible = new Map(state.frame.observations.map(obs => [obs.id.pointId,obs.hit]));
    const links: SVGLineElement[] = [];
    for (const link of data.links) {
      const partner = link.from === id ? link.to : link.to === id ? link.from : undefined;
      const hit = partner === undefined ? undefined : visible.get(partner);
      if (hit?.type !== 'circle') continue;
      const line = doc.createElementNS(svgNamespace,'line');
      line.setAttribute('x2',String(hit.cx));
      line.setAttribute('y2',String(hit.cy));
      line.setAttribute('stroke',state.mark.getAttribute('fill') ?? state.obs.color);
      links.push(line);
      group.append(line);
    }
    const circle = state.mark.cloneNode(false) as SVGCircleElement;
    circle.removeAttribute('data-observation');
    group.append(circle);
    state.marks.append(group);
    const opacity = state.mark.getAttribute('opacity');
    state.mark.setAttribute('opacity','.35');
    return {group,circle,links,opacity};
  }

  function paint(): void {
    raf = 0;
    const current = session;
    if (!current?.preview) return;
    const x = String(current.latest.x), y = String(current.latest.y), {circle, links} = current.preview;
    circle.setAttribute('cx',x);
    circle.setAttribute('cy',y);
    for (const line of links) { line.setAttribute('x1',x); line.setAttribute('y1',y); }
  }

  function locate(state: Session, event: PointerEvent): ChartNetworkPosition {
    const {hit,origin,scale,plot} = state;
    return {
      x:limit(hit.cx + (event.clientX - origin.x) * scale.x, plot.x, plot.x + plot.width),
      y:limit(hit.cy + (event.clientY - origin.y) * scale.y, plot.y, plot.y + plot.height),
    };
  }

  function move(event: PointerEvent): void {
    const current = session;
    if (!current || event.pointerId !== current.pointer) return;
    if (!current.preview) {
      if (Math.hypot(event.clientX - current.origin.x,event.clientY - current.origin.y) < threshold) return;
      const context = read();
      if (!context || current.frame !== context.frame) { close(); return; }
      target.setPointerCapture(current.pointer);
      start();
      current.preview = makePreview(current,context.data);
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    current.latest = locate(current,event);
    if (!raf) raf = win.requestAnimationFrame(paint);
  }

  function up(event: PointerEvent): void {
    const current = session;
    if (!current || event.pointerId !== current.pointer) return;
    close(true);
    if (!current.preview) return;
    event.stopImmediatePropagation();
    const context = read();
    const position = world(current.frame,locate(current,event)), from = world(current.frame,{x:current.hit.cx,y:current.hit.cy});
    if (context?.frame === current.frame && position && from) edit(context.data,current.obs,position,from,'pointer');
  }

  function pointerEnded(event: PointerEvent): void {
    if (session?.pointer === event.pointerId) close(true);
  }

  const remove = bindListeners([
    [target,'pointerdown',down,true], [target,'pointermove',move,true], [target,'pointerup',up,true],
    [target,'pointercancel',pointerEnded], [target,'lostpointercapture',(event: PointerEvent) => {
      if (event.target === target) pointerEnded(event);
    }],
    [target,'pointerleave',(event: PointerEvent) => { if (!session?.preview) pointerEnded(event); }],
    [target,'touchmove',(event: TouchEvent) => {
      if (session?.preview && event.cancelable) event.preventDefault();
    }, {passive:false}],
    [target,'click',(event: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },true],
  ]);
  return {keyboard, cancel:() => close(true), active:() => !!session?.preview,
    destroy() { close(); remove(); delete target.dataset.networkEditing; },
  };
}
