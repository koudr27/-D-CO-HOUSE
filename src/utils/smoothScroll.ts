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

let activeScrollFrame: number | null = null;
let pendingFrame1: number | null = null;
let pendingFrame2: number | null = null;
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
  if (detachCancelListeners) {
    detachCancelListeners();
    detachCancelListeners = null;
  }
}

export function smoothScrollToY(targetY: number, durationMs = 1050): void {
  if (typeof window === 'undefined') return;
  stopActiveSmoothScroll();

  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const clampedTarget = Math.min(Math.max(0, targetY), maxScroll);

  if (prefersReducedMotion() || durationMs <= 0) {
    window.scrollTo(0, clampedTarget);
    return;
  }

  const startY = window.scrollY;
  const distance = clampedTarget - startY;
  if (Math.abs(distance) < 2) {
    window.scrollTo(0, clampedTarget);
    return;
  }

  const startTime = performance.now();

  const cancelOnUserInteraction = () => {
    stopActiveSmoothScroll();
  };

  window.addEventListener('wheel', cancelOnUserInteraction, { passive: true, once: true });
  window.addEventListener('touchstart', cancelOnUserInteraction, { passive: true, once: true });
  window.addEventListener('keydown', cancelOnUserInteraction, { passive: true, once: true });

  detachCancelListeners = () => {
    window.removeEventListener('wheel', cancelOnUserInteraction);
    window.removeEventListener('touchstart', cancelOnUserInteraction);
    window.removeEventListener('keydown', cancelOnUserInteraction);
  };

  const easeInOutCubic = (t: number) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  const step = (now: number) => {
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / durationMs);
    const nextY = startY + distance * easeInOutCubic(progress);
    window.scrollTo(0, nextY);

    if (progress < 1) {
      activeScrollFrame = window.requestAnimationFrame(step);
    } else {
      window.scrollTo(0, clampedTarget);
      stopActiveSmoothScroll();
    }
  };

  activeScrollFrame = window.requestAnimationFrame(step);
}

export function smoothScrollToElement(elementId: string, durationMs = 1050): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const el = document.getElementById(elementId);
  if (!el) return false;

  const offset = getStickyHeaderOffset();
  const targetY = el.getBoundingClientRect().top + window.scrollY - offset;
  smoothScrollToY(Math.max(0, targetY), durationMs);
  return true;
}

export function scheduleSmoothScrollToElement(elementId: string, durationMs = 1050): void {
  if (typeof window === 'undefined') return;
  stopActiveSmoothScroll();
  pendingFrame1 = window.requestAnimationFrame(() => {
    pendingFrame1 = null;
    pendingFrame2 = window.requestAnimationFrame(() => {
      pendingFrame2 = null;
      smoothScrollToElement(elementId, durationMs);
    });
  });
}
