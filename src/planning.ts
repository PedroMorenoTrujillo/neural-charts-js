import { validHeatmapImage } from './heatmap-backdrop.js';
import { validChartMessage } from './locale.js';
import type { planChart } from '@neural-charts/core';
import type { PlanSpec, PlanOptions, PlanFrame } from '@neural-charts/core';
import type { ChartData, ChartNumberFormat, ChartOptions, ChartResult, ChartPlanningPorts, ChartType } from './types.js';
import { ChartDownloadFormat, ChartDownloadMenuPosition, ChartToolbarAction, ChartZoomPosition } from './types.js';
import { chartCapabilities, isSupportedChartType } from './capabilities.js';
import { allLayoutKeys, layoutKeysFor, supportsTransposition, translatedLayoutKeysFor } from './layout.js';
import { planDefaultChart } from './default-planner.js';
import {numberFormatter, dateFormatter} from './format.js';
import {resolveResponsive} from './responsive.js';
import {ganttTimelineUnits} from './gantt-timeline.js';

import {gradientStyleError, pointStyleError} from './series-style.js';
import {pointKey} from './identity.js';
import {hexPaint} from './text-contrast.js';

const {hasOwn} = Object;
const dashOptions = ['solid', 'dashed', 'dotted'];
const labelLayouts = ['auto', 'all', 'truncate'];

function allChartTypes(): readonly ChartType[] { return Object.freeze(Object.keys(chartCapabilities).filter(isSupportedChartType)); }
export const chartTypes = /* @__PURE__ */ allChartTypes();
export function invalid(reason: string, path = 'options', message = reason): Extract<ChartResult<never>, {status: 'invalid'}> { return { status: 'invalid', diagnostic: { code: 'INVALID_CONFIG', reason, path, message } }; }
/** Copy data without executing accessors. No engine calculation is performed here. */
// Root provenance is enough: when traversing a validated previous root, each
// previous child comes from that same owned graph. Per-datum WeakSet entries
// leave large backing tables/tombstones under repeated create/destroy churn.
const ownedInputs = new WeakSet<object>();
const ownedFrames = new WeakSet<object>();
// Borrowed caller-frozen objects can include live/revocable proxies. Only
// graphs completely constructed by this copier qualify for tree-walk reuse.
// Store coarse roots/arrays only, not another weak entry for every datum.
const detachedInputs = new WeakSet<object>();
// These arrays contain only detached records with the three standard XY fields.
const simplePointArrays = new WeakSet<object>();
// Only snapshot-owned, deeply immutable roots enter this cache. Presentation
// validation is independent of options; Core/capacity validation still runs.
const presentationCheckedData = new WeakSet<object>();
export function snapshot<T>(input: T, allowUndefined = false, previous?: T): T {
  const active = new Set<object>(); let count = 0;
  const family = input !== null && typeof input === 'object' ? Object.getOwnPropertyDescriptor(input, 'type')?.value : undefined;
  const hasGanttOptions = input !== null && typeof input === 'object' &&
    Object.getOwnPropertyDescriptor(input, 'gantt')?.value !== undefined;
  const limit = allowUndefined ? 2000000 : hasGanttOptions ? 1500000 : family === 'gantt' ? 1200000 : family === 'heatmap' ? 550000 : 250000;
  let lastDetached=true, lastSimplePoint=false;
  const owned = allowUndefined ? ownedFrames : ownedInputs;
  function copy(value: unknown, depth: number, prior?: unknown, priorDetached=false,priorOwned=false,priorSimplePoint=false): unknown {
    lastDetached=true;
    lastSimplePoint=false;
    if (++count > limit || depth > 64) throw Error('INPUT_LIMIT');
    if (typeof value === 'number' && !Number.isFinite(value)) throw Error('INVALID_NUMBER');
    if (value === undefined && !allowUndefined) throw Error('EXPLICIT_UNDEFINED');
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === undefined) return value;
    if (typeof value !== 'object' || active.has(value)) throw Error('PLAIN_DATA_REQUIRED');
    // A whole validated root fits this mode's fixed budget. Nested reuse must
    // still charge all nodes/depth, otherwise repeating an owned fragment could
    // bypass limits (for example in a table-only consumer).
    if (depth === 0 && owned.has(value)) { lastDetached=detachedInputs.has(value); return value; }
    const array = Array.isArray(value);
    if (!array) {
      const proto = Object.getPrototypeOf(value);
      if (proto !== Object.prototype && proto !== null) throw Error('PLAIN_DATA_REQUIRED');
    }
    if (array && !allowUndefined && simplePointArrays.has(value)) {
      count += value.length * 4;
      if (count > limit || depth + 2 > 64) throw Error('INPUT_LIMIT');
      return value;
    }
    const keys = Reflect.ownKeys(value);
    if (!allowUndefined && !array && keys.length === 3 && keys[0] === 'id' && keys[1] === 'x' && keys[2] === 'y' &&
        (priorSimplePoint || !Object.isFrozen(value))) {
      const id = Object.getOwnPropertyDescriptor(value, 'id');
      const x = Object.getOwnPropertyDescriptor(value, 'x');
      const y = Object.getOwnPropertyDescriptor(value, 'y');
      if (id?.enumerable && typeof id.value === 'string' && x?.enumerable &&
          (typeof x.value === 'string' || Number.isFinite(x.value)) && y?.enumerable &&
          (y.value === null || Number.isFinite(y.value))) {
        count += 3;
        if (count > limit || depth === 64) throw Error('INPUT_LIMIT');
        const previousPoint = priorDetached && prior && typeof prior === 'object' && !Array.isArray(prior)
          ? prior as {id?: string; x?: unknown; y?: unknown} : undefined;
        lastSimplePoint=true;
        if (previousPoint?.id === id.value && previousPoint.x === x.value && previousPoint.y === y.value &&
            (priorSimplePoint || Object.keys(previousPoint).length === 3)) return previousPoint;
        return Object.freeze({id: id.value, x: x.value, y: y.value});
      }
    }
    if (array && !allowUndefined && (value.length > 250000 || keys.length !== value.length + 1)) throw Error('INPUT_LIMIT');
    // A proxy may report a different order from an ordinary array. Use the
    // dense path only when every reported property is in canonical order.
    if (array && !allowUndefined && keys.length > 1 && !Object.isFrozen(value) &&
        keys.every((key, index) => key === (index === keys.length - 1 ? 'length' : String(index)))) {
      const length = keys.length - 1;
      keys.pop();
      const previousArray = priorDetached && Array.isArray(prior) && prior.length === length ? prior : undefined;
      const previousPoints = previousArray !== undefined && simplePointArrays.has(previousArray);
      active.add(value);
      let detached = true, simplePoints = true;
      const copyAt = (index: number): unknown => {
        const descriptor = Object.getOwnPropertyDescriptor(value, keys[index]!)!;
        if (!hasOwn(descriptor, 'value') || !descriptor.enumerable) throw Error('ACCESSOR_NOT_ALLOWED');
        const item = copy(descriptor.value, depth + 1, previousArray?.[index], !!previousArray, !!previousArray, previousPoints);
        detached &&= lastDetached;
        simplePoints &&= lastSimplePoint;
        return item;
      };
      let out: unknown[] | undefined;
      if (previousArray) {
        for (let index = 0; index < length; index++) {
          const item = copyAt(index);
          if (item === previousArray[index]) continue;
          out = keys.map((_, at) => at < index ? previousArray[at] : at === index ? item : copyAt(at));
          break;
        }
      } else {
        out = keys.map((_, index) => copyAt(index));
      }
      active.delete(value);
      const result = out ? Object.freeze(out) : previousArray!;
      if (depth === 0) owned.add(result);
      if (detached) detachedInputs.add(result);
      if (simplePoints) simplePointArrays.add(result);
      lastDetached = detached;
      lastSimplePoint = false;
      return result;
    }
    const reusable = prior !== null && typeof prior === 'object' && priorOwned && Array.isArray(prior) === array &&
      (priorDetached ? array ? (prior as unknown[]).length + 1 : Object.keys(prior).length : Reflect.ownKeys(prior).length) === keys.length;
    const candidate = reusable ? prior : Object.isFrozen(value) ? value : undefined;
    const candidateDetached=!allowUndefined&&!!candidate&&((candidate===prior&&priorDetached)||detachedInputs.has(candidate as object));
    active.add(value); let detached=true, out: Record<string, unknown> | unknown[] | undefined = candidate ? undefined : array ? [] : {};
    for (let i = 0; i < keys.length; i++) { const key = keys[i]!;
      if (array && key === 'length') continue;
      if (typeof key !== 'string' || key === '__proto__' || key === 'constructor' || key === 'prototype') throw Error('UNSUPPORTED_PROPERTY');
      const d = Object.getOwnPropertyDescriptor(value, key)!;
      if (!hasOwn(d, 'value') || !d.enumerable) throw Error('ACCESSOR_NOT_ALLOWED');
      // Detached snapshots contain only our own frozen data descriptors. Compare
      // their values directly while still validating every caller property above.
      const old = candidate && !candidateDetached ? Object.getOwnPropertyDescriptor(candidate, key) : undefined;
      const hadKey = candidateDetached ? hasOwn(candidate!, key) : old !== undefined;
      const oldValue = candidateDetached && hadKey ? (candidate as Record<string, unknown>)[key] : old?.value;
      let child: unknown;
      if (candidateDetached && hadKey && d.value === oldValue && (oldValue === null || typeof oldValue !== 'object')) {
        if (++count > limit || depth === 64) throw Error('INPUT_LIMIT');
        lastDetached = true;
        child = oldValue;
      } else {
        child = copy(d.value, depth + 1, oldValue, candidateDetached, !!candidate && (candidate === prior ? priorOwned : owned.has(candidate as object)));
      }
      if(!lastDetached)detached=false;
      if (!out && (!hadKey || child !== oldValue)) {
        if (array && candidateDetached && key === String(i)) {
          // Numeric own keys precede length and named keys. At index i, key i
          // implies that the whole preceding prefix is dense and already checked.
          const priorArray = candidate as readonly unknown[];
          out = Array.from({length: i}, (_, index) => priorArray[index]);
        } else {
          out = array ? [] : {};
          for (const earlier of keys.slice(0, i)) if (earlier !== 'length') Object.defineProperty(out, earlier, { enumerable: true, value: Object.getOwnPropertyDescriptor(candidate, earlier)!.value });
        }
      }
      if (out) Object.defineProperty(out, key, { enumerable: true, value: child });
    }
    active.delete(value); lastSimplePoint=false;
    if (!out) { if(depth===0)owned.add(candidate as object);lastDetached=candidateDetached;return candidate; }
    const result = Object.freeze(out);if(depth===0)owned.add(result);lastDetached=detached;
    if(!allowUndefined&&detached&&(depth===0||array))detachedInputs.add(result);return result;
  }
  return copy(input,0,previous,previous!==null&&typeof previous==='object'&&detachedInputs.has(previous),previous!==null&&typeof previous==='object'&&owned.has(previous)) as T;
}
function object(value: unknown, keys?: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('OBJECT_REQUIRED');
  const r = value as Record<string, unknown>;
  if (keys && Object.keys(r).some(key => !keys.includes(key))) throw Error('UNKNOWN_OPTION');
  return r;
}
const numeric = (v: unknown, min: number, max: number) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw Error('OPTION_OUT_OF_RANGE'); };
const strings = (r: Record<string, unknown>, keys: string[]) => { for (const k of keys) if (hasOwn(r, k) && (typeof r[k] !== 'string' || (r[k] as string).length > 4096)) throw Error('TEXT_REQUIRED'); };
const booleans = (r: Record<string, unknown>, keys: string[]) => { for (const k of keys) if (hasOwn(r, k) && typeof r[k] !== 'boolean') throw Error('BOOLEAN_REQUIRED'); };
function checkOption(value: unknown, choices: readonly unknown[], reason: string): void {
  if (value !== undefined && !choices.includes(value)) throw Error(reason);
}
function checkLegacyChoice(value: unknown, choices: readonly string[], reason: string): void {
  if (value !== undefined) checkOption(String(value), choices, reason);
}
function checkOwnedRanges(record: Record<string, unknown>, keys: readonly string[], min: number, max: number): void {
  for (const key of keys) checkRange(record[key], min, max);
}
function checkRange(value: unknown, min: number, max: number): void {
  if (value !== undefined) numeric(value, min, max);
}
function checkInteger(value: unknown, min: number, max: number, reason: string): void {
  if (value === undefined) return;
  numeric(value, min, max);
  if (!Number.isInteger(value)) throw Error(reason);
}
function checkTextLength(value: unknown, max: number, reason: string): void {
  if (value !== undefined && (typeof value !== 'string' || value.length > max)) throw Error(reason);
}
function checkPaint(value: unknown): void {
  if (value !== undefined) validatePaint(value);
}
function boundedList<T>(value: readonly T[] | undefined, limit: number, reason: string): readonly T[] {
  if (!Array.isArray(value) || value.length > limit) throw Error(reason);
  return value;
}
function validateTextEntry(value: unknown, keys: readonly string[]): void {
  const entry = object(value, keys);
  strings(entry, ['id', 'text']);
  if (!entry.id || typeof entry.text !== 'string') throw Error('LABEL_ID_TEXT_REQUIRED');
}
function validateDrawingAnchor(value:unknown):void {
  const anchor=object(value);
  if(anchor.kind==='plot'){
    object(value,['kind','x','y']);
    numeric(anchor.x,0,1);numeric(anchor.y,0,1);
  }else if(anchor.kind==='point'){
    object(value,['kind','id','dx','dy']);
    const id=object(anchor.id,['seriesId','pointId']);
    strings(id,['seriesId','pointId']);
    if(!id.seriesId||!id.pointId)throw Error('DRAWING_POINT_REQUIRED');
    checkOwnedRanges(anchor,['dx','dy'],-4096,4096);
  }else throw Error('DRAWING_ANCHOR_REQUIRED');
}
function validateDrawings(drawings:ChartOptions['drawings']):void {
  const ids=new Set<string>();
  const keys=['kind','id','style'];
  for(const item of boundedList(drawings,100,'DRAWING_LIMIT')){
    const drawing=object(item);
    if(typeof drawing.id!=='string'||!drawing.id||drawing.id.length>128||ids.has(drawing.id))throw Error('INVALID_DRAWING_ID');
    ids.add(drawing.id);
    if(drawing.style!==undefined){
      const style=object(drawing.style,['stroke','fill','strokeWidth','opacity','dash']);
      checkPaint(style.stroke);checkPaint(style.fill);
      checkRange(style.strokeWidth,0,32);checkRange(style.opacity,0,1);
      checkOption(style.dash,['solid','dashed','dotted'],'INVALID_DRAWING_DASH');
    }
    if(drawing.kind==='line'||drawing.kind==='rect'){
      object(item,[...keys,'from','to',drawing.kind==='line'?'arrow':'radius']);
      validateDrawingAnchor(drawing.from);validateDrawingAnchor(drawing.to);
      booleans(drawing,['arrow']);checkRange(drawing.radius,0,512);
    }else if(drawing.kind==='circle'){
      object(item,[...keys,'at','radius']);
      validateDrawingAnchor(drawing.at);numeric(drawing.radius,.25,2048);
    }else if(drawing.kind==='path'){
      object(item,[...keys,'points','closed']);
      booleans(drawing,['closed']);
      if(!Array.isArray(drawing.points)||drawing.points.length<(drawing.closed?3:2)||drawing.points.length>256)throw Error('DRAWING_PATH_LIMIT');
      drawing.points.forEach(validateDrawingAnchor);
    }else if(drawing.kind==='text'){
      object(item,[...keys,'at','text','fontSize']);
      validateDrawingAnchor(drawing.at);
      if(typeof drawing.text!=='string'||!drawing.text||drawing.text.length>512)throw Error('DRAWING_TEXT_REQUIRED');
      checkRange(drawing.fontSize,8,96);
    }else throw Error('INVALID_DRAWING_KIND');
  }
}
function validatePalette(value: unknown): void {
  if (!Array.isArray(value) || value.length < 1 || value.length > 64) throw Error('HEX_PALETTE_REQUIRED');
  for (const color of value) validatePaint(color);
}
function validatePaint(value: unknown, reason = 'HEX_PALETTE_REQUIRED', opaque = false): void {
  if (typeof value !== 'string' || !hexPaint.test(value) || (opaque && value.length === 9)) throw Error(reason);
}
function validateTextStyle(value: unknown): void {
  const style = object(value, ['align', 'color', 'fontSize', 'fontWeight']);
  checkOption(style.align, ['left', 'center', 'right'], 'INVALID_TEXT_ALIGN');
  checkPaint(style.color);
  checkRange(style.fontSize, 8, 48);
  checkOption(style.fontWeight, [400, 500, 600, 700], 'INVALID_FONT_WEIGHT');
}

