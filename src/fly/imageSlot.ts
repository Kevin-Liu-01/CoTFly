// A preview image in a box whose size the CSS fixes. The slot's data-state drives a quiet placeholder while it
// loads; on an error it tries each fallback in turn, then shows an empty frame instead of a broken image.
// The markup ships alt="" with the accessible name in data-alt, and the name moves into alt only once an image has
// decoded: a browser paints a non-empty alt as text (and an icon on error) whenever the image is not drawn.
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export function showImage(img: HTMLImageElement, sources: readonly (string | undefined)[]) {
  const chain = sources.filter((source): source is string => !!source);
  const key = chain.join(' ');
  if (img.dataset.chain === key) return;
  img.dataset.chain = key;
  let index = 0;
  const current = () => img.dataset.chain === key;
  img.onload = () => {
    if (!current()) return;
    const ready = index < chain.length;
    img.dataset.state = ready ? 'ready' : 'missing';
    if (ready) img.alt = img.dataset.alt ?? '';
  };
  img.onerror = () => {
    if (!current()) return;
    index += 1;
    img.src = index < chain.length ? chain[index] : EMPTY;
  };
  img.alt = '';
  img.dataset.state = 'loading';
  img.src = chain[0] ?? EMPTY;
}
