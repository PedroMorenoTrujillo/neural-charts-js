const financialComponentNames: Readonly<Record<string, readonly [string, string]>> = {
  conversion: ['Conversion line', 'Línea de conversión'],
  base: ['Base line', 'Línea base'],
  spanA: ['Leading span A', 'Proyección A'],
  spanB: ['Leading span B', 'Proyección B'],
  lagging: ['Lagging span', 'Línea atrasada'],
  pivot: ['Pivot', 'Pivote'],
  r1: ['Resistance 1', 'Resistencia 1'],
  r2: ['Resistance 2', 'Resistencia 2'],
  r3: ['Resistance 3', 'Resistencia 3'],
  s1: ['Support 1', 'Soporte 1'],
  s2: ['Support 2', 'Soporte 2'],
  s3: ['Support 3', 'Soporte 3'],
  psar: ['Parabolic SAR', 'SAR parabólico'],
  supertrend: ['Supertrend', 'Supertrend'],
  zigzag: ['Turning point', 'Punto de giro'],
};

export function financialComponentLabel(key: string, locale: 'es' | 'en' | undefined): string {
  return Object.hasOwn(financialComponentNames, key) ? financialComponentNames[key]![locale === 'es' ? 1 : 0] : key;
}

const translations = {
  pin: ["Pin detail","Fijar detalle"],
  unpin: ["Unpin detail","Desfijar detalle"],
  pinned: ["Pinned detail","Detalle fijado"],
  updated: ["Data updated. ","Datos actualizados. "],
  visibleObservations: [" visible observations."," observaciones visibles."],
  category: ["Category ","Categoría "],
  date: ["Date ","Fecha "],
  chart: ["Chart","Gráfico"],
  empty: ["No visible observations.","No hay observaciones visibles."],
  selected: ["Selected","Seleccionado"],
  table: ["View original data","Ver datos originales"],
  originals: ["original observations, including missing and hidden values","observaciones originales, incluidos valores ausentes y series ocultas"],
  previous: ["Previous page","Página anterior"],
  next: ["Next page","Página siguiente"],
  hide: ["Hide ","Ocultar "],
  show: ["Show ","Mostrar "],
  zoomIn: ["Zoom in","Acercar"],
  zoomOut: ["Zoom out","Alejar"],
  reset: ["Reset zoom","Restablecer zoom"],
  zoom: ["Zoom","Zoom"],
  horizontalScroll: ["Scroll across the chart","Desplazamiento horizontal de la gráfica"],
  help: ["Arrow keys explore observations. Home and End move to endpoints. Enter or Space selects. Escape closes detail. Data table contains original values.","Las flechas recorren los datos. Inicio y Fin buscan los extremos. Enter o Espacio seleccionan. Escape cierra el detalle. La tabla conserva los valores originales."],
  series: ["Series","Serie"],
  visible: ["Visible","Visible"],
  yes: ["Yes","Sí"],
  no: ["No","No"],
  missing: ["Missing measurement","Medición ausente"],
  open: ["Open","Apertura"],
  high: ["High","Máximo"],
  low: ["Low","Mínimo"],
  close: ["Close","Cierre"],
  volume: ["Volume","Volumen"],
  intervalStart: ["Start","Inicio"],
  intervalEnd: ["End","Fin"],
  duration: ["Duration","Duración"],
  selfDuration: ["Self duration","Duración propia"],
  milestone: ["Milestone","Hito"],
  predecessors: ["Depends on","Depende de"],
  completed: ["Completed","Completado"],
  target: ["Target","Objetivo"],
  median: ["Median","Mediana"],
  samples: ["Samples","Muestras"],
  size: ["Size","Tamaño"],
  treemapColor: ["Color value","Valor de color"],
  stellarAngle: ["Angle","Ángulo"],
  stellarDistance: ["Distance","Distancia"],
  stellarShare: ["Share","Proporción"],
  windDirection: ["Direction","Dirección"],
  toolbar: ["Chart tools","Herramientas de la gráfica"],
  downloads: ["Downloads","Descargas"],
} as const;

/** Stable chart text keys. Supply only the strings that differ from the base locale. */
export type ChartMessages = Readonly<Partial<Record<keyof typeof translations, string>>>;
type Messages = Required<ChartMessages>;
function labelsFor(language: 0 | 1): Messages {
  return Object.freeze(Object.fromEntries(Object.entries(translations).map(([key, labels]) => [key, labels[language]]))) as Messages;
}
const english = /* @__PURE__ */ labelsFor(0);
const spanish = /* @__PURE__ */ labelsFor(1);
type Variants = { en?: Messages; es?: Messages };
const messagesByOverrides = new WeakMap<ChartMessages, Variants>();
export function validChartMessage(key: string, value: unknown): boolean {
  return Object.hasOwn(translations, key) && typeof value === 'string' && value.trim().length > 0 && value.length <= 500;
}
export function messages(locale: 'en' | 'es' = 'en', overrides?: ChartMessages): Messages {
  const fallback = locale === 'es' ? spanish : english;
  if (!overrides) return fallback;
  let variants = messagesByOverrides.get(overrides);
  if (!variants) messagesByOverrides.set(overrides, variants = {});
  return variants[locale] ??= Object.freeze({ ...fallback, ...overrides });
}
