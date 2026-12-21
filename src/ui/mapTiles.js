/* One place for the map basemap. CARTO's dark tiles now need an API key
   (they render "API KEY REQUIRED"), so the default is Esri's Dark Gray Canvas.
   Override with VITE_MAP_TILE_URL / VITE_MAP_TILE_ATTRIBUTION. */
export const TILE_URL = import.meta.env.VITE_MAP_TILE_URL
  || 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';
export const TILE_ATTRIBUTION = import.meta.env.VITE_MAP_TILE_ATTRIBUTION
  || 'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors';
