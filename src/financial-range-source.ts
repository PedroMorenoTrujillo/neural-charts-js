export interface FinancialRangeRequest {
  /** Closed UTC epoch-millisecond interval. */
  readonly window: readonly [number, number];
  /** Optional variant of the source, such as a symbol or a grouping interval. */
  readonly series?: string;
  readonly resolution?: string;
}

export type FinancialRangeResult<T> =
  | Readonly<{ status: 'ok'; value: T; cached: boolean }>
  | Readonly<{ status: 'superseded' }>
  | Readonly<{ status: 'error'; error: unknown }>;

export interface FinancialRangeSource<T> {
  load(request: FinancialRangeRequest, options?: { readonly refresh?: boolean }): Promise<FinancialRangeResult<T>>;
  destroy(): void;
}

export interface FinancialRangeSourceOptions<T> {
  readonly fetch: (request: FinancialRangeRequest, signal: AbortSignal) => Promise<T>;
  /** Number of successful windows to keep. Defaults to eight. */
  readonly maxCachedWindows?: number;
  /** Opt in when requests at the same resolution can share measurements. */
  readonly reuse?: FinancialRangeReuse<T>;
}
export interface FinancialRangeChunk<T> {
  readonly request: FinancialRangeRequest;
  readonly value: T;
}
export interface FinancialRangeReuse<T> {
  /** Return the requested subwindow of a cache entry, or undefined to fetch it. */
  readonly slice: (cached:FinancialRangeChunk<T>, target:FinancialRangeRequest)=>T|undefined;
  /** Combine ordered chunks, or return undefined to fetch the full request. */
  readonly merge?: (chunks:readonly FinancialRangeChunk<T>[],target:FinancialRangeRequest)=>T|undefined;
}

function subwindow(request:FinancialRangeRequest,min:number,max:number):FinancialRangeRequest {
  return Object.freeze({...request,window:Object.freeze([min,max] as const)});
}

function reusableWindow<T>(
  cache:ReadonlyMap<string,FinancialRangeChunk<T>>,input:FinancialRangeRequest,reuse:FinancialRangeReuse<T>,
):Readonly<{chunk:FinancialRangeChunk<T>;remaining:readonly FinancialRangeRequest[]}>|undefined {
  const [min,max]=input.window;
  let best:Readonly<{chunk:FinancialRangeChunk<T>;remaining:readonly FinancialRangeRequest[]}>|undefined,bestLength=-1;
  for(const entry of Array.from(cache.values()).reverse()){
    if(entry.request.series!==input.series||entry.request.resolution!==input.resolution)continue;
    const from=Math.max(min,entry.request.window[0]),to=Math.min(max,entry.request.window[1]);
    if(from>to||to-from<=bestLength)continue;
    if((from>min||to<max)&&!reuse.merge)continue;
    const request=subwindow(input,from,to),value=reuse.slice(entry,request);
    if(value===undefined)continue;
    if(from===min&&to===max)return {chunk:{request,value},remaining:[]};
    const remaining=[
      ...(from>min?[subwindow(input,min,from-1)]:[]),
      ...(to<max?[subwindow(input,to+1,max)]:[]),
    ];
    best={chunk:{request,value},remaining};bestLength=to-from;
  }
  return best;
}

/** Coordinate requests for a chart's visible window. Each owner gets its own source. */
export function createFinancialRangeSource<T>(options: FinancialRangeSourceOptions<T>): FinancialRangeSource<T> {
  const capacity = options.maxCachedWindows ?? 8;
  if (!Number.isInteger(capacity) || capacity < 0 || capacity > 256) throw new RangeError('Invalid range cache capacity');
  if (typeof options.fetch !== 'function') throw new TypeError('Expected a financial range fetcher');

  const {fetch,reuse} = options;
  if(reuse&&(typeof reuse.slice!=='function'||reuse.merge!==undefined&&typeof reuse.merge!=='function'))throw new TypeError('Invalid financial range reuse');
  const cache = new Map<string, FinancialRangeChunk<T>>();
  const superseded = Object.freeze({ status: 'superseded' } as const);
  let active: { key: string; abort: AbortController; result: Promise<FinancialRangeResult<T>> } | undefined;
  let destroyed = false;

  return {
    load(request, { refresh = false } = {}) {
      if (destroyed) return Promise.resolve(superseded);
      if (!Array.isArray(request.window) || request.window.length !== 2 ||
          !request.window.every(value => Number.isSafeInteger(value) && Math.abs(value) <= 8.64e15) ||
          request.window[0] > request.window[1] ||
          (request.series !== undefined && typeof request.series !== 'string') ||
          (request.resolution !== undefined && typeof request.resolution !== 'string')) {
        throw new RangeError('Invalid financial range request');
      }

      const { series, resolution } = request;
      const window = Object.freeze([request.window[0], request.window[1]] as const);
      const key = JSON.stringify([window, series, resolution]);
      if (!refresh && active?.key === key) return active.result;
      active?.abort.abort();
      active = undefined;

      const hit = !refresh ? cache.get(key) : undefined;
      if (hit) {
        cache.delete(key);
        cache.set(key, hit);
        return Promise.resolve({ status: 'ok', value: hit.value, cached: true });
      }

      const input = Object.freeze({ window, ...(series === undefined ? {} : { series }),
        ...(resolution === undefined ? {} : { resolution }) });
      const abort = new AbortController();
      const cancelled = new Promise<FinancialRangeResult<T>>(resolve => {
        abort.signal.addEventListener('abort', () => resolve(superseded), { once: true });
      });
      const fetched = Promise.resolve().then(async (): Promise<FinancialRangeResult<T>> => {
        if (abort.signal.aborted) return superseded;
        try {
          const shared=!refresh&&reuse?reusableWindow(cache,input,reuse):undefined;
          if(abort.signal.aborted)return superseded;
          let cached=false,value:T|undefined;
          if(shared){
            if(!shared.remaining.length){value=shared.chunk.value;cached=true;}
            else {
              const chunks=await Promise.all(shared.remaining.map(async request=>({request,value:await fetch(request,abort.signal)})));
              if(abort.signal.aborted)return superseded;
              value=reuse!.merge!([...chunks,shared.chunk].sort((a,b)=>a.request.window[0]-b.request.window[0]),input);
            }
          }
          if(abort.signal.aborted)return superseded;
          if(value===undefined)value=await fetch(input,abort.signal);
          if (abort.signal.aborted) return superseded;
          if (capacity) {
            cache.delete(key);
            cache.set(key, {request:input,value});
            if (cache.size > capacity) cache.delete(cache.keys().next().value!);
          }
          return { status: 'ok', value, cached };
        } catch (error) {
          return abort.signal.aborted ? superseded : { status: 'error', error };
        }
      });
      const result = Promise.race([cancelled, fetched]).finally(() => {
        if (active?.abort === abort) active = undefined;
      });
      active = { key, abort, result };
      return result;
    },
    destroy() {
      destroyed = true;
      active?.abort.abort();
      active = undefined;
      cache.clear();
    },
  };
}
