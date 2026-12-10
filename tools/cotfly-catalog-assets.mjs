// Every image a CoTFly trial catalog item names: the full view (idle, loading and trial cards), the picker thumbnail and
// the tank's silhouette, which stands in when the others fail. tools/cotfly-catalog.mjs checks the list against public/
// and tools/cotfly-entrypoints.mjs checks it against dist/.
export const catalogAssets = (catalog) =>
  [...catalog.tanks, ...catalog.maps].flatMap((item) => [item.image, item.thumb, item.icon].filter(Boolean));
