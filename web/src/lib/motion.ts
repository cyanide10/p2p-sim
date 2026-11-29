/**
 * True when the viewer's system asks for reduced motion. CSS honours this with
 * a media query; animations driven by requestAnimationFrame must check it here
 * (WCAG 2.3.3, and the report's B13).
 */
export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** With reduced motion, packet positions update this often instead of every frame. */
export const REDUCED_MOTION_STEP_MS = 1000;
