// Fond de carte vectoriel hors ligne, rendu par MapLibre et piloté par notre caméra.
import * as maplibre from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { tr } from '../core/langue';
import { Projection, type Flat } from '../core/geo';
import type { Region } from '../core/region';
import type { Camera } from './camera';
import { poser } from './satellite';
maplibre.setWorkerUrl(new URL(workerUrl, location.href).href);

export class Basemap {
  private map: maplibre.Map; private last = '';
  constructor(el: HTMLElement, readonly r: Region, readonly pr: Projection) {
    const ll = (p: Flat) => { const o: [number, number][] = []; for (let i = 0; i < p.length; i += 2) o.push(pr.inv(p[i], p[i + 1])); return o; };
    const polys = (a: Flat[][]) => ({ type: 'FeatureCollection' as const, features: a.map((rings) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: rings.map(ll) } })) });
    const lines = (a: Flat[]) => ({ type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'MultiLineString' as const, coordinates: a.map(ll) } }] });
    const src = (data: any) => ({ type: 'geojson' as const, data, maxzoom: 13, tolerance: 0.4 });
    const H = r.half, frame = polys([[[-H * 9, -H * 9, H * 9, -H * 9, H * 9, H * 9, -H * 9, H * 9, -H * 9, -H * 9], [-H, -H, -H, H, H, H, H, -H, -H, -H]]]);
    const w = (a: number, b: number, c: number) => ['interpolate', ['exponential', 1.6], ['zoom'], 8, a, 12, b, 16, c] as any;
    const road = (id: string, casing: string, fill: string, ww: [number, number, number], min = 0) => [
      { id: id + 'c', type: 'line' as const, source: id, minzoom: Math.max(min, 9.5), layout: { 'line-join': 'round' as const, 'line-cap': 'round' as const }, paint: { 'line-color': casing, 'line-width': w(ww[0] * 1.6, ww[1] * 1.45, ww[2] * 1.2) } },
      { id, type: 'line' as const, source: id, minzoom: min, layout: { 'line-join': 'round' as const, 'line-cap': 'round' as const }, paint: { 'line-color': fill, 'line-width': w(...ww) } }];
    this.map = new maplibre.Map({ locale: { 'Map.Title': tr`Carte` },
      container: el, interactive: false, attributionControl: false, fadeDuration: 0, center: [r.lon, r.lat], zoom: 9, maxPitch: 0,
      style: {
        version: 8,
        sources: { forest: src(polys(r.forest)), urban: src(polys(r.urban)), ailleurs: src(polys(r.ailleurs ?? [])), water: src(polys(r.water)), river: src(lines(r.rivers)), local: src(lines(r.roads.local ?? [])), tertiary: src(lines(r.roads.tertiary ?? [])), secondary: src(lines(r.roads.secondary ?? [])), primary: src(lines(r.roads.primary ?? [])), trunk: src(lines(r.roads.trunk ?? [])), motorway: src(lines(r.roads.motorway ?? [])), frame: src(frame) },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#eef0e4' } },
          { id: 'forest', type: 'fill', source: 'forest', paint: { 'fill-color': '#cfdcbd', 'fill-antialias': false } },
          { id: 'urban', type: 'fill', source: 'urban', paint: { 'fill-color': '#e0d9cb', 'fill-antialias': false } },
          { id: 'ailleurs', type: 'fill', source: 'ailleurs', paint: { 'fill-color': '#d9dbd2', 'fill-opacity': 0.86 } },
          { id: 'river', type: 'line', source: 'river', paint: { 'line-color': '#9cc6dc', 'line-width': w(0.5, 1.5, 9) } },
          { id: 'water', type: 'fill', source: 'water', paint: { 'fill-color': '#a5cde1', 'fill-outline-color': '#8fbbd2' } },
          { id: 'local', type: 'line', source: 'local', minzoom: 12, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#f6f3ea', 'line-width': w(0.2, 0.7, 7) } },
          ...road('tertiary', '#d6cfbf', '#fbfaf5', [0.2, 0.9, 9], 11), ...road('secondary', '#d6cfbf', '#fbfaf5', [0.3, 1.2, 10], 10.2), ...road('primary', '#d1c8b4', '#fffdf6', [0.6, 1.9, 13]), ...road('trunk', '#cdbf9f', '#f8eccb', [0.8, 2.3, 15]), ...road('motorway', '#c7a877', '#f3d9a4', [1.1, 2.9, 20]),
          { id: 'frame', type: 'fill', source: 'frame', paint: { 'fill-color': '#d5d8cd', 'fill-opacity': 0.92 } },
        ],
      },
    });
    this.map.once('style.load', () => { this.pret = true; this.suite?.(); this.suite = null; });
  }
  private pret = false; private suite: (() => void) | null = null;
  /** Montre les photos satellite, ou revient à la carte dessinée ; `ko` prévient si elles n'arrivent pas. */
  satellite(oui: boolean, ko: () => void) {
    const m = this.map, f = () => { poser(m, this.r, oui, 'frame', ko); m.setPaintProperty('frame', 'fill-color', oui ? '#232b38' : '#d5d8cd'); m.setPaintProperty('frame', 'fill-opacity', oui ? 0.8 : 0.92); this.last = ''; }; if (this.pret) f(); else this.suite = f; // isStyleLoaded() est faux dès qu'une source charge : ne pas s'y fier
  }
  get ready() { return this.map.loaded(); }
  resize() { this.map.resize(); this.last = ''; }
  sync(c: Camera) {
    const key = `${c.x.toFixed(2)},${c.y.toFixed(2)},${c.k}`; if (key === this.last) return; this.last = key;
    const zoom = Math.log2((c.k * this.pr.c * 40075016.68) / 512); this.map.jumpTo({ center: this.pr.inv(c.x, c.y), zoom }); this.map.redraw();
  }
  /** Recopie le fond de carte. `net` : points par pixel d'écran voulus, 0 pour garder ceux de l'écran. */
  async image(x: CanvasRenderingContext2D, w: number, h: number, net = 0, dx = 0, dy = 0) {
    const m = this.map, d0 = m.getPixelRatio(); if (net) { m.setPixelRatio(net); this.last = ''; for (let i = 0; i < 40 && !m.loaded(); i++) await new Promise((f) => setTimeout(f, 150)); }
    // la toile n'est lisible que pendant le dessin : on recopie à ce moment-là
    await new Promise<void>((f) => { const t = setTimeout(f, 2500); m.once('render', () => { clearTimeout(t); x.drawImage(m.getCanvas(), dx, dy, w, h); f(); }); m.triggerRepaint(); }); if (net) { m.setPixelRatio(d0); this.last = ''; }
  }
  destroy() { this.map.remove(); }
}
