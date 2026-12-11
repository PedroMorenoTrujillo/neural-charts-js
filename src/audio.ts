import type { SonificationEvent, SonificationPlan } from '@neural-charts/core/audio';

export { planSonification } from '@neural-charts/core/audio';
export type {
  SonificationCue, SonificationEvent, SonificationInstrument, SonificationOptions,
  SonificationPlan, SonificationRange, SonificationSample, SonificationTrack,
} from '@neural-charts/core/audio';

export interface ChartSonificationState {
  readonly status: 'idle' | 'playing' | 'paused' | 'ended';
  readonly positionMs: number;
}

export interface ChartSonificationOptions {
  readonly onState?: (state: ChartSonificationState) => void;
  readonly onEvent?: (event: SonificationEvent) => void;
  readonly createAudioContext?: () => AudioContext;
}

export interface ChartSonificationPlayer {
  getState(): ChartSonificationState;
  play(): Promise<void>;
  pause(): void;
  stop(): void;
  seek(positionMs: number): void;
  /** Play and announce one note without playing the full plan. */
  preview(index: number): Promise<void>;
  destroy(): void;
}

/** Audio is initialized only when play() or preview() is called. */
export function createChartSonification(plan: SonificationPlan, options: ChartSonificationOptions = {}): ChartSonificationPlayer {
  const { events, durationMs } = plan;
  let context: AudioContext | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let status: ChartSonificationState['status'] = 'idle';
  let position = 0, anchor = 0, playStart = 0, scheduleIndex = 0, eventIndex = 0, revision = 0;
  let destroyed = false;
  const voices = new Map<OscillatorNode, GainNode>();

  const getState = (): ChartSonificationState => ({
    status,
    positionMs: status === 'playing' && context
      ? Math.min(durationMs, playStart + Math.max(0, context.currentTime - anchor) * 1000)
      : position,
  });
  const publish = () => options.onState?.(getState());
  function clearVoices() {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
    for (const [voice, gain] of voices) {
      voice.onended = null;
      voice.stop();
      voice.disconnect();
      gain.disconnect();
    }
    voices.clear();
  }
  function sound(event: SonificationEvent, start: number, duration: number) {
    if (duration <= 0 || event.volume === 0 || !context) return;
    const voice = context.createOscillator(), gain = context.createGain();
    voice.type = event.instrument;
    voice.frequency.value = event.frequencyHz;
    const fade = Math.min(.012, duration / 3);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(event.volume, start + fade);
    gain.gain.setValueAtTime(event.volume, start + duration - fade);
    gain.gain.linearRampToValueAtTime(0, start + duration);
    voice.connect(gain);
    gain.connect(context.destination);
    voices.set(voice, gain);
    voice.onended = () => { voices.delete(voice); voice.disconnect(); gain.disconnect(); };
    voice.start(start);
    voice.stop(start + duration);
  }
  function tick() {
    if (status !== 'playing' || !context) return;
    const playing = revision;
    const current = getState().positionMs;
    while (scheduleIndex < events.length && events[scheduleIndex]!.startMs <= current + 120) {
      const event = events[scheduleIndex++]!;
      const start = anchor + (event.startMs - playStart) / 1000;
      const actual = Math.max(start, context.currentTime);
      sound(event, actual, start + event.durationMs / 1000 - actual);
    }
    while (context.currentTime >= anchor && eventIndex < events.length && events[eventIndex]!.startMs <= current) {
      const event = events[eventIndex++]!;
      options.onEvent?.(event);
      if (revision !== playing) return;
    }
    if (current >= durationMs) {
      clearVoices();
      position = durationMs;
      status = 'ended';
      publish();
    }
  }
  async function ready(token: number) {
    if (destroyed || revision !== token) return;
    const audio = context ??= options.createAudioContext?.() ?? new AudioContext();
    if (audio.state === 'suspended') await audio.resume();
    return !destroyed && revision === token ? audio : undefined;
  }
  function pauseAt(time: number, next: ChartSonificationState['status']) {
    const token = ++revision;
    clearVoices();
    position = time;
    status = next;
    publish();
    return token;
  }
  const player: ChartSonificationPlayer = {
    getState,
    async play() {
      if (destroyed || status === 'playing' || !events.length) return;
      const audio = await ready(++revision);
      if (!audio) return;
      clearVoices();
      playStart = position >= durationMs ? 0 : position;
      anchor = audio.currentTime + .025;
      scheduleIndex = events.findIndex(event => event.startMs + event.durationMs > playStart);
      eventIndex = events.findIndex(event => event.startMs >= playStart);
      if (scheduleIndex < 0) scheduleIndex = events.length;
      if (eventIndex < 0) eventIndex = events.length;
      status = 'playing';
      timer = setInterval(tick, 25);
      tick();
      publish();
    },
    pause() {
      if (!destroyed) pauseAt(getState().positionMs, 'paused');
    },
    stop() {
      if (!destroyed) pauseAt(0, 'idle');
    },
    seek(positionMs) {
      if (destroyed) return;
      if (!Number.isFinite(positionMs)) throw new RangeError('Expected a finite audio position');
      pauseAt(Math.max(0, Math.min(durationMs, positionMs)), 'paused');
    },
    async preview(index) {
      if (destroyed || !Number.isInteger(index)) return;
      const event = events[index];
      if (!event) return;
      const audio = await ready(pauseAt(event.startMs, 'paused'));
      if (!audio) return;
      sound(event, audio.currentTime + .01, event.durationMs / 1000);
      options.onEvent?.(event);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      revision++;
      clearVoices();
      status = 'idle';
      position = 0;
      if (context && context.state !== 'closed') void context.close().catch(() => undefined);
      context = undefined;
    },
  };
  return player;
}
