export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getStickyHeaderOffset(): number {
  if (typeof document === 'undefined') return 96;
  const header = document.querySelector('header');
  if (!header) return 96;
  return Math.ceil(header.getBoundingClientRect().height) + 16;
}

export function calculateScrollDuration(distancePx: number): number {
  const absDistance = Math.abs(distancePx);
  const minDuration = 1050;
  const maxDuration = 1400;
  const scaled = minDuration + Math.min(1, absDistance / 1600) * (maxDuration - minDuration);
  return Math.round(scaled);
}

const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const SCROLL_INTERRUPT_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
]);

let activeScrollFrame: number | null = null;
let pendingFrame1: number | null = null;
let pendingFrame2: number | null = null;
let activeTargetKey: string | null = null;
let activeTargetY: number | null = null;
let detachCancelListeners: (() => void) | null = null;

export function stopActiveSmoothScroll(): void {
  if (pendingFrame1 !== null) {
    window.cancelAnimationFrame(pendingFrame1);
    pendingFrame1 = null;
  }
  if (pendingFrame2 !== null) {
    window.cancelAnimationFrame(pendingFrame2);
    pendingFrame2 = null;
  }
  if (activeScrollFrame !== null) {
    window.cancelAnimationFrame(activeScrollFrame);
    activeScrollFrame = null;
  }
  activeTargetKey = null;
  activeTargetY = null;
  if (detachCancelListeners) {
    detachCancelListeners();
    detachCancelListeners = null;
  }
}

function getCurrentScrollY(): number {
  if (typeof window === 'undefined') return 0;
  return (
    window.scrollY ??
    window.pageYOffset ??
    document.scrollingElement?.scrollTop ??
    document.documentElement.scrollTop ??
    0
  );
}

function getMaxScrollY(): number {
  if (typeof document === 'undefined' || typeof window === 'undefined') return 0;
  const scrollerHeight = Math.max(
    document.documentElement?.scrollHeight || 0,
    document.body?.scrollHeight || 0
  );
  return Math.max(0, scrollerHeight - window.innerHeight);
}

function clampScrollY(targetY: number): number {
  return Math.min(Math.max(0, targetY), getMaxScrollY());
}

function applyScrollY(y: number): void {
  const x = window.scrollX || 0;
  try {
    window.scrollTo({ top: y, left: x, behavior: 'instant' as ScrollBehavior });
  } catch {
    window.scrollTo(x, y);
  }
}

function runSmoothScrollAnimation(options: {
  resolveTargetY: () => number;
  targetKey: string;
  durationMs?: number;
}): void {
  if (typeof window === 'undefined') return;

  const initialTargetY = clampScrollY(options.resolveTargetY());

  // Prevent duplicate restart or stutter if already gliding to the exact same target
  if (
    activeScrollFrame !== null &&
    activeTargetKey === options.targetKey &&
    activeTargetY !== null &&
    Math.abs(activeTargetY - initialTargetY) < 4
  ) {
    return;
  }

  stopActiveSmoothScroll();

  const startY = getCurrentScrollY();
  const distance = initialTargetY - startY;
  if (Math.abs(distance) < 2) {
    applyScrollY(initialTargetY);
    return;
  }

  if (options.durationMs !== undefined && options.durationMs <= 0) {
    applyScrollY(initialTargetY);
    return;
  }

  // Respect prefers-reduced-motion with a brief, calm glide (~320ms) instead of a 1400ms sweep
  const duration = prefersReducedMotion()
    ? 320
    : options.durationMs !== undefined
    ? options.durationMs
    : calculateScrollDuration(distance);

  activeTargetKey = options.targetKey;
  activeTargetY = initialTargetY;

  const cancelOnWheelOrTouch = () => {
    stopActiveSmoothScroll();
  };

  const cancelOnKeyDown = (event: KeyboardEvent) => {
    if (SCROLL_INTERRUPT_KEYS.has(event.key)) {
      stopActiveSmoothScroll();
    }
  };

  window.addEventListener('wheel', cancelOnWheelOrTouch, { passive: true, once: true });
  window.addEventListener('touchmove', cancelOnWheelOrTouch, { passive: true, once: true });
  window.addEventListener('keydown', cancelOnKeyDown, { passive: true });

  detachCancelListeners = () => {
    window.removeEventListener('wheel', cancelOnWheelOrTouch);
    window.removeEventListener('touchmove', cancelOnWheelOrTouch);
    window.removeEventListener('keydown', cancelOnKeyDown);
  };

  let startTime: number | null = null;

  const step = (now: number) => {
    if (startTime === null) {
      startTime = now;
    }

    const elapsed = Math.max(0, now - startTime);
    const progress = Math.min(1, elapsed / duration);
    const eased = easeInOutCubic(progress);

    const liveTargetY = clampScrollY(options.resolveTargetY());
    activeTargetY = liveTargetY;

    const nextY = startY + (liveTargetY - startY) * eased;
    applyScrollY(nextY);

    if (progress < 1) {
      activeScrollFrame = window.requestAnimationFrame(step);
    } else {
      applyScrollY(liveTargetY);
      stopActiveSmoothScroll();
    }
  };

  activeScrollFrame = window.requestAnimationFrame(step);
}

export function smoothScrollToY(targetY: number, durationMs?: number): void {
  if (typeof window === 'undefined') return;
  const clamped = clampScrollY(targetY);
  runSmoothScrollAnimation({
    resolveTargetY: () => clamped,
    targetKey: `y:${Math.round(clamped)}`,
    durationMs,
  });
}

export function scheduleSmoothScrollToY(targetY: number, durationMs?: number): void {
  if (typeof window === 'undefined') return;
  stopActiveSmoothScroll();
  pendingFrame1 = window.requestAnimationFrame(() => {
    pendingFrame1 = null;
    pendingFrame2 = window.requestAnimationFrame(() => {
      pendingFrame2 = null;
      smoothScrollToY(targetY, durationMs);
    });
  });
}

export function smoothScrollToElement(elementId: string, durationMs?: number): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const el = document.getElementById(elementId);
  if (!el) return false;

  const resolveElementTargetY = () => {
    const targetEl = document.getElementById(elementId);
    if (!targetEl) return getCurrentScrollY();
    const offset = getStickyHeaderOffset();
    return Math.max(0, targetEl.getBoundingClientRect().top + getCurrentScrollY() - offset);
  };

  runSmoothScrollAnimation({
    resolveTargetY: resolveElementTargetY,
    targetKey: `el:${elementId}`,
    durationMs,
  });
  return true;
}

export function scheduleSmoothScrollToElement(elementId: string, durationMs?: number): void {
  if (typeof window === 'undefined') return;
  const targetKey = `el:${elementId}`;

  if (activeScrollFrame !== null && activeTargetKey === targetKey) {
    return;
  }

  stopActiveSmoothScroll();
  pendingFrame1 = window.requestAnimationFrame(() => {
    pendingFrame1 = null;
    pendingFrame2 = window.requestAnimationFrame(() => {
      pendingFrame2 = null;
      smoothScrollToElement(elementId, durationMs);
    });
  });
}