function checkFormatChoice(value: unknown, compatible: boolean, choices: readonly string[], reason: string): void {
  if (value !== undefined && (!compatible || !choices.includes(value as string))) throw Error(reason);
}

function validateNumberFormat(value: unknown, partial: boolean, locale?: ChartOptions['locale'], formatLocale?: string): void {
  const format = object(value, ['style', 'currency', 'currencyDisplay', 'currencySign', 'unit', 'unitDisplay', 'prefix', 'suffix', 'notation', 'minimumFractionDigits', 'maximumFractionDigits', 'useGrouping', 'signDisplay']);
  for (const key of ['prefix', 'suffix']) checkTextLength(format[key], 128, 'INVALID_NUMBER_AFFIX');
  for (const key of ['minimumFractionDigits', 'maximumFractionDigits']) {
    checkInteger(format[key], 0, 20, 'INTEGER_DIGITS_REQUIRED');
  }
  booleans(format, ['useGrouping']);
  checkOption(format.style, ['decimal', 'percent', 'currency', 'unit'], 'INVALID_NUMBER_STYLE');
  checkOption(format.notation, ['standard', 'scientific', 'engineering', 'compact'], 'INVALID_NUMBER_NOTATION');
  checkOption(format.signDisplay, ['auto', 'never', 'always', 'exceptZero'], 'INVALID_SIGN_DISPLAY');

  const {style, currency: code, unit: measurement} = format;
  const inherited = partial && style === undefined;
  const currency = style === 'currency';
  const unit = style === 'unit';
  if (code !== undefined && (!inherited && !currency || typeof code !== 'string' || !/^[A-Z]{3}$/.test(code))) throw Error('INVALID_CURRENCY');
  if (currency && code === undefined && !partial) throw Error('CURRENCY_REQUIRED');
  checkFormatChoice(format.currencyDisplay, inherited || currency, ['symbol', 'narrowSymbol', 'code', 'name'], 'INVALID_CURRENCY_DISPLAY');
  checkFormatChoice(format.currencySign, inherited || currency, ['standard', 'accounting'], 'INVALID_CURRENCY_SIGN');
  if (measurement !== undefined && (!inherited && !unit || typeof measurement !== 'string' || !measurement || measurement.length > 128)) throw Error('INVALID_MEASUREMENT_UNIT');
  if (unit && measurement === undefined && !partial) throw Error('MEASUREMENT_UNIT_REQUIRED');
  checkFormatChoice(format.unitDisplay, inherited || unit, ['short', 'narrow', 'long'], 'INVALID_UNIT_DISPLAY');

  if (!partial) {
    try {
      numberFormatter({
        ...(locale === undefined ? {} : {locale}),
        formatting: { ...(formatLocale === undefined ? {} : {locale: formatLocale}), number: value as ChartNumberFormat },
      })(0);
    } catch {
      throw Error('INVALID_NUMBER_FORMAT');
    }
  }
}

