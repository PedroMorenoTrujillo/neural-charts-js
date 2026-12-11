import type { ChartOptions } from './types.js';

const colors = ['background', 'foreground', 'muted', 'grid', 'focus'] as const;
function hex(token: string): string | undefined {
  const color = token.trim();
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  if (/^#[0-9a-f]{3}$/i.test(color)) return '#' + [...color.slice(1)].map(channel => channel + channel).join('');
}
function pixels(token: string, minimum: number, maximum: number): number | undefined {
  const value = token.trim();
  if (!/^\d+(?:\.\d+)?(?:px)?$/.test(value)) return;
  const parsed = Number.parseFloat(value);
  if (parsed >= minimum && parsed <= maximum) return parsed;
}

/** Snapshot computed chart styles so live SVG and exports use the same paint. */
export function withChartCss(host: HTMLElement, options: ChartOptions, type?: string): ChartOptions {
  if (!options.styledMode) return options;
  const view = host.ownerDocument.defaultView;
  if (!view) return options;
  const style = view.getComputedStyle(host);
  const read = (name: string) => style.getPropertyValue('--nc-chart-' + name);
  const tokens = Object.fromEntries(colors.flatMap(name => {
    const color = hex(read(name));
    return color === undefined ? [] : [[name, color]];
  }));
  const palette = read('series-colors').trim().split(/\s+/).slice(0, 64).map(hex);
  const validPalette = palette.length > 0 && palette.every(color => color !== undefined) ? palette : undefined;
  const lineWidth = pixels(read('line-width'), .5, 12);
  const markerRadius = pixels(read('marker-radius'), 1, 16);
  const titleSize = pixels(read('title-size'), 10, 48);
  const titleColor = hex(read('title-color'));
  const risingColor=hex(read('rising-color')),fallingColor=hex(read('falling-color'));
  const appearance = {
    ...options.appearance,
    ...(risingColor?{risingColor}:{}),
    ...(fallingColor?{fallingColor}:{}),
    ...(validPalette ? { colors: validPalette } : {}),
    ...(lineWidth === undefined ? {} : { lineWidth }),
    ...(markerRadius === undefined ? {} : { markerRadius }),
    ...(titleSize === undefined && titleColor === undefined ? {} : { titleStyle: {
      ...options.appearance?.titleStyle,
      ...(titleSize === undefined ? {} : { fontSize: titleSize }),
      ...(titleColor === undefined ? {} : { color: titleColor }),
    } }),
  };
  const resolved = { ...options, themeTokens: { ...options.themeTokens, ...tokens }, appearance };
  if (type !== 'gantt') return resolved;
  const radius = pixels(read('gantt-bar-radius'), 0, 48);
  const header = hex(read('gantt-header-background'));
  const row = hex(read('gantt-row-background'));
  const alternate = hex(read('gantt-alternate-row-background'));
  if (radius === undefined && !header && !row && !alternate) return resolved;
  return { ...resolved, gantt: {
    ...options.gantt,
    ...(radius === undefined ? {} : {barCornerRadius: radius}),
    tableStyle: {
      ...options.gantt?.tableStyle,
      ...(header ? {headerBackground: header} : {}),
      ...(row ? {rowBackground: row} : {}),
      ...(alternate ? {alternateRowBackground: alternate} : {}),
    },
  }};
}
