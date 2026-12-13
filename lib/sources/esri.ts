// Esri World Imagery basemap constants and zoom bounds (docs/build/04-sources.md §4.3, G12).

export const ESRI_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

export const ESRI_ATTRIBUTION =
  'Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community';

export const DASHBOARD_ZOOM = {
  min: 12,
  default: 13,
  max: 14,
} as const;

export const PLOT_ZOOM = {
  min: 17,
  default: 17.5,
  max: 18,
} as const;