const toolbarActions = Object.values(ChartToolbarAction);
const toolbarPositions = Object.values(ChartDownloadMenuPosition);
const downloadFormats = Object.values(ChartDownloadFormat);
const ganttEditFlags = ['move', 'resize', 'resizeStart', 'resizeEnd', 'reassign'] as const;
const ganttEditRules = [...ganttEditFlags, 'step', 'minDuration', 'minStart', 'maxEnd'];

function validateGanttEditRules(rule: Record<string, unknown>): void {
  const {step, minDuration, minStart, maxEnd} = rule;
  for (const key of ganttEditFlags) {
    if (rule[key] !== undefined && typeof rule[key] !== 'boolean') throw Error('INVALID_GANTT_EDITING');
  }
  if ([step, minDuration, minStart, maxEnd].some(value => value !== undefined && !Number.isFinite(value)) ||
      typeof step === 'number' && step <= 0 ||
      typeof minDuration === 'number' && minDuration < 0 ||
      typeof minStart === 'number' && typeof maxEnd === 'number' && minStart > maxEnd) throw Error('INVALID_GANTT_EDITING');
}

function validateOrderedChoices<T>(value: readonly T[], choices: readonly T[], reason: string): void {
  const entries = boundedList(value, choices.length, reason);
  if (entries.some(entry => !choices.includes(entry)) || new Set(entries).size !== entries.length) throw Error(reason);
}

function validateDateFields(date: Record<string, unknown>): void {
  for (const key of ['year', 'day', 'hour', 'minute', 'second']) checkLegacyChoice(date[key], ['numeric', '2-digit'], 'INVALID_DATE_FIELD');
  checkLegacyChoice(date.month, ['numeric', '2-digit', 'short', 'long', 'narrow'], 'INVALID_DATE_FIELD');
  checkLegacyChoice(date.weekday, ['short', 'long', 'narrow'], 'INVALID_DATE_FIELD');
  checkLegacyChoice(date.hourCycle, ['h11', 'h12', 'h23', 'h24'], 'INVALID_HOUR_CYCLE');
}

function validateGanttTableText(value: unknown): void {
  if (value === undefined) return;
  validateTextStyle(value);
}
function validateGanttLabelSymbol(input: unknown): void {
  if (typeof input !== 'object' || input === null) {
    checkOption(input, ['circle', 'diamond', 'check', 'flag'], 'INVALID_GANTT_LABEL');
    return;
  }
  const symbol = object(input, ['type', 'commands', 'size', 'fill', 'strokeWidth', 'ariaLabel']);
  if (symbol.type !== 'path' || !Array.isArray(symbol.commands) || symbol.commands.length < 2 || symbol.commands.length > 64) {
    throw Error('INVALID_GANTT_LABEL_SYMBOL');
  }
  checkRange(symbol.size, 4, 32);
  checkRange(symbol.strokeWidth, 0, 4);
  booleans(symbol, ['fill']);
  if (symbol.strokeWidth === 0 && symbol.fill !== true) throw Error('INVALID_GANTT_LABEL_SYMBOL');
  checkTextLength(symbol.ariaLabel, 160, 'INVALID_GANTT_LABEL_SYMBOL');
  let open = false, inSubpath = false, drawn = false;
  for (const raw of symbol.commands) {
    const {type} = object(raw);
    const coords = type === 'M' || type === 'L' ? ['x','y'] : type === 'Q' ? ['cx','cy','x','y']
      : type === 'C' ? ['c1x','c1y','c2x','c2y','x','y'] : type === 'Z' ? [] : undefined;
    if (!coords) throw Error('INVALID_GANTT_LABEL_SYMBOL');
    const command = object(raw, ['type', ...coords]);
    for (const key of coords) numeric(command[key], 0, 1);
    if (type === 'M') {
      open = true;
      inSubpath = false;
    } else {
      if (!open || type === 'Z' && !inSubpath) throw Error('INVALID_GANTT_LABEL_SYMBOL');
      if (type === 'Z') open = false;
      else drawn = inSubpath = true;
    }
  }
  if (!drawn) throw Error('INVALID_GANTT_LABEL_SYMBOL');
}

