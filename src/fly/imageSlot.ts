// A preview image in a box whose size the CSS fixes. The slot's data-state drives a quiet placeholder while it
// loads; on an error it tries each fallback in turn, then shows an empty frame instead of a broken image.
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export function showImage(img: HTMLImageElement, sources: readonly (string | undefined)[]) {
  const chain = sources.filter((source): source is string => !!source);
  const key = chain.join(' ');
  if (img.dataset.chain === key) return;
  img.dataset.chain = key;
  let index = 0;
  const current = () => img.dataset.chain === key;
  img.onload = () => {
    if (current()) img.dataset.state = index < chain.length ? 'ready' : 'missing';
  };
  img.onerror = () => {
    if (!current()) return;
    index += 1;
    img.src = index < chain.length ? chain[index] : EMPTY;
  };
  img.dataset.state = 'loading';
  img.src = chain[0] ?? EMPTY;
}
