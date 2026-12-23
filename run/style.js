// Lugn terrängkarta med orienteringskartans tydlighet. Data: OpenFreeMap / OpenMapTiles / OpenStreetMap, höjder från AWS Terrain Tiles
const ACC = '#ff4a1c';
const LEDER = { vandring: '#17724a', motion: '#2159d6', mtb: '#6b665e' };
const MILJO = [['Vandringsled', LEDER.vandring, 1], ['Motionsspår', LEDER.motion, 1], ['Mtb-spår', LEDER.mtb, 1], ['Skog', '#cbdfbd'], ['Åker', '#f6e7b4'], ['Park och gräs', '#e4edcf'], ['Våtmark', 'vat'], ['Strand', '#f7eed3'], ['Vatten', '#b4d9ea'], ['Bebyggelse', '#efebe4'], ['Stig och grusväg', 'stig'], ['Höjdkurva, 5 meter', 'hojd']];
const RANDER = (() => { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.fillStyle = '#8cc3da'; x.fillRect(0, 4, 16, 2); x.fillRect(0, 12, 16, 2); return x.getImageData(0, 0, 16, 16) })();
const KARTA = (() => {
  const src = 'openmaptiles', name = ['coalesce', ['get', 'name:sv'], ['get', 'name']], cls = (...c) => ['in', ['get', 'class'], ['literal', c]], w = (...p) => ['interpolate', ['exponential', 1.5], ['zoom'], ...p];
  const fill = (id, layer, color, filter, minzoom = 0) => ({ id, type: 'fill', source: src, 'source-layer': layer, minzoom, ...(filter && { filter }), paint: color === 'vat' ? { 'fill-pattern': 'vat' } : { 'fill-color': color } });
  const line = (id, layer, color, width, filter, dash, minzoom = 0) => ({ id, type: 'line', source: src, 'source-layer': layer, minzoom, ...(filter && { filter }), layout: { 'line-cap': dash ? 'butt' : 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width, ...(dash && { 'line-dasharray': dash }) } });
  const text = (id, layer, size, color, filter, extra = {}, minzoom = 0) => ({ id, type: 'symbol', source: src, 'source-layer': layer, minzoom, ...(filter && { filter }), layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 8, ...extra }, paint: { 'text-color': color, 'text-halo-color': '#f8f6f0', 'text-halo-width': 1.6 } });
  const M = Object.fromEntries(MILJO.map(x => x.slice(0, 2))), big = cls('motorway', 'trunk', 'primary'), mid = cls('secondary', 'tertiary'), small = cls('minor', 'service'), paved = ['==', ['get', 'surface'], 'paved'], blue = '#3f86a3', black = '#33312e', street = '#fff', grus = '#94602f';
  return { version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: { [src]: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } }, layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#f8f6f0' } },
    fill('bebyggt', 'landuse', M['Bebyggelse'], cls('residential', 'suburb', 'neighbourhood', 'commercial', 'retail', 'school', 'university', 'hospital')), fill('industri', 'landuse', '#e6e1d9', cls('industrial', 'railway', 'garages', 'quarry')),
    fill('aker', 'landcover', M['Åker'], cls('farmland')), fill('gras', 'landcover', M['Park och gräs'], cls('grass')),
    fill('skog', 'landcover', M['Skog'], cls('wood')), fill('sand', 'landcover', M['Strand'], cls('sand')), fill('berg', 'landcover', '#dedad2', cls('rock')),
    fill('plan', 'landuse', '#d9e8bd', cls('pitch', 'track', 'stadium', 'playground')), line('planK', 'landuse', '#b9cc98', .7, cls('pitch', 'track', 'stadium'), null, 14), fill('kyrkogard', 'landuse', '#dbe5c8', cls('cemetery')),
    fill('vatmark', 'landcover', 'vat', cls('wetland')),
    fill('vatten', 'water', M['Vatten']), line('strandlinje', 'water', '#7fb6cc', w(10, .3, 15, 1)), line('back', 'waterway', '#8cc3da', w(10, .7, 16, 3)),
    line('jarnvag', 'transportation', '#a9a49c', w(10, .8, 16, 3), cls('rail'), [5, 2]),
    line('litenK', 'transportation', '#d3ccc0', w(12, .9, 14, 3.4, 17, 12.5), small, null, 12), line('midK', 'transportation', '#c7bfb1', w(9, 1.2, 14, 7, 17, 18), mid), line('storK', 'transportation', '#bdb3a3', w(8, 1.8, 14, 9, 17, 22), big),
    line('liten', 'transportation', street, w(12, .3, 14, 2.2, 17, 11), small, null, 12), line('mid', 'transportation', '#fff', w(9, .5, 14, 5, 17, 15.5), mid), line('stor', 'transportation', '#fdf3dc', w(8, 1, 14, 6.8, 17, 19), big),
    line('gangK', 'transportation', '#cfc7b9', w(12, .6, 14, 2.2, 17, 5.6), ['all', cls('path'), paved], null, 12.5), line('gang', 'transportation', '#fff', w(12, .3, 14, 1.3, 17, 4.4), ['all', cls('path'), paved], null, 12.5),
    line('grusvag', 'transportation', grus, w(11, .7, 14, 1.7, 17, 3.4), cls('track'), null, 11), line('stig', 'transportation', grus, w(12, .6, 14, 1.3, 17, 2.8), ['all', cls('path'), ['!', paved]], [2.6, 1.3], 12),
    fill('hus', 'building', '#ddd6ca', null, 13.5),
    text('gatunamn', 'transportation_name', 13, '#5a5650', null, { 'symbol-placement': 'line' }, 13.8),
    text('vattennamn', 'water_name', 14, blue, ['==', ['geometry-type'], 'Point']),
    text('platser', 'poi', 13, '#55743f', cls('park', 'castle', 'beach', 'golf', 'campsite', 'drinking_water', 'toilets', 'harbor', 'stadium', 'museum', 'attraction', 'garden'), { 'text-padding': 14 }, 13.8),
    text('omraden', 'place', 14, black, cls('suburb', 'neighbourhood', 'quarter', 'hamlet', 'village', 'island', 'isolated_dwelling'), {}, 11), text('orter', 'place', 17, black, cls('city', 'town'), { 'text-font': ['Noto Sans Bold'] }, 5),
  ] };
})();
// Höjdkurvor räknas ut på telefonen. Går det inte att hämta höjderna fungerar kartan ändå.
function hojdkurvor(map) {
  if (!self.mlcontour) return;
  const d = new mlcontour.DemSource({ url: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', encoding: 'terrarium', maxzoom: 12, worker: true }); d.setupMaplibre(maplibregl);
  map.addSource('hojd', { type: 'vector', maxzoom: 15, attribution: 'Höjder: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>', tiles: [d.contourProtocolUrl({ thresholds: { 11: [10, 50], 13: [5, 25] }, elevationKey: 'm', levelKey: 'n', contourLayer: 'k', overzoom: 1 })] });
  map.addLayer({ id: 'hojd', type: 'line', source: 'hojd', 'source-layer': 'k', filter: ['>', ['get', 'm'], 0], minzoom: 11.5, layout: { 'line-join': 'round' }, paint: { 'line-color': '#b98a5e', 'line-opacity': .6, 'line-width': ['match', ['get', 'n'], 1, 1.4, .7] } }, 'vatten');
}