export function validateOptions(options: ChartOptions, partialNumberFormats=false): ChartResult<ChartOptions> {
  try {
    const o = snapshot(options), r = object(o, ['title', 'description', 'unit', 'theme', 'direction', 'width', 'height', 'layout', 'appearance', 'axes', 'legend', 'tooltip', 'viewport', 'hiddenSeriesIds', 'selectedPoints', 'references', 'colorAxis', 'locale', 'messages', 'messagesLocale', 'styledMode', 'themeTokens', 'animation', 'capacity', 'scales', 'hierarchy', 'networkEditing', 'gantt', 'referenceBands', 'referenceBandStyles', 'referenceLabels', 'referenceStyles', 'annotations', 'drawings', 'responsive', 'accessibility', 'formatting', 'downloadMenu', 'downloadMenuPosition', 'toolbar', 'space']);
    if (Object.values(r).some(v => v === null)) throw Error('NULL_OPTION');
    if (o.drawings !== undefined) validateDrawings(o.drawings);
    if (o.space !== undefined) {
      const spatial = object(o.space, ['mode', 'camera', 'depth', 'thickness', 'arrangement', 'columnShape', 'frame', 'zAxis', 'interactive']);
      booleans(spatial, ['frame', 'interactive']);
      checkRange(spatial.depth, .08, 2);
      checkRange(spatial.thickness, .05, 1);
      checkOption(spatial.mode, ['volume', 'surface', 'wireframe', 'matrix'], 'INVALID_SPATIAL_MODE');
      checkOption(spatial.arrangement, ['side-by-side', 'depth'], 'INVALID_SPATIAL_ARRANGEMENT');
      checkOption(spatial.columnShape, ['prism', 'cylinder'], 'INVALID_SPATIAL_COLUMN_SHAPE');
      if (hasOwn(spatial, 'camera')) {
        const camera = object(spatial.camera, ['tilt', 'rotation', 'zoom', 'projection', 'distance']);
        checkRange(camera.tilt, -85, 85);
        checkRange(camera.rotation, -360, 360);
        checkRange(camera.zoom, .6, 3);
        checkRange(camera.distance, 1, 12);
        checkOption(camera.projection, ['perspective', 'orthographic'], 'INVALID_SPATIAL_PROJECTION');
      }
      if (hasOwn(spatial, 'zAxis')) {
        const axis = object(spatial.zAxis, ['title', 'domain', 'reversed', 'visible']);
        strings(axis, ['title']);
        checkTextLength(axis.title, 160, 'INVALID_SPATIAL_AXIS_TITLE');
        booleans(axis, ['reversed', 'visible']);
        const domain = axis.domain;
        if (domain !== undefined && (!Array.isArray(domain) || domain.length !== 2 ||
            !domain.every(Number.isFinite) || domain[0] >= domain[1])) throw Error('INVALID_SPATIAL_DOMAIN');
      }
    }
    if (o.networkEditing !== undefined) {
      const editing = object(o.networkEditing, ['keyboardStep']);
      checkRange(editing.keyboardStep, .001, .5);
    }
    if (o.gantt !== undefined) {
      const ganttOptions = object(o.gantt, ['rowHeight', 'barHeightRatio', 'barCornerRadius', 'groupBy', 'orientation', 'connectors', 'columns', 'tableStyle', 'navigator', 'timeline', 'editing', 'labels', 'taskStyles', 'rowBands', 'pdfScope']);
      checkOwnedRanges(ganttOptions, ['rowHeight'], 16, 96);
      if (o.gantt.barHeightRatio !== 'auto') checkOwnedRanges(ganttOptions, ['barHeightRatio'], .1, 1);
      checkOwnedRanges(ganttOptions, ['barCornerRadius'], 0, 48);
      checkOption(o.gantt.groupBy, ['task', 'resource'], 'INVALID_GANTT_GROUPING');
      checkOption(o.gantt.orientation, ['horizontal', 'vertical'], 'INVALID_GANTT_ORIENTATION');
      checkOption(o.gantt.pdfScope, ['view', 'schedule'], 'INVALID_GANTT_PDF_SCOPE');
      if (o.gantt.tableStyle !== undefined) {
        const style = o.gantt.tableStyle;
        object(style, ['headerBackground', 'rowBackground', 'alternateRowBackground', 'headerText', 'cellText', 'rows']);
        checkPaint(style.headerBackground);
        checkPaint(style.rowBackground);
        checkPaint(style.alternateRowBackground);
        validateGanttTableText(style.headerText);
        validateGanttTableText(style.cellText);
        if (style.rows !== undefined) {
          const ids = new Set<string>();
          for (const row of boundedList(style.rows, 100000, 'INVALID_GANTT_TABLE_STYLE')) {
            object(row, ['rowId', 'background', 'text']);
            if (typeof row.rowId !== 'string' || !row.rowId.trim() || ids.has(row.rowId)) throw Error('INVALID_GANTT_TABLE_STYLE');
            ids.add(row.rowId);
            checkPaint(row.background);
            validateGanttTableText(row.text);
          }
        }
      }
      if (o.gantt.timeline !== undefined) {
        const timeline = o.gantt.timeline;
        object(timeline, ['levels', 'timeZone']);
        if (o.viewport?.axes !== 'x') throw Error('GANTT_TIMELINE_REQUIRES_X_VIEWPORT');
        checkTextLength(timeline.timeZone, 128, 'INVALID_GANTT_TIMELINE_TIME_ZONE');
        if (timeline.timeZone !== undefined) {
          try { dateFormatter({formatting: {date: {timeZone: timeline.timeZone}}})(0); }
          catch { throw Error('INVALID_GANTT_TIMELINE_TIME_ZONE'); }
        }
        if (timeline.levels !== undefined) {
          const levels = boundedList(timeline.levels, 3, 'INVALID_GANTT_TIMELINE_LEVELS');
          if (!levels.length) throw Error('INVALID_GANTT_TIMELINE_LEVELS');
          let previous = -1;
          for (const level of levels) {
            object(level, ['unit', 'format']);
            const order = ganttTimelineUnits.indexOf(level.unit);
            if (order <= previous) throw Error('INVALID_GANTT_TIMELINE_LEVELS');
            previous = order;
            if (level.format !== undefined) validateDateFields(object(level.format, ['year', 'month', 'day', 'hour', 'minute', 'second', 'weekday', 'hourCycle']));
          }
        }
      }
      if (o.gantt.labels !== undefined) {
        const seen = new Set<string>();
        for (const label of boundedList(o.gantt.labels, 100000, 'INVALID_GANTT_LABEL')) {
          object(label, ['taskId', 'text', 'symbol', 'placement']);
          if (typeof label.taskId !== 'string' || !label.taskId.trim() || seen.has(label.taskId) ||
              label.text !== undefined && (typeof label.text !== 'string' || label.text.length > 256)) throw Error('INVALID_GANTT_LABEL');
          validateGanttLabelSymbol(label.symbol);
          checkOption(label.placement, ['above', 'inside'], 'INVALID_GANTT_LABEL');
          seen.add(label.taskId);
        }
      }
      if (o.gantt.taskStyles !== undefined) {
        const ids = new Set<string>();
        for (const style of boundedList(o.gantt.taskStyles, 100000, 'INVALID_GANTT_TASK_STYLE')) {
          object(style, ['taskId', 'color', 'pattern']);
          if (typeof style.taskId !== 'string' || !style.taskId.trim() || ids.has(style.taskId)) throw Error('INVALID_GANTT_TASK_STYLE');
          ids.add(style.taskId);
          checkPaint(style.color);
          checkOption(style.pattern, ['none', 'diagonal', 'dots', 'crosshatch'], 'INVALID_PATTERN');
        }
      }
      if (o.gantt.rowBands !== undefined) {
        const ids = new Set<string>();
        const bands = boundedList(o.gantt.rowBands, 10000, 'INVALID_GANTT_ROW_BAND');
        if (bands.length && o.viewport?.axes !== 'x') throw Error('GANTT_ROW_BANDS_REQUIRE_TIME_VIEWPORT');
        for (const band of bands) {
          object(band, ['id', 'rowId', 'from', 'to', 'label', 'color', 'pattern', 'placement']);
          checkOption(band.placement, ['below', 'above'], 'INVALID_GANTT_ROW_BAND');
          if (typeof band.id !== 'string' || !band.id.trim() || ids.has(band.id) ||
              typeof band.rowId !== 'string' || !band.rowId.trim() ||
              !Number.isFinite(band.from) || !Number.isFinite(band.to) || band.from >= band.to) throw Error('INVALID_GANTT_ROW_BAND');
          ids.add(band.id);
          checkTextLength(band.label, 256, 'INVALID_GANTT_ROW_BAND');
          checkPaint(band.color);
          checkOption(band.pattern, ['none', 'diagonal', 'dots', 'crosshatch'], 'INVALID_PATTERN');
        }
      }
      if (o.gantt.editing !== undefined) {
        const edit = object(o.gantt.editing, [...ganttEditRules, 'tasks', 'dragThreshold', 'livePreview']);
        if (o.viewport?.axes !== 'x') throw Error('GANTT_EDITING_REQUIRES_TIME_VIEWPORT');
        validateGanttEditRules(edit);
        const {dragThreshold, livePreview, tasks} = o.gantt.editing;
        if (dragThreshold !== undefined && (!Number.isFinite(dragThreshold) || dragThreshold < 0) ||
            livePreview !== undefined && typeof livePreview !== 'boolean') throw Error('INVALID_GANTT_EDITING');
        const seen = new Set<string>();
        for (const rule of boundedList(tasks === undefined ? [] : tasks, 100000, 'INVALID_GANTT_EDITING')) {
          validateGanttEditRules(object(rule, [...ganttEditRules, 'taskId', 'group']));
          if (typeof rule.taskId !== 'string' || !rule.taskId.trim() || seen.has(rule.taskId) ||
              rule.group !== undefined && (typeof rule.group !== 'string' || !rule.group.trim())) throw Error('INVALID_GANTT_EDITING');
          const min = rule.minStart ?? o.gantt.editing.minStart;
          const max = rule.maxEnd ?? o.gantt.editing.maxEnd;
          if (min !== undefined && max !== undefined && min > max) throw Error('INVALID_GANTT_EDITING');
          seen.add(rule.taskId);
        }
      }
      if (o.gantt.navigator !== undefined) {
        object(o.gantt.navigator, ['presets', 'showReset']);
        if (o.gantt.navigator.showReset !== undefined && typeof o.gantt.navigator.showReset !== 'boolean') throw Error('INVALID_GANTT_RESET');
        if (o.viewport?.axes !== 'x') throw Error('GANTT_NAVIGATOR_REQUIRES_TIME_VIEWPORT');
        if (o.gantt.navigator.presets !== undefined) {
          for (const preset of boundedList(o.gantt.navigator.presets, 8, 'INVALID_GANTT_PRESETS')) {
            const entry = object(preset, ['label', 'span', 'unit', 'amount']);
            if (entry.label !== undefined && (typeof entry.label !== 'string' || !entry.label.trim() || entry.label.length > 80)) throw Error('INVALID_GANTT_PRESET');
            if (entry.unit === undefined) {
              if (entry.label === undefined || typeof entry.span !== 'number' || !Number.isFinite(entry.span) ||
                  entry.span <= 0 || entry.amount !== undefined) throw Error('INVALID_GANTT_PRESET');
            } else {
              checkOption(entry.unit, ['day', 'week', 'month', 'year'], 'INVALID_GANTT_PRESET');
              if (entry.span !== undefined || entry.amount !== undefined &&
                  (typeof entry.amount !== 'number' || !Number.isSafeInteger(entry.amount) || entry.amount <= 0)) throw Error('INVALID_GANTT_PRESET');
            }
          }
        }
      }
      if (o.gantt.columns !== undefined) {
        if (o.gantt.orientation === 'vertical') throw Error('GANTT_COLUMNS_REQUIRE_HORIZONTAL_TIME');
        for (const column of boundedList(o.gantt.columns, 8, 'INVALID_GANTT_COLUMNS')) {
          const entry = object(column);
          if (typeof entry.heading !== 'string' || !entry.heading.trim() || entry.heading.length > 80 ||
              typeof entry.field !== 'string') throw Error('INVALID_GANTT_COLUMN');
          checkOption(entry.field, ['label', 'start', 'end', 'completed', 'resource', 'custom'], 'INVALID_GANTT_COLUMN');
          checkOwnedRanges(entry, ['width'], 56, 240);
          if (column.field === 'custom') {
            object(column, ['field', 'heading', 'width', 'format', 'values']);
            checkOption(column.format, ['text', 'number', 'percent', 'date'], 'INVALID_GANTT_COLUMN_FORMAT');
            const seen = new Set<string>();
            for (const cell of boundedList(column.values, 100000, 'INVALID_GANTT_COLUMN_VALUES')) {
              object(cell, ['rowId', 'value']);
              const {rowId, value} = cell;
              if (typeof rowId !== 'string' || !rowId.trim() || seen.has(rowId) || value !== null &&
                  !(typeof value === 'string' && value.length <= 256 || typeof value === 'number' && Number.isFinite(value)))
                throw Error('INVALID_GANTT_COLUMN_VALUES');
              if (value !== null && column.format && column.format !== 'text' && (typeof value !== 'number' ||
                  column.format === 'date' && Math.abs(value) > 8.64e15)) throw Error('INVALID_GANTT_COLUMN_FORMAT');
              seen.add(rowId);
            }
          } else object(column, ['field', 'heading', 'width']);
        }
      }
    }
    if (o.downloadMenu !== undefined) validateOrderedChoices(o.downloadMenu, downloadFormats, 'INVALID_DOWNLOAD_MENU');
    checkOption(o.downloadMenuPosition, toolbarPositions, 'INVALID_DOWNLOAD_MENU_POSITION');
    if (o.toolbar !== undefined) {
      object(o.toolbar, ['actions', 'position']);
      validateOrderedChoices(o.toolbar.actions, toolbarActions, 'INVALID_TOOLBAR_ACTIONS');
      checkOption(o.toolbar.position, toolbarPositions, 'INVALID_TOOLBAR_POSITION');
    }
    for (const key of ['layout', 'appearance', 'axes', 'legend', 'tooltip', 'viewport']) if (hasOwn(r, key) && (typeof r[key] !== 'object' || Array.isArray(r[key]))) throw Error('OBJECT_REQUIRED');
    strings(r, ['title', 'description', 'unit']);
    checkOption(o.theme, ['light', 'dark'], 'INVALID_THEME');
    checkOption(o.locale, ['en', 'es'], 'INVALID_LOCALE');
    if (o.styledMode !== undefined && typeof o.styledMode !== 'boolean') throw Error('INVALID_STYLED_MODE');
    if (o.messages !== undefined && Object.entries(object(o.messages)).some(([key, value]) => !validChartMessage(key, value))) {
      throw Error('INVALID_CHART_MESSAGES');
    }
    if (o.messagesLocale !== undefined) {
      if (typeof o.messagesLocale !== 'string' || !o.messagesLocale || o.messagesLocale.length > 128) throw Error('INVALID_MESSAGES_LOCALE');
      try { Intl.getCanonicalLocales(o.messagesLocale); } catch { throw Error('INVALID_MESSAGES_LOCALE'); }
    }
    if (o.themeTokens) { const tokens = object(o.themeTokens, ['background', 'foreground', 'muted', 'grid', 'focus']); for (const value of Object.values(tokens)) validatePaint(value, 'HEX_THEME_REQUIRED', true); }
    checkOption(o.direction, ['ltr', 'rtl'], 'INVALID_DIRECTION');
    checkOwnedRanges(r, ['width', 'height'], 160, 10000);
    if (r.formatting !== undefined) {
      const f = object(o.formatting, ['locale', 'number', 'date']);
      if(f.locale!==undefined){
        if(typeof f.locale!=='string'||!f.locale||f.locale.length>128)throw Error('INVALID_FORMAT_LOCALE');
        try{Intl.getCanonicalLocales(f.locale);}catch{throw Error('INVALID_FORMAT_LOCALE');}
      }
      if (hasOwn(f, 'date')) {
        const d = object(f.date, ['timeZone', 'year', 'month', 'day', 'hour', 'minute', 'second', 'weekday', 'hourCycle']);
        checkTextLength(d.timeZone, 128, 'INVALID_TIME_ZONE');
        validateDateFields(d);
        dateFormatter(o)(0);
      }
      if (hasOwn(f, 'number')) validateNumberFormat(f.number, partialNumberFormats, o.locale, o.formatting?.locale);
    }
    if (r.responsive !== undefined) {
      for (const rule of boundedList(o.responsive, 32, 'RESPONSIVE_RULE_LIMIT')) {
        const entry = object(rule, ['minWidth', 'maxWidth', 'options']);
        checkOwnedRanges(entry, ['minWidth', 'maxWidth'], 0, 100000);
        if ((rule.minWidth ?? 0) > (rule.maxWidth ?? Infinity)) throw Error('RESPONSIVE_WIDTH_RANGE');
        object(rule.options, ['height', 'legend', 'axes', 'appearance', 'tooltip']);
        // Shape/types are checked here; dependencies such as currency/unit
        // resolve after the patch inherits its active base. The effective full
        // configuration is validated again by commit/planWith before use.
        const valid = validateOptions(rule.options,true); if (valid.status === 'invalid') throw Error(valid.diagnostic.reason);
      }
    }
    if (r.accessibility !== undefined) {
      const a = object(o.accessibility, ['description', 'keyboard', 'announceDataChanges', 'seriesDescriptions', 'pointDescriptions']);
      strings(a, ['description']); booleans(a, ['keyboard', 'announceDataChanges']);
      for (const key of ['seriesDescriptions', 'pointDescriptions'] as const) if (a[key] !== undefined) {
        type Description = NonNullable<NonNullable<ChartOptions['accessibility']>[typeof key]>[number];
        const list = boundedList<Description>(o.accessibility?.[key], 1000, 'ACCESSIBILITY_DESCRIPTION_LIMIT');
        const ids = new Set<string>();
        for (const item of list) {
          object(item, ['id', 'description']); strings(item as unknown as Record<string, unknown>, ['description']);
          if (typeof item.description !== 'string') throw Error('TEXT_REQUIRED');
          if (key === 'seriesDescriptions') { if (typeof item.id !== 'string' || !item.id) throw Error('INVALID_SERIES_ID'); }
          else { const id = object(item.id, ['seriesId', 'pointId']); if (typeof id.seriesId !== 'string' || typeof id.pointId !== 'string') throw Error('INVALID_POINT_ID'); }
          const id = JSON.stringify(item.id); if (ids.has(id)) throw Error('DUPLICATE_ACCESSIBILITY_ID'); ids.add(id);
        }
      }
    }
    if (o.layout) { const l = object(o.layout, allLayoutKeys);
      checkOwnedRanges(l,['candleWidth','maxCandleWidth'],.25,1024);
      if (hasOwn(l,'candleWidthBy') && l.candleWidthBy !== 'equal' && l.candleWidthBy !== 'volume') throw Error('INVALID_CANDLE_WIDTH_MODE');
      if (hasOwn(l, 'networkIterations')) checkInteger(l.networkIterations, 0, 160, 'INVALID_NETWORK_ITERATIONS');
      if (hasOwn(l, 'polarBubbleRadii')) {
        const radii = l.polarBubbleRadii;
        if (!Array.isArray(radii) || radii.length !== 2 || radii[0] > radii[1]) throw Error('INVALID_POLAR_BUBBLE_RADII');
        radii.forEach(value => checkRange(value, 1, 24));
      }
      if (hasOwn(l, 'stellarLayout')) {
        const stellar = object(l.stellarLayout, ['centerRatio', 'holeRatio', 'centerLabel', 'centerDetail', 'bubbleRadii', 'ringCount']);
        checkOwnedRanges(stellar, ['centerRatio'], .12, .65);
        checkOwnedRanges(stellar, ['holeRatio'], 0, .9);
        checkTextLength(stellar.centerLabel, 48, 'INVALID_STELLAR_CENTER_LABEL');
        checkTextLength(stellar.centerDetail, 48, 'INVALID_STELLAR_CENTER_DETAIL');
        checkInteger(stellar.ringCount, 1, 10, 'INVALID_STELLAR_RING_COUNT');
        if (hasOwn(stellar, 'bubbleRadii')) {
          const radii = stellar.bubbleRadii;
          if (!Array.isArray(radii) || radii.length !== 2 || radii[0] > radii[1]) throw Error('INVALID_STELLAR_BUBBLE_RADII');
          radii.forEach(value => checkRange(value, 1, 24));
        }
      }
      checkLegacyChoice(l.orientation, ['vertical', 'horizontal'], 'INVALID_ORIENTATION');
      checkOption(l.linkShape, ['orthogonal', 'straight', 'curved'], 'BAD_DENDROGRAM_LINK_SHAPE');
      checkLegacyChoice(l.stacking, ['sum', 'percent'], 'INVALID_STACKING');
      checkOwnedRanges(l, ['groupGap', 'barGap'], 0, 1);
      checkRange(l.maxBarWidth, 1, 10000);
      if (hasOwn(l, 'jitter')) {
        const jitter = object(l.jitter, ['seed', 'x', 'y']);
        if (!hasOwn(jitter, 'seed')) throw Error('JITTER_SEED_REQUIRED');
        checkInteger(jitter.seed, 0, 0xffffffff, 'INVALID_JITTER_SEED');
        checkOwnedRanges(jitter, ['x', 'y'], 0, 64);
      }
      if (hasOwn(l, 'columnPlacement')) {
        const placement = object(l.columnPlacement, ['grouping', 'series']);
        checkOption(placement.grouping, ['grouped', 'overlay'], 'INVALID_COLUMN_GROUPING');
        if (hasOwn(placement, 'series')) {
          const ids = new Set<string>();
          for (const style of boundedList(o.layout?.columnPlacement?.series, 16, 'COLUMN_PLACEMENT_SERIES_LIMIT')) {
            const entry = object(style, ['id', 'width', 'offset']);
            if (typeof style.id !== 'string' || !style.id || style.id.length > 256 || ids.has(style.id)) throw Error('INVALID_COLUMN_PLACEMENT_ID');
            ids.add(style.id);
            checkRange(entry.width, .25, 1024);
            checkRange(entry.offset, -.5, .5);
          }
        }
      }
      checkOption(l.regressionDegree, [1, 2, 3], 'INVALID_REGRESSION_DEGREE');
      if (hasOwn(l, 'regressionDegrees')) {
        const degrees = boundedList(o.layout?.regressionDegrees, 3, 'INVALID_REGRESSION_DEGREES');
        if (!degrees.length || hasOwn(l, 'regressionDegree') || new Set(degrees).size !== degrees.length) throw Error('INVALID_REGRESSION_DEGREES');
        for (const degree of degrees) checkOption(degree, [1, 2, 3], 'INVALID_REGRESSION_DEGREE');
      }
      if (hasOwn(l, 'gaugeReadings')) {
        const ids = new Set<string>();
        for (const style of boundedList(o.layout?.gaugeReadings, 6, 'GAUGE_READING_STYLE_LIMIT')) {
          const entry = object(style, ['id', 'thickness', 'ends', 'tickCount', 'radiusRatio', 'trackColor', 'targetColor']);
          if (typeof style.id !== 'string' || !style.id || style.id.length > 96 || ids.has(style.id)) throw Error('INVALID_GAUGE_READING_STYLE_ID');
          ids.add(style.id);
          checkRange(entry.thickness, .1, 1);
          checkRange(entry.radiusRatio, .2, 1);
          checkOption(entry.ends, ['square', 'round'], 'INVALID_GAUGE_ENDS');
          if (entry.tickCount !== 0) checkInteger(entry.tickCount, 2, 12, 'INVALID_GAUGE_TICK_COUNT');
          checkPaint(entry.trackColor);
          checkPaint(entry.targetColor);
        }
      }
    }
    if (o.colorAxis) {
      const axis = object(o.colorAxis);
      checkTextLength(axis.title, 256, 'INVALID_TREEMAP_COLOR_TITLE');
      if (hasOwn(axis, 'numberFormat')) validateNumberFormat(axis.numberFormat, partialNumberFormats);
    }
    if (o.appearance) { const a = object(o.appearance, ['colors', 'series', 'points', 'bandColors', 'lineWidth', 'markers', 'markerRadius', 'dataLabels', 'stackLabels', 'centerName', 'risingColor', 'fallingColor', 'labelLimit', 'dataLabelLayout', 'columnDataLabelRotation', 'titleStyle', 'descriptionStyle', 'minPlotWidth', 'waterfall', 'heatmapInterpolation', 'contourShading', 'heatmapBackdrop', 'barCornerRadius', 'treemapLevels']); booleans(a, ['markers', 'dataLabels', 'stackLabels', 'contourShading']); strings(a, ['centerName']);
      checkRange(a.barCornerRadius, 0, 1000);
      checkRange(a.columnDataLabelRotation, -360, 360);
      for (const key of ['titleStyle', 'descriptionStyle']) if (hasOwn(a, key)) validateTextStyle(a[key]);
      checkRange(a.minPlotWidth, 0, 1600);
      if (hasOwn(a, 'waterfall')) {
        const style = object(a.waterfall, ['positiveColor', 'negativeColor', 'totalColor', 'connectorColor']);
        for (const color of Object.values(style)) validatePaint(color);
      }
      checkOption(a.dataLabelLayout, labelLayouts, 'INVALID_DATA_LABEL_LAYOUT');
      checkOption(a.heatmapInterpolation, ['none', 'bilinear'], 'INVALID_HEATMAP_INTERPOLATION');
      if (a.heatmapBackdrop !== undefined) {
        const image = object(a.heatmapBackdrop, ['dataUrl', 'opacity']);
        if (!validHeatmapImage(image.dataUrl)) throw Error('INVALID_HEATMAP_BACKDROP');
        checkOwnedRanges(image, ['opacity'], 0, 1);
      }
      if (hasOwn(a, 'treemapLevels')) {
        const depths = new Set<number>();
        for (const raw of boundedList(o.appearance.treemapLevels, 17, 'TREEMAP_LEVEL_LIMIT')) {
          const level = object(raw, ['depth', 'fill', 'stroke', 'strokeWidth', 'labelColor', 'labels']);
          if (typeof level.depth !== 'number' || depths.has(level.depth)) throw Error('INVALID_TREEMAP_LEVEL_DEPTH');
          checkInteger(level.depth, 0, 16, 'INVALID_TREEMAP_LEVEL_DEPTH');
          depths.add(level.depth);
          for (const key of ['fill', 'stroke', 'labelColor']) checkPaint(level[key]);
          checkRange(level.strokeWidth, 0, 8);
          booleans(level, ['labels']);
        }
      }
      if (hasOwn(a, 'points')) {
        const points = boundedList(o.appearance.points, 256, 'POINT_STYLE_LIMIT');
        const seen = new Set<string>();
        for (const style of points) {
          const entry = object(style, ['seriesId', 'pointId', 'color', 'flagShape']);
          strings(entry, ['seriesId', 'pointId', 'color']);
          if (!style.seriesId || !style.pointId || style.seriesId.length > 256 || style.pointId.length > 256) throw Error('INVALID_POINT_STYLE_ID');
          validatePaint(style.color);
          checkOption(style.flagShape, ['square', 'circle', 'flag'], 'INVALID_FLAG_SHAPE');
          const key = JSON.stringify([style.seriesId, style.pointId]);
          if (seen.has(key)) throw Error('DUPLICATE_POINT_STYLE_ID');
          seen.add(key);
        }
      }
      if (hasOwn(a, 'series')) {
        const ids = new Set<string>();
        for (const style of boundedList(o.appearance.series, 128, 'SERIES_STYLE_LIMIT')) {
          object(style, ['id', 'color', 'dash', 'marker', 'markerRadius', 'fillOpacity', 'pattern', 'markerFill', 'markerStroke', 'markerStrokeWidth', 'dumbbellMarkers', 'fillGradient', 'entranceAnimation']);
          if (typeof style.id !== 'string' || !style.id || style.id.length > 256 || ids.has(style.id)) throw Error('INVALID_SERIES_STYLE_ID'); ids.add(style.id);
          checkPaint(style.color);
          checkOption(style.dash, dashOptions, 'INVALID_DASH');
          checkOption(style.marker, ['circle', 'square', 'diamond', 'triangle'], 'INVALID_MARKER');
          checkRange(style.markerRadius, 1, 16);
          checkPaint(style.markerFill);
          checkPaint(style.markerStroke);
          checkRange(style.markerStrokeWidth, 0, 8);
          if (hasOwn(style, 'dumbbellMarkers')) {
            const markers = object(style.dumbbellMarkers, ['low', 'high']);
            for (const endpoint of Object.values(markers)) {
              const marker = object(endpoint, ['shape', 'radius', 'fill', 'stroke', 'strokeWidth']);
              checkOption(marker.shape, ['circle', 'square', 'diamond', 'triangle'], 'INVALID_MARKER');
              checkRange(marker.radius, 1, 16);
              checkPaint(marker.fill);
              checkPaint(marker.stroke);
              checkRange(marker.strokeWidth, 0, 8);
            }
          }
          checkRange(style.fillOpacity, 0, 1);
          checkOption(style.pattern, ['none', 'diagonal', 'dots', 'crosshatch'], 'INVALID_PATTERN');
          if (hasOwn(style,'entranceAnimation')) {
            const animation=object(style.entranceAnimation,['type','duration','delay']);
            checkOption(animation.type,['auto','fade','wipe','none'],'INVALID_SERIES_ENTRANCE_ANIMATION');
            checkRange(animation.duration,0,2000);
            checkRange(animation.delay,0,2000);
          }
          if (hasOwn(style, 'fillGradient')) {
            const gradient = style.fillGradient;
            if (gradient?.type === 'linear') {
              object(gradient, ['type', 'angle', 'stops']);
              checkRange(gradient.angle, -360, 360);
            } else if (gradient?.type === 'radial') {
              object(gradient, ['type', 'cx', 'cy', 'radius', 'stops']);
              checkRange(gradient.cx, 0, 1); checkRange(gradient.cy, 0, 1);
              checkRange(gradient.radius, .05, 2);
            } else throw Error('INVALID_FILL_GRADIENT_TYPE');
            const stops = boundedList(gradient.stops, 16, 'FILL_GRADIENT_STOP_LIMIT');
            if (stops.length < 2) throw Error('FILL_GRADIENT_STOPS_REQUIRED');
            let previous = -1;
            for (const stop of stops) {
              object(stop, ['offset', 'color', 'opacity']);
              if (!Number.isFinite(stop.offset) || stop.offset < previous || stop.offset < 0 || stop.offset > 1) throw Error('INVALID_FILL_GRADIENT_OFFSET');
              previous = stop.offset;
              validatePaint(stop.color);
              checkRange(stop.opacity, 0, 1);
            }
          }
        }
      }
      checkRange(a.lineWidth, .5, 12);
      checkRange(a.markerRadius, 1, 16);
      for (const key of ['colors', 'bandColors']) if (hasOwn(a, key)) validatePalette(a[key]);
    }
    if (o.axes) {
      const a = object(o.axes, ['grid', 'x', 'y', 'secondaryY', 'additionalY']);
      booleans(a, ['grid']);
      const validateAxis = (raw: unknown, additional: boolean) => {
        const x = object(raw, ['visible', 'title', 'numberFormat', 'labels', 'titleStyle', 'accessibilityDescription', additional ? 'id' : 'mirrorCategoryLabels']);
        strings(x, ['title', 'accessibilityDescription']);
        booleans(x, ['visible', 'mirrorCategoryLabels']);
        if (hasOwn(x, 'titleStyle')) validateTextStyle(x.titleStyle);
        if (hasOwn(x, 'numberFormat')) validateNumberFormat(x.numberFormat, partialNumberFormats);
        if (hasOwn(x, 'labels')) {
          const l = object(x.labels, ['maxLines', 'maxCharacters', 'rotation', 'layout', 'style']);
          if (hasOwn(l, 'style')) {
            const style = object(l.style, ['fontSize', 'fontWeight', 'color']);
            validateTextStyle(style);
            checkRange(style.fontSize, 8, 24);
          }
          checkOption(l.layout, labelLayouts, 'INVALID_AXIS_LABEL_LAYOUT');
          if (l.maxLines !== undefined && (![1, 2, 3].includes(Number(l.maxLines)) || typeof l.maxLines !== 'number')) throw Error('INVALID_LABEL_LINES');
          checkInteger(l.maxCharacters, 3, 80, 'INVALID_LABEL_CHARACTERS');
          checkRange(l.rotation, -90, 90);
        }
        return x;
      };
      for (const key of ['x', 'y', 'secondaryY']) if (hasOwn(a, key)) validateAxis(a[key], false);
      if (hasOwn(a, 'additionalY')) {
        if (!Array.isArray(a.additionalY) || a.additionalY.length > 15) throw Error('INVALID_ADDITIONAL_Y_SETTINGS');
        const ids = new Set<string>();
        for (const axis of a.additionalY) {
          const {id} = validateAxis(axis, true);
          if (typeof id !== 'string' || !id.trim() || id.length > 64 || ids.has(id)) throw Error('INVALID_ADDITIONAL_Y_AXIS_ID');
          ids.add(id);
        }
      }
    }
    if (o.legend) { const l = object(o.legend, ['visible', 'position', 'interactive', 'reverse', 'maxLabelCharacters', 'itemSpacing', 'maxHeight']); booleans(l, ['visible', 'interactive', 'reverse']); checkLegacyChoice(l.position, ['top', 'bottom', 'left', 'right'], 'INVALID_LEGEND_POSITION');
      checkInteger(l.maxLabelCharacters, 3, 256, 'INVALID_LEGEND_LABEL_LIMIT');
      checkRange(l.itemSpacing, 0, 32);
      checkRange(l.maxHeight, 48, 1200);
    }
    if (o.tooltip) {
      const t = object(o.tooltip, ['enabled', 'content', 'placement', 'crosshair', 'pinnable', 'showMissing', 'background', 'foreground', 'maxWidth', 'maxHeight']);
      checkRange(t.maxWidth, 48, 1200);
      checkRange(t.maxHeight, 40, 1200);
      for (const key of ['background', 'foreground']) checkPaint(t[key]);
      booleans(t, ['enabled', 'crosshair', 'pinnable', 'showMissing']);
      checkLegacyChoice(t.content, ['point', 'shared'], 'INVALID_TOOLTIP_CONTENT');
      checkLegacyChoice(t.placement, ['auto', 'docked', 'below'], 'INVALID_TOOLTIP_PLACEMENT');
    }
    if (o.viewport) {
      const v = object(o.viewport, ['axes', 'value', 'controls', 'zoom', 'pan', 'pinch', 'wheel', 'axisZoom']);
      booleans(v, ['controls', 'pan', 'pinch', 'axisZoom']);
      checkOption(String(v.axes), ['x', 'y', 'xy'], 'INVALID_VIEWPORT_AXES');
      if(v.axisZoom===true&&v.axes==='y')throw Error('AXIS_ZOOM_REQUIRES_X');
      checkOption(v.wheel, [false, 'ctrl', 'always'], 'INVALID_WHEEL_MODE');
      if (o.viewport.zoom !== undefined) {
        const z = object(o.viewport.zoom, ['showSlider', 'position', 'min', 'max', 'step', 'increment', 'label']);
        booleans(z, ['showSlider']);
        checkOption(z.position, [ChartZoomPosition.Toolbar, ChartZoomPosition.Below], 'INVALID_ZOOM_POSITION');
        const {min = .1, max = 15, step = .1, increment} = o.viewport.zoom;
        const positive = (value: number) => Number.isFinite(value) && value > 0;
        if (![min, max, step].every(positive) || max <= min || step > max - min ||
            increment !== undefined && (!positive(increment) || increment < min || increment > max)) {
          throw Error('INVALID_ZOOM_RANGE');
        }
        checkTextLength(z.label, 128, 'INVALID_ZOOM_LABEL');
      }
    }
    if (o.animation) { const a = object(o.animation, ['enabled', 'duration', 'revision', 'interpolateBars']); booleans(a, ['enabled', 'interpolateBars']); checkRange(a.duration, 0, 2000); if (a.revision !== undefined && (!Number.isSafeInteger(a.revision) || Number(a.revision) < 0)) throw Error('INVALID_ANIMATION_REVISION'); }
    if (o.capacity) { const c = object(o.capacity, ['points', 'categories']); checkInteger(c.points, 1, 100000, 'INTEGER_CAPACITY_REQUIRED'); checkInteger(c.categories, 1, 10000, 'INTEGER_CAPACITY_REQUIRED'); }
    for (const key of ['risingColor', 'fallingColor'] as const) checkPaint(o.appearance?.[key]);
    checkRange(o.appearance?.labelLimit, 1, 200);
    if (o.annotations) for (const a of boundedList(o.annotations, 100, 'ANNOTATION_LIMIT')) {
      validateTextEntry(a, ['id', 'point', 'text', 'dx', 'dy', 'shape', 'details']);
      if (!a.point || typeof a.point.seriesId !== 'string' || typeof a.point.pointId !== 'string') throw Error('ANNOTATION_IDENTITY_REQUIRED');
      checkRange(a.dx, -1000, 1000); checkRange(a.dy, -1000, 1000);
      checkOption(a.shape, ['label','flag'], 'INVALID_ANNOTATION_SHAPE');
      checkTextLength(a.details, 512, 'INVALID_ANNOTATION_DETAILS');
    }
    if (o.referenceLabels) for (const a of boundedList(o.referenceLabels, 100, 'REFERENCE_LABEL_LIMIT')) validateTextEntry(a, ['id', 'text']);
    if (r.referenceBandStyles !== undefined) {
      const styles = boundedList(o.referenceBandStyles, 100, 'REFERENCE_BAND_STYLE_LIMIT');
      const ids = new Set(Array.isArray(o.referenceBands) ? o.referenceBands.map(band => band?.id) : []);
      for (const style of styles) {
        const entry = object(style, ['id', 'label', 'color', 'opacity']);
        strings(entry, ['id', 'label', 'color']);
        if (!ids.delete(style.id)) throw Error('INVALID_REFERENCE_BAND_STYLE_ID');
        checkPaint(style.color);
        checkRange(style.opacity, 0, 1);
      }
    }
    if (r.referenceStyles !== undefined) {
      const styles = boundedList(o.referenceStyles, 100, 'REFERENCE_STYLE_LIMIT');
      const ids=new Set<string>();
      for(const style of styles){
        object(style,['id','color','dash','width']);strings(style as unknown as Record<string,unknown>,['id']);
        if(typeof style.id!=='string'||!style.id||ids.has(style.id))throw Error('REFERENCE_STYLE_ID_REQUIRED');ids.add(style.id);
        if (style.color !== undefined) validatePaint(style.color, 'HEX_REFERENCE_COLOR_REQUIRED');
        checkOption(style.dash, dashOptions, 'INVALID_REFERENCE_DASH');
        checkRange(style.width, .5, 8);
      }
    }
    if (r.hiddenSeriesIds !== undefined && (!Array.isArray(o.hiddenSeriesIds) || o.hiddenSeriesIds.some(id => typeof id !== 'string'))) throw Error('INVALID_HIDDEN_IDS');
    if (r.selectedPoints !== undefined && (!Array.isArray(o.selectedPoints) || o.selectedPoints.some(id => { const x = object(id, ['seriesId', 'pointId']); return typeof x.seriesId !== 'string' || typeof x.pointId !== 'string'; }))) throw Error('INVALID_SELECTION');
    return { status: 'ok', value: o };
  } catch (e) { return invalid(e instanceof Error ? e.message : 'INVALID_OPTIONS'); }
}
export type ChartPlanner = ((data: PlanSpec, options: PlanOptions, ports?: ChartPlanningPorts) => ReturnType<typeof planChart>) &
  Readonly<{spatial?: Readonly<{project: typeof import('@neural-charts/core').projectSpatialChart;
    supports: typeof import('@neural-charts/core').supportsSpatialMode}>}>;
