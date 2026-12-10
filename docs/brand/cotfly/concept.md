# CoTFly mark

The mark is the console's own pilot: the `fruit` fly from `src/fly/flyModel.ts`, seen front on, in its olive CVC tanker helmet with the gold badge. Its colours are the model's material colours. Nothing in it comes from an image model or another brand.

## Construction

The canvas is 64 by 64 units, and the drawing sits 3 units above centre so the chin strap clears the bottom edge. `mark-construction.svg` shows every primitive.

| Part | Primitive | Model source |
| --- | --- | --- |
| Compound eyes | Ellipses at x 17 and 47, y 41, radii 11 by 14 | Eye centres at x ±0.243 and radii 0.18 by 0.235, at 60 units per model unit |
| Eye shading | The lit lens is the eye raised 1.5 units and shrunk to 10.2 by 12.8, clipped to the eye | Flat-shaded facets, darker below |
| Ommatidia | A hexagonal lattice of 0.75-unit dots, 3 by 5.2 units | One colour per facet |
| Helmet crown | The upper half of an ellipse at (32, 29), radii 22 by 17 | Crown radii 0.37 by 0.26 |
| Ribs | Meridians at x 24, 32 and 40, which are vertical lines from the front | Ribs at x −0.13, 0 and 0.13 |
| Rim | A 46 by 4 bar at y 27, 1 unit wider than the crown each side | Padded rim at the crown base |
| Badge | A 10 by 5.5 plate with a 6 by 2.3 inset at the brow | Plate 0.12 by 0.07, enlarged for small sizes |
| Earcups | 6 by 14 pills outside the eyes | Earcups at x ±0.355 |
| Face, antennae, proboscis | Ellipses on the centre line | Face, antennae and mouthparts |
| Chin strap and microphone | Quadratic curves; the strap's control point is 26 units below its ends | Strap and boom tubes |

## Optical corrections

- The badge is drawn about 1.4 times its model size so it still reads at 32 px.
- The earcups are moved out past the eyes. On the model they sit behind them and would be hidden from the front.
- The rim overshoots the crown by 1 unit each side so the helmet reads as wider than the eyes below it.

## Sizes

There is one drawing. `mark.svg` is the master, and every other file is that drawing at a different size. At 16 px the helmet, its rim, the two red eyes and the face still read; at 32 px the badge and eye highlights do too. Facets and the strap blur into tone below 64 px, which is intended.

- `public/favicon.svg` is a copy of `mark.svg` on a transparent ground.
- `public/favicon.ico` holds the mark at 16, 32 and 48 px, also transparent.
- `icon-192.png` and `icon-512.png` are the mark at those sizes on a transparent ground, for the manifest.
- `touch-icon.svg` places the mark at 0.8 scale on the light ground `#f2efe4`, because iOS fills transparent icons with black. It is the source for `apple-touch-icon.png` and for `icon-maskable-512.png`, which keeps every part of the mark inside the maskable safe circle.
- The console masthead draws the same mark inline as the `#i-mark` symbol in `index.html`.
