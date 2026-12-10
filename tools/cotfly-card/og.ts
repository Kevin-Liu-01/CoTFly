/**
 * CoTFly share image (dev only; never built or deployed): composes public/og.jpg, 1200 x 630, from a real render of the
 * card scene (tools/cotfly-card/index.html): the helmeted fruit fly riding a modern Claude of Tanks tank, head-on, in a
 * ring of tanks crewed by the other flies. Copy is the CoTFly mark and name only.
 *
 *   npx vite --host 127.0.0.1 --port 5193, then open /tools/cotfly-card/og.html
 *   size=github        1280 x 640, GitHub's social-preview size, instead of 1200 x 630
 *   any other param    passes through to the card scene (dist, el, az, heroYaw, hero, around, flies, ...)
 * window.__OG_READY turns true when the composite is drawn; window.__OG_JPEG() returns a JPEG data URL.
 */
import { fontFaceCss } from '../../src/ui/typeFaces.ts';
import markUrl from '../../docs/brand/cotfly/mark.svg?url';

declare global {
  interface Window {
    __OG_READY?: boolean;
    __OG_JPEG?: () => string;
  }
}

const query = new URLSearchParams(location.search);
const [W, H] = query.get('size') === 'github' ? [1280, 640] : [1200, 630];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

// The card scene renders a frame 1520/1200 as wide as the card, centred on the hero; keeping its left W puts the hero
// right of centre, beside the name.
const frameW = Math.round((W * 1520) / 1200);
const sceneQuery = new URLSearchParams({ dist: '11.5', el: '11', az: '-34', heroYaw: '-35' });
for (const [k, v] of query) if (k !== 'size') sceneQuery.set(k, v);
sceneQuery.set('w', String(frameW));
sceneQuery.set('h', String(H));
sceneQuery.set('dpr', '2');
const frameEl = document.createElement('iframe');
Object.assign(frameEl.style, { position: 'fixed', left: '0', top: '0', width: `${frameW}px`, height: `${H}px`, border: '0', opacity: '0' });
frameEl.src = `./index.html?${sceneQuery}`;
document.body.append(frameEl);

const style = document.createElement('style');
style.textContent = fontFaceCss(['ui']);
document.head.append(style);
await document.fonts.load("700 120px 'Cot UI'");
const mark = await load(markUrl);
const card = frameEl.contentWindow as Window & { __CARD_READY?: boolean; __CARD_PNG?: () => string };
for (let i = 0; i < 480 && !card.__CARD_READY; i++) await wait(250);
const shot = await load(card.__CARD_PNG!());

const og = document.getElementById('og') as HTMLCanvasElement;
og.width = W;
og.height = H;
og.style.width = `${W}px`;
og.style.height = `${H}px`;
const c = og.getContext('2d')!;
c.imageSmoothingQuality = 'high';
c.filter = 'brightness(1.05) contrast(1.05)';
c.drawImage(shot, 0, 0, shot.width * (W / frameW), shot.height, 0, 0, W, H);
c.filter = 'none';

// A left-to-right shade so the name reads over the render, and a soft vignette round the hero.
const shade = c.createLinearGradient(0, 0, W * 0.48, 0);
shade.addColorStop(0, 'rgba(8,13,10,.92)');
shade.addColorStop(0.55, 'rgba(8,13,10,.66)');
shade.addColorStop(1, 'rgba(8,13,10,0)');
c.fillStyle = shade;
c.fillRect(0, 0, W, H);
const vignette = c.createRadialGradient(W * 0.62, H * 0.45, H * 0.35, W * 0.62, H * 0.45, W * 0.75);
vignette.addColorStop(0, 'rgba(0,0,0,0)');
vignette.addColorStop(1, 'rgba(0,0,0,.42)');
c.fillStyle = vignette;
c.fillRect(0, 0, W, H);

// The mark over the name.
const markSize = 140, fontSize = 112, x = 60, y = Math.round(H / 2 - 165);
c.shadowColor = 'rgba(0,0,0,.6)';
c.shadowBlur = 18;
c.drawImage(mark, x + 4, y, markSize, markSize);
c.shadowBlur = 0;
c.font = `700 ${fontSize}px 'Cot UI'`;
c.textBaseline = 'alphabetic';
c.fillStyle = '#ebe6cf';
c.fillText('CoTFly', x, y + markSize + fontSize * 1.08);

window.__OG_JPEG = () => og.toDataURL('image/jpeg', 0.9);
window.__OG_READY = true;