const spatialSourceFrames = new WeakMap<object, Readonly<{key: string; frame: PlanFrame}>>();
export function planWebChart(data: ChartData, options: ChartOptions, size: Readonly<{ width: number; height: number }>, hidden: readonly string[] = [], ports: ChartPlanningPorts = {}): ChartResult<PlanFrame> {
  const checked = validateOptions(options); if (checked.status === 'invalid') return checked;
  return planWith(planDefaultChart, data, resolveResponsive(checked.value, checked.value.width ?? size.width), size, hidden, ports);
}
export function planWith(planner: ChartPlanner, data: ChartData, options: ChartOptions, size: Readonly<{ width: number; height: number }>, hidden: readonly string[] = [], ports: ChartPlanningPorts = {}, ganttFirstRow = 0): ChartResult<PlanFrame> {
  return planFrame(planner, data, options, size, hidden, ports, ganttFirstRow, false);
}

/** Reuse the effective options already validated by the chart owner. */
export function planWithValidatedOptions(planner: ChartPlanner, data: ChartData, options: ChartOptions, size: Readonly<{ width: number; height: number }>, hidden: readonly string[], ports: ChartPlanningPorts, ganttFirstRow: number): ChartResult<PlanFrame> {
  return planFrame(planner, data, options, size, hidden, ports, ganttFirstRow, true);
}

