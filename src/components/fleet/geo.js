/* [lat, lng] for a fleet row, or null when it has no usable location. */
export function vehiclePoint(v) {
  if (v?.latitude == null || v?.longitude == null) return null;
  const lat = Number(v.latitude), lng = Number(v.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return [lat, lng];
}
