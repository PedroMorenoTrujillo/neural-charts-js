import type {ChartSpaceCamera} from './types.js';

type Frame = Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'>;
const limit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const angle = (value: number) => ((value + 180) % 360 + 360) % 360 - 180;

export function spatialInteraction(host: HTMLElement, win: Frame, camera: () => ChartSpaceCamera | undefined,
    setCamera: (patch: ChartSpaceCamera, notify?: boolean) => void, reset: () => void, notify: () => void) {
  let drag: {id: number; x: number; y: number; tilt: number; rotation: number; moved: boolean} | undefined;
  let frame = 0, pending: ChartSpaceCamera | undefined, suppress = false;

  function flush() {
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    if (!pending) return;
    const next = pending;
    pending = undefined;
    setCamera(next, false);
  }

  function down(event: PointerEvent) {
    const current = camera();
    suppress = false;
    if (!current || !event.isPrimary || event.button !== 0 || drag) return;
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, rotation: current.rotation ?? -28,
      tilt: current.tilt ?? 27, moved: false};
  }

  function move(event: PointerEvent): boolean {
    if (drag?.id !== event.pointerId) return false;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return false;
    if (!drag.moved) {
      drag.moved = true;
      host.setPointerCapture?.(event.pointerId);
      host.style.cursor = 'grabbing';
    }
    event.preventDefault();
    pending = {rotation: angle(drag.rotation - dx * .5), tilt: limit(drag.tilt + dy * .4, -85, 85)};
    if (!frame) frame = win.requestAnimationFrame(flush);
    return true;
  }

  function end(event: PointerEvent) {
    if (drag?.id !== event.pointerId) return;
    suppress = drag.moved;
    drag = undefined;
    host.style.cursor = camera() ? 'grab' : '';
    if (host.hasPointerCapture?.(event.pointerId)) host.releasePointerCapture(event.pointerId);
    flush();
    if (suppress) notify();
  }

  function key(event: KeyboardEvent): boolean {
    const current = camera();
    if (!current || !event.altKey || event.shiftKey || event.metaKey || event.ctrlKey) return false;
    const step = 10, {rotation = -28, tilt = 27, zoom = 1} = current;
    switch (event.key) {
      case 'ArrowLeft': setCamera({rotation: angle(rotation - step)}); break;
      case 'ArrowRight': setCamera({rotation: angle(rotation + step)}); break;
      case 'ArrowUp': setCamera({tilt: limit(tilt + step, -85, 85)}); break;
      case 'ArrowDown': setCamera({tilt: limit(tilt - step, -85, 85)}); break;
      case '+': case '=': setCamera({zoom: limit(zoom * 1.15, .6, 3)}); break;
      case '-': setCamera({zoom: limit(zoom / 1.15, .6, 3)}); break;
      case '0': reset(); break;
      default: return false;
    }
    event.preventDefault();
    return true;
  }

  return {
    down, move, end, key,
    dragging: () => drag?.moved === true,
    consumeClick() { const blocked = suppress; suppress = false; return blocked; },
    destroy() { if (frame) win.cancelAnimationFrame(frame); frame = 0; pending = drag = undefined; },
  };
}