function planFrame(planner: ChartPlanner, data: ChartData, options: ChartOptions, size: Readonly<{ width: number; height: number }>, hidden: readonly string[], ports: ChartPlanningPorts, ganttFirstRow: number, optionsValidated: boolean): ChartResult<PlanFrame> {
  try {
    const safe = snapshot(data);
    const record = object(safe);
    if (!isSupportedChartType(safe.type)) return invalid('UNSUPPORTED_CHART_TYPE', 'data.type');
    const forwardedKeys = layoutKeysFor(safe.type);
    for (const key of ['family', 'title', 'description', 'color', 'unit', 'pictorial', 'colorAxis', 'contour', 'centerName', 'centerColor', ...forwardedKeys]) if (hasOwn(record, key)) return invalid('PRESENTATION_IN_DATA', 'data.' + key);
    if (!presentationCheckedData.has(safe)) {
      const path = ['data'];
      function check(value: object): void {
        if (simplePointArrays.has(value)) return;
        const axis = path[1] === 'axes' && (path.length === 3 && !path[2]!.includes('.') || path.length === 5 && path[2] === 'additionalY' && path[4] === 'axis');
        const ganttDependency = safe.type === 'gantt' && path.length === 5 && path[1] === 'tasks' && path[3] === 'dependencies';
        for (const key of Object.keys(value)) {
          if ((!ganttDependency && (key === 'color' || key === 'dash')) || key === 'datum' || key === 'markers' ||
              (key === 'grid' || key === 'labels' || key === 'title') && axis) {
            throw Error('PRESENTATION_IN_DATA:' + path.join('.') + '.' + key);
          }
          const child = (value as Record<string, unknown>)[key];
          if (child && typeof child === 'object') {
            path.push(key);
            check(child);
            path.pop();
          }
        }
      }
      check(record);
      if (detachedInputs.has(safe)) presentationCheckedData.add(safe);
    }
    const validated = optionsValidated ? {status:'ok' as const, value:options} : validateOptions(options);
    if (validated.status === 'invalid') return validated;
    const o = validated.value, { type, ...definition } = safe, layout = o.layout;
    if (o.space && !planner.spatial?.supports(type, o.space.mode)) return invalid('SPATIAL_MODE_UNSUPPORTED_FOR_TYPE', 'options.space');
    const additionalY = safe.type === 'mixed' ? safe.axes?.additionalY : undefined;
    const additionalOptions = o.axes?.additionalY;
    if (additionalOptions?.some(option => !Array.isArray(additionalY) || !additionalY.some(axis => axis?.id === option.id))) {
      return invalid('UNKNOWN_ADDITIONAL_Y_AXIS', 'options.axes.additionalY');
    }
    if (o.gantt !== undefined && type !== 'gantt') return invalid('GANTT_OPTIONS_UNSUPPORTED_FOR_TYPE', 'options.gantt');
    if (o.networkEditing !== undefined && type !== 'networkgraph') {
      return invalid('NETWORK_EDITING_UNSUPPORTED_FOR_TYPE', 'options.networkEditing');
    }
    if (o.networkEditing && safe.type === 'networkgraph' && Array.isArray(safe.nodes) && safe.nodes.some(node => node?.layer !== undefined)) {
      return invalid('NETWORK_EDITING_REQUIRES_FORCE_LAYOUT', 'options.networkEditing');
    }
    if (safe.type === 'gantt' && safe.axes?.x?.type !== 'time' &&
        o.gantt?.navigator?.presets?.some(preset => preset.unit !== undefined)) {
      return invalid('GANTT_CALENDAR_PRESETS_REQUIRE_TIME_AXIS', 'options.gantt.navigator.presets');
    }
    if (safe.type === 'gantt' && o.gantt?.timeline && safe.axes?.x?.type !== 'time') {
      return invalid('GANTT_TIMELINE_REQUIRES_TIME_AXIS', 'options.gantt.timeline');
    }
    if (type !== 'gantt' && (o.capacity?.points ?? 0) > 50_000) return invalid('OPTION_OUT_OF_RANGE', 'options.capacity.points');
    const pointError = pointStyleError(safe, o);
    if (pointError) return invalid(pointError, 'options.appearance.points');
    if (gradientStyleError(safe, o)) return invalid('FILL_GRADIENT_UNSUPPORTED_FOR_TYPE', 'options.appearance.series');
if (layout) {
      const translated = translatedLayoutKeysFor(type);
      if (Object.keys(layout).some(key => !forwardedKeys.includes(key) && !translated.includes(key))) return invalid('LAYOUT_UNSUPPORTED_FOR_TYPE', 'options.layout');
    }
    if (o.colorAxis && !['heatmap', 'tilemap', 'treemap', 'stellar'].includes(type)) return invalid('COLOR_AXIS_UNSUPPORTED', 'options.colorAxis');
    if (o.appearance?.treemapLevels && type !== 'treemap') return invalid('TREEMAP_LEVELS_UNSUPPORTED', 'options.appearance.treemapLevels');
    if (o.appearance?.waterfall && type !== 'waterfall') return invalid('WATERFALL_STYLE_UNSUPPORTED', 'options.appearance.waterfall');
    if (o.appearance?.heatmapBackdrop !== undefined && type !== 'heatmap') {
      return invalid('HEATMAP_BACKDROP_UNSUPPORTED', 'options.appearance.heatmapBackdrop');
    }
    if (o.appearance?.contourShading !== undefined && type !== 'contour') {
      return invalid('CONTOUR_SHADING_UNSUPPORTED', 'options.appearance.contourShading');
    }
    if (o.appearance?.heatmapInterpolation !== undefined && type !== 'heatmap') {
      return invalid('HEATMAP_INTERPOLATION_UNSUPPORTED', 'options.appearance.heatmapInterpolation');
    }
    if (o.appearance?.heatmapInterpolation === 'bilinear' && o.colorAxis?.type === 'classes') {
      return invalid('HEATMAP_INTERPOLATION_REQUIRES_CONTINUOUS_AXIS', 'options.appearance.heatmapInterpolation');
    }
    if (type === 'heatmap' && o.layout?.raster && o.appearance?.heatmapInterpolation === 'bilinear') {
      return invalid('HEATMAP_RASTER_REQUIRES_DISCRETE_CELLS', 'options.appearance.heatmapInterpolation');
    }
    const plan: Record<string, unknown> = definition;
    if (Array.isArray(additionalY) && additionalOptions?.length) {
      const titles = new Map(additionalOptions.map(axis => [axis.id, axis.title]));
      plan.axes = {...(definition as {axes?: object}).axes, additionalY: additionalY.map(entry => {
        const title = entry?.axis && titles.get(entry.id);
        return title === undefined ? entry : {...entry, axis: {...entry.axis, title}};
      })};
    }
    if (layout) for (const key of forwardedKeys) {
      if (hasOwn(layout, key)) plan[key] = (layout as Readonly<Record<string, unknown>>)[key];
    }
    plan.family = type;
    plan.title = o.title ?? 'Chart';
    if (o.description !== undefined) plan.description = o.description;
    if (type === 'gauge') {
      plan.preset = layout?.preset ?? 'arc';
      if (Array.isArray(plan.bands)) {
        const colors = o.appearance?.bandColors ?? ['#3679b5', '#8294b0', '#675b9b'];
        plan.bands = plan.bands.map((band, index) => ({
          ...band, color: colors[index % colors.length],
        }));
      }
    }
    if (o.colorAxis && (type === 'treemap' || type === 'stellar')) {
      const {title: _title, numberFormat: _numberFormat, ...axis} = o.colorAxis as NonNullable<ChartOptions<'treemap' | 'stellar'>['colorAxis']>;
      plan.colorAxis = axis;
    } else if (o.colorAxis) plan.colorAxis = o.colorAxis;
    if (type === 'pictorial') plan.pictorial = { shape: layout?.shape ?? { type: 'preset', name: 'person' }, gap: layout?.gap ?? 8, background: layout?.background ?? true };
    if (type === 'contour') {
      const {levels = [], segmentBudget} = layout ?? {};
      plan.contour = segmentBudget === undefined ? {levels} : {levels, segmentBudget};
    }
    if (type === 'fan' && o.appearance?.centerName) plan.centerName = o.appearance.centerName;
    const calculation = { ...size, hiddenSeriesIds: hidden } as { -readonly [K in keyof PlanOptions]: PlanOptions[K] };
    if (layout?.orientation === 'horizontal' && supportsTransposition(type)) calculation.transposeCartesian = true;
    if (ports.includeContinuousPlot && (type === 'line' || type === 'spline' || type === 'scatter' ||
        safe.type === 'mixed' && safe.axes?.x?.type === 'linear')) {
      calculation.includeContinuousPlot = true;
    }
    if (type === 'gantt') {
      const {columns: _columns, tableStyle: _tableStyle, barCornerRadius: _barCornerRadius, navigator: _navigator, timeline: _timeline, editing: _editing, labels: _labels,
        taskStyles: _taskStyles, rowBands: _rowBands, pdfScope: _pdf, ...gantt} = o.gantt ?? {};
      calculation.gantt = {rowHeight: 24, ...gantt, firstRow: ganttFirstRow};
    }
    if (layout?.stacking && type !== 'windrose') calculation.stacking = layout.stacking;
    if (layout?.stackGroups) calculation.stackGroups = layout.stackGroups;
    if (layout?.centerGap !== undefined) calculation.centerGap = layout.centerGap;
    if (layout?.columnPlacement !== undefined) calculation.columnPlacement = layout.columnPlacement;
    if (layout && ['pie', 'donut', 'gauge'].includes(type)) {
      const settings = {} as { -readonly [K in keyof NonNullable<PlanOptions['circular']>]: NonNullable<PlanOptions['circular']>[K] };
      for (const key of ['startAngle', 'endAngle', 'tickCount'] as const) {
        if (layout[key] !== undefined) settings[key] = layout[key];
      }
      if (layout.style !== undefined) settings.gaugeStyle = layout.style;
      if (layout.gaugeReadings !== undefined) settings.gaugeReadings = layout.gaugeReadings;
      calculation.circular = settings;
    }
    if (o.viewport) {
      const { axes, value } = o.viewport;
      calculation.viewport = {axes, ...(value ? {value} : {})};
    }
    for (const key of ['references', 'referenceBands', 'capacity', 'scales', 'hierarchy'] as const) {
      if (o[key]) (calculation as Record<string, unknown>)[key] = o[key];
    }
    const spec = plan as unknown as PlanSpec;
    let frame: PlanFrame;
    if (o.space && planner.spatial) {
      const key = JSON.stringify([calculation, layout, o.axes, o.title, o.description, o.colorAxis, o.appearance?.bandColors]);
      const cached = spatialSourceFrames.get(safe);
      if (cached?.key === key) frame = cached.frame;
      else {
        const result = planner(spec, calculation, ports);
        if (result.status === 'invalid') return result;
        frame = result.frame;
        spatialSourceFrames.set(safe, {key, frame});
      }
      frame = planner.spatial.project(frame, spec, o.space);
    } else {
      const result = planner(spec, calculation, ports);
      if (result.status === 'invalid') return result;
      frame = result.frame;
    }
    if (type === 'treemap' && o.appearance?.points?.length) {
      const ids = new Set(frame.observations.map(point => pointKey(point.id)));
      if (o.appearance.points.some(style => !ids.has(pointKey(style)))) return invalid('UNKNOWN_POINT_STYLE_ID', 'options.appearance.points');
    }
    const implicitGraphGroup = o.locale === 'es' && graphGroupData(safe) &&
      !safe.groups?.some(group => group.id === 'nodes') &&
      frame.legend.some(group => group.id === 'nodes');
    if (o.locale === 'es' && (type === 'pareto' || implicitGraphGroup)) {
      const translate = (id: string, name: string): string =>
        implicitGraphGroup ? (id === 'nodes' && name === 'Nodes' ? 'Nodos' : name) :
        id === 'values' && name === 'Values' ? 'Valores' :
        id === 'cumulative' && name === 'Cumulative' ? 'Acumulado' : name;
      const translateSeries = <T extends { readonly id: string; readonly name: string }>(item: T): T =>
        Object.freeze({ ...item, name: translate(item.id, item.name) });
      frame = Object.freeze({
        ...frame,
        legend: Object.freeze(frame.legend.map(translateSeries)),
        series: Object.freeze(frame.series.map(translateSeries)),
        observations: Object.freeze(frame.observations.map(point => Object.freeze({
          ...point, seriesName: translate(point.id.seriesId, point.seriesName),
        }))),
      });
    }
    return { status: 'ok', value: o.unit === undefined ? frame : Object.freeze({ ...frame, unit: o.unit }) };
  } catch (e) { return invalid(e instanceof Error ? e.message : 'INVALID_DATA', 'data'); }
}

export function graphGroupData(data: ChartData): data is Extract<ChartData, {type: 'treegraph' | 'organization' | 'networkgraph'}> {
  return data.type === 'treegraph' || data.type === 'organization' || data.type === 'networkgraph';
}
