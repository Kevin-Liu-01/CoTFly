// A preview image inside a `.slot` whose size the CSS fixes, so an image never moves the layout. The slot's
// data-state (loading, ready, missing) drives the instrument placeholder in style.css: a dim ghost of the vehicle or a
// map grid with one shared sweep while it loads, a short crossfade when it is ready, and a NO SIGNAL plate when every
// source has failed. The placeholder waits 100 ms before it shows, and an image that decodes inside that window skips
// the fade too (data-instant), so a cached image never flashes a placeholder.
// The markup ships alt="" with the accessible name in data-alt, and the name moves into alt only once an image has
// decoded: a browser paints a non-empty alt as text (and an icon on error) whenever the image is not drawn.
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const INSTANT_MS = 100;

/** Shows the first source that loads; `ghost` is the vehicle's silhouette, used as the placeholder once it loads. */
export function showImage(img: HTMLImageElement, sources: readonly (string | undefined)[], ghost?: string) {
  const slot = img.parentElement as HTMLElement;
  const chain = sources.filter((source): source is string => !!source);
  const key = chain.join(' ');
  if (img.dataset.chain === key) return;
  img.dataset.chain = key;
  let index = 0;
  const started = performance.now();
  const current = () => img.dataset.chain === key;
  img.onload = () => {
    if (!current()) return;
    const ready = index < chain.length;
    slot.toggleAttribute('data-instant', performance.now() - started < INSTANT_MS);
    slot.dataset.state = ready ? 'ready' : 'missing';
    if (ready) img.alt = img.dataset.alt ?? '';
  };
  img.onerror = () => {
    if (!current()) return;
    index += 1;
    img.src = index < chain.length ? chain[index] : EMPTY;
  };
  // Until the vehicle's own silhouette has loaded, the ghost is the generic hull the CSS supplies.
  slot.style.removeProperty('--ghost');
  if (ghost) {
    const probe = new Image();
    probe.onload = () => { if (current()) slot.style.setProperty('--ghost', `url("${ghost}")`); };
    probe.src = ghost;
  }
  img.alt = '';
  slot.removeAttribute('data-instant');
  slot.dataset.state = 'loading';
  img.src = chain[0] ?? EMPTY;
}
