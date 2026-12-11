const sheets=new WeakMap<Document|ShadowRoot,HTMLStyleElement>();
const css='[data-nc-web] [data-label]{pointer-events:none}[data-nc-web]:focus-visible{outline:2px solid var(--nc-focus,#2563eb);outline-offset:3px}[data-nc-web] button{font:inherit;color:inherit;background:transparent;border:1px solid #8596ad;border-radius:5px;padding:6px 9px;cursor:pointer}[data-nc-web] button:focus-visible{outline:2px solid var(--nc-focus,#2563eb);outline-offset:2px}[data-nc-web] table{border-collapse:collapse;width:100%;text-align:start}[data-nc-web] th,[data-nc-web] td{padding:7px 12px;border-bottom:1px solid #8596ad;white-space:nowrap}[data-nc-web] summary{cursor:pointer}[data-nc-web] [data-zoom-position=below]{justify-content:flex-end;margin-top:8px}[data-nc-web] [data-zoom-position=toolbar]:has([data-zoom-level]){flex:0 1 260px}[data-nc-web] [data-zoom-level]:focus-visible{outline:2px solid var(--nc-focus,#2563eb);outline-offset:2px}[data-nc-web] [data-zoom-position] button[aria-label]{display:grid;place-items:center;box-sizing:border-box;min-width:34px;min-height:34px;padding:5px}[data-nc-web] [data-zoom-position] button[aria-label]::before{content:"";width:20px;height:20px;background:currentColor;mask-size:contain;mask-repeat:no-repeat}[data-nc-web] [data-zoom-position] [data-action=zoom-in]::before{mask-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M15.5%2015.5%2021%2021M8%2011h6m-3-3v6%20M17%2011a6%206%200%201%201-12%200%206%206%200%200%201%2012%200Z%22%20fill%3D%22none%22%20stroke%3D%22black%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")}[data-nc-web] [data-zoom-position] [data-action=zoom-out]::before{mask-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M15.5%2015.5%2021%2021M8%2011h6%20M17%2011a6%206%200%201%201-12%200%206%206%200%200%201%2012%200Z%22%20fill%3D%22none%22%20stroke%3D%22black%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")}[data-nc-web] [data-zoom-position] [data-action=reset]::before{mask-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M3%2012a9%209%200%201%201%202.7%206.4M3%206v6h6%22%20fill%3D%22none%22%20stroke%3D%22black%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")}[data-nc-web] :is([data-download-toolbar],[data-zoom-position]) button:disabled{opacity:.45;cursor:default}[data-nc-web] [data-viewport-scroll]{appearance:none;box-sizing:border-box;border:0;border-radius:999px;margin:4px 0 0;padding:0;width:100%;height:24px;cursor:ew-resize;background:linear-gradient(#8596ad55,#8596ad55) center/100% 6px no-repeat}[data-nc-web] [data-viewport-scroll]::-webkit-slider-thumb{appearance:none;width:max(20px,var(--nc-scroll-thumb));height:10px;border-radius:999px;background:#627792}[data-nc-web] [data-viewport-scroll]::-moz-range-thumb{width:max(20px,var(--nc-scroll-thumb));height:10px;border:0;border-radius:999px;background:#627792}[data-nc-web] [data-viewport-scroll]:focus-visible{outline:2px solid var(--nc-focus,#2563eb);outline-offset:1px}@media(forced-colors:active){[data-nc-web] [data-zoom-position] button[aria-label]::before{forced-color-adjust:none;background:ButtonText}[data-nc-web] [data-viewport-scroll]{forced-color-adjust:none;background:linear-gradient(GrayText,GrayText) center/100% 6px no-repeat}[data-nc-web] [data-viewport-scroll]::-webkit-slider-thumb{background:ButtonText}[data-nc-web] [data-viewport-scroll]::-moz-range-thumb{background:ButtonText}}@media(forced-colors:active){[data-nc-web]{color:CanvasText!important;background:Canvas!important}[data-nc-web] svg path,[data-nc-web] svg circle,[data-nc-web] svg rect{forced-color-adjust:auto}}';
const forcedSeriesStyles = `
@media (forced-colors: active) {
  [data-nc-web] path[data-forced-series="0"] { stroke-dasharray: none }
  [data-nc-web] path[data-forced-series="1"] { stroke-dasharray: 7 4 }
  [data-nc-web] path[data-forced-series="2"] { stroke-dasharray: 1 4 }
  [data-nc-web] path[data-forced-series="3"] { stroke-dasharray: 8 4 1 4 }
  [data-nc-web] span[data-forced-series] { display: inline-block; font-size: 0; margin-inline-end: 4px }
  [data-nc-web] span[data-forced-series]::before { font-size: 1rem }
  [data-nc-web] span[data-forced-series="0"]::before { content: "━" }
  [data-nc-web] span[data-forced-series="1"]::before { content: "┅" }
  [data-nc-web] span[data-forced-series="2"]::before { content: "┈" }
  [data-nc-web] span[data-forced-series="3"]::before { content: "━·" }
}
`;
const ganttNavigatorStyles = `
[data-gantt-navigator] {
  min-width: 0;
  margin-block-start: 12px;
  padding-block-start: 12px;
  border-block-start: 1px solid var(--nc-range-border);
  --nc-range-accent: var(--nc-focus, #2563eb);
  --nc-range-tint: color-mix(in srgb, var(--nc-range-accent) 8%, transparent);
}
[data-gantt-navigator] h3 { margin: 0 0 6px; font-size: .875rem; font-weight: 650 }
[data-gantt-navigator] .nc-range-toolbar {
  display: flex;
  align-items: end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 16px;
}
[data-gantt-navigator] .nc-range-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 120px), 1fr));
  gap: 6px 8px;
  flex: 0 1 270px;
  min-width: 0;
}
[data-gantt-navigator] .nc-range-fields:has([type="datetime-local"]) {
  flex-basis: 480px;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
}
[data-gantt-navigator] label {
  display: grid;
  gap: 3px;
  min-width: 0;
  font-size: .75rem;
  color: var(--nc-range-muted);
}
[data-gantt-navigator] label input {
  box-sizing: border-box;
  inline-size: 100%;
  min-inline-size: 0;
  min-block-size: 32px;
  padding: 4px 7px;
  border-radius: 5px;
  border: 1px solid var(--nc-range-border);
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: .8125rem;
  font-variant-numeric: tabular-nums;
}
[data-nc-web] [data-gantt-navigator] .nc-range-presets { display: flex; flex-wrap: wrap; gap: 4px }
[data-nc-web] [data-gantt-navigator] .nc-range-presets button {
  min-height: 32px;
  padding: 4px 9px;
  border-color: var(--nc-range-border);
  font-size: .8125rem;
}
[data-nc-web] [data-gantt-navigator] .nc-range-presets button[aria-pressed="true"] {
  border-color: var(--nc-range-accent);
  background: var(--nc-range-tint);
  font-weight: 600;
}
[data-gantt-navigator] .nc-range-rail {
  position: relative;
  margin: 11px 13px 0;
  height: 38px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--nc-range-border) 30%, transparent);
}
[data-gantt-navigator] .nc-range-rail svg { display: block; width: 100%; height: 100%; border-radius: inherit }
[data-gantt-navigator] .nc-range-rail svg rect { fill: var(--nc-range-tint) }
[data-gantt-navigator] .nc-range-rail svg path { fill: color-mix(in srgb, var(--nc-range-accent) 35%, var(--nc-range-border)) }
[data-nc-web] [data-gantt-navigator] .nc-range-window {
  position: absolute;
  inset-block: 0;
  border: 1px solid var(--nc-range-accent);
  border-radius: 4px;
  padding: 0;
  touch-action: pan-y;
  cursor: grab;
}
[data-nc-web] [data-gantt-navigator] .nc-range-window[aria-disabled="true"] { cursor: default }
[data-nc-web] [data-gantt-navigator] .nc-range-window:not([aria-disabled="true"]):active { cursor: grabbing }
[data-gantt-navigator] .nc-range-rail input {
  appearance: none;
  position: absolute;
  margin: 0;
  left: -13px;
  top: 0;
  width: calc(100% + 26px);
  height: 100%;
  background: transparent;
  pointer-events: none;
  color: var(--nc-range-accent);
}
[data-gantt-navigator] .nc-range-window[data-compact] + input { translate: -8px }
[data-gantt-navigator] .nc-range-window[data-compact] ~ input:last-of-type { translate: 8px }
[data-gantt-navigator] .nc-range-rail input::-webkit-slider-thumb {
  appearance: none;
  width: 26px;
  height: 38px;
  border: 0;
  border-radius: 0;
  background: linear-gradient(currentColor, currentColor) center / 5px 23px no-repeat;
  pointer-events: auto;
  cursor: ew-resize;
}
[data-gantt-navigator] .nc-range-rail input::-moz-range-thumb {
  width: 26px;
  height: 38px;
  border: 0;
  border-radius: 0;
  background: linear-gradient(currentColor, currentColor) center / 5px 23px no-repeat;
  pointer-events: auto;
  cursor: ew-resize;
}
[data-gantt-navigator] input:focus-visible { outline: 2px solid var(--nc-range-accent); outline-offset: 1px }
[data-gantt-navigator] .nc-range-rail input:focus-visible::-webkit-slider-thumb { background-size: 9px 26px }
[data-gantt-navigator] .nc-range-rail input:focus-visible::-moz-range-thumb { background-size: 9px 26px }
[data-gantt-navigator] .nc-range-ruler {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin: 4px 13px 0;
  color: var(--nc-range-muted);
  font-size: .75rem;
}
[data-gantt-navigator] .nc-range-ruler span:last-child { text-align: right }
[data-nc-web] [data-gantt-edit],
[data-nc-web] [data-gantt-edit] rect { touch-action: none; user-select: none; -webkit-user-select: none }
[data-nc-web] [data-gantt-edit="move"] { cursor: grab }
[data-nc-web] [data-gantt-edit^="resize"] { cursor: ew-resize }
[data-nc-web] [data-gantt-edit-controls="vertical"] [data-gantt-edit^="resize"] { cursor: ns-resize }
[data-nc-web] [data-gantt-edit-grip] {
  fill: white; stroke: var(--nc-focus, #2563eb); stroke-width: 1.5; pointer-events: none;
}
[data-nc-web] [data-gantt-edit]:focus-visible [data-gantt-edit-grip] { stroke-width: 3 }
[data-nc-web] [data-gantt-edit-preview] {
  fill: var(--nc-focus, #2563eb); fill-opacity: .22; stroke: var(--nc-focus, #2563eb);
  stroke-width: 2; stroke-dasharray: 4 3;
}
[data-nc-web] [data-gantt-edit-preview][data-live] { fill-opacity: .72; stroke-width: 1.5; stroke-dasharray: none }
[data-nc-web] [data-network-editing] [data-layer="geometry"] circle[data-observation] {
  touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab;
}
[data-nc-web] [data-network-drag] { cursor: grabbing }
[data-nc-web] [data-network-drag] line { stroke-width: 1.5; stroke-opacity: .7; }
[data-nc-web] [data-axis-zoom] { cursor: ew-resize; touch-action: none }
[data-nc-web] [data-axis-zoom="vertical"] { cursor: ns-resize }
[data-nc-web] [data-axis-zoom]:focus-visible { stroke: var(--nc-focus,#2563eb); stroke-width: 2 }
[data-nc-web] [data-axis-zoom-preview] { fill: var(--nc-focus,#2563eb); fill-opacity: .28 }
@media (forced-colors: active) {
  [data-gantt-navigator] { --nc-range-accent: Highlight; --nc-range-border: GrayText; --nc-range-muted: CanvasText }
  [data-gantt-navigator] .nc-range-rail input::-webkit-slider-thumb { forced-color-adjust: none }
  [data-gantt-navigator] .nc-range-rail input::-moz-range-thumb { forced-color-adjust: none }
}
`;
/** One bounded stylesheet per rendering scope, including native Shadow DOM. */
export function ensureChartStyles(host:HTMLElement):void{
  const document=host.ownerDocument,root=host.getRootNode(),scope=root instanceof document.defaultView!.ShadowRoot?root:document;
  let style=sheets.get(scope);if(!style){style=document.createElement('style');style.dataset.neuralChartsStyle='';style.textContent=css+forcedSeriesStyles+ganttNavigatorStyles;sheets.set(scope,style);}
  if(style.getRootNode()!==scope)(scope===document?(document.head??document.documentElement):scope).append(style);
}
