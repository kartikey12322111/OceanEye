const EARTH_RADIUS_KM = 6371;

const toRad = (deg: number): number => (deg * Math.PI) / 180;

/**
 * Great-circle distance between two coordinates in kilometres (haversine formula).
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Latitude/longitude deltas (in degrees) that bound a radius in km around a point.
 * Used as a cheap pre-filter before the exact haversine pass. Near the poles the
 * longitude span widens to cover the full range.
 */
export function boundingDeltas(lat: number, radiusKm: number): { latDelta: number; lngDelta: number } {
  const latDelta = radiusKm / 111;
  const cosLat = Math.cos(toRad(lat));
  const lngDelta = cosLat > 0.01 ? radiusKm / (111 * cosLat) : 180;
  return { latDelta, lngDelta };
}
