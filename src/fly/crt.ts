// The console's screens are small CRTs. Each screen holds one `.crt` glass (vignette and edge falloff, with the power-on
// layers in its pseudo-elements) and one `.crt-lines` sheet (scan lines blended in overlay, so bright pixels bleed
// across the gaps the way phosphor does). style.css paints both; this module only plays the power-on sequence, on
// the overlay layers alone and with compositor-only properties, so the screen's content renders and responds beneath it
// from the first frame.

const DURATION = 640;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const running = new WeakMap<HTMLElement, Animation[]>();

/** Plays the tube's power-on over `screen`: a beam line opens to a full flash, which settles into the picture with a
 *  short brightness overshoot and a small roll. With reduced motion it is a brief fade from black. */
export function powerOn(screen: HTMLElement) {
  const glass = screen.querySelector<HTMLElement>(':scope > .crt');
  const lines = screen.querySelector<HTMLElement>(':scope > .crt-lines');
  if (!glass || !lines) return;
  for (const animation of running.get(screen) ?? []) animation.cancel();
  if (reduced.matches) {
    running.set(screen, [glass.animate({ opacity: [0.7, 0] }, { duration: 200, easing: 'ease-out', pseudoElement: '::before' })]);
    return;
  }
  const timing = (easing = 'linear'): KeyframeAnimationOptions => ({ duration: DURATION, easing });
  running.set(screen, [
    // The dark tube, until the beam has opened over it.
    glass.animate({ opacity: [1, 1, 0], offset: [0, 0.27, 0.3] }, { ...timing(), pseudoElement: '::before' }),
    // The beam: a short line that stretches across, opens top to bottom into a full flash, and fades into the image.
    glass.animate(
      [
        { transform: 'scale(.06,.004)', opacity: 1 },
        { transform: 'scale(1,.004)', opacity: 1, offset: 0.1, easing: 'cubic-bezier(.5,0,.2,1)' },
        { transform: 'scale(1,1)', opacity: 0.95, offset: 0.28, easing: 'ease-out' },
        { transform: 'scale(1,1)', opacity: 0.3, offset: 0.46 },
        { transform: 'scale(1,1)', opacity: 0 },
      ],
      { ...timing(), pseudoElement: '::after' },
    ),
    // The overdriven picture: overlay-blended light that lifts highlights and contrast, then settles.
    lines.animate({ opacity: [0, 0, 0.85, 0.35, 0], offset: [0, 0.26, 0.34, 0.55, 1] }, { ...timing('ease-out'), pseudoElement: '::after' }),
    // The roll: a soft hum bar sweeps down once while the scan lines jitter and settle.
    lines.animate({ transform: ['translateY(-30%)', 'translateY(-30%)', 'translateY(130%)'], opacity: [0, 1, 0.6], offset: [0, 0.3, 1] }, { ...timing('ease-in'), pseudoElement: '::before' }),
    lines.animate(
      { transform: ['none', 'none', 'translateY(-3px)', 'translateY(2px)', 'translateY(-1px)', 'none'], offset: [0, 0.3, 0.38, 0.46, 0.56, 0.7] },
      timing(),
    ),
  ]);
}
