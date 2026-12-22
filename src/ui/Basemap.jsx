import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

// MapLibre finds its worker next to its own module file, which a bundle
// doesn't have; point it at the worker Vite emits as an asset.
setWorkerUrl(workerUrl);

/* The map basemap: OpenFreeMap vector tiles (free, no API key, the same
   provider as the ERDE dashboard) rendered by MapLibre GL inside Leaflet, so
   markers, popups and polylines stay plain Leaflet. Override the style with
   VITE_MAP_STYLE_URL. */
const STYLE_URL = import.meta.env.VITE_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/dark';
const ATTRIBUTION = '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export default function Basemap() {
  const map = useMap();
  useEffect(() => {
    // The plugin reports attributionControl.customAttribution to Leaflet's
    // attribution control (it ignores the plain `attribution` option).
    const layer = maplibreGL({ style: STYLE_URL, attribution: ATTRIBUTION, attributionControl: { customAttribution: ATTRIBUTION } });
    layer.addTo(map);
    // Drop the "Leaflet" prefix; the data credit itself stays (OpenStreetMap's
    // licence requires it) but collapses to a small © badge, see ui.css.
    map.attributionControl?.setPrefix(false);
    return () => { layer.remove(); };
  }, [map]);
  return null;
}
