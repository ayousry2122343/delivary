const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/**
 * Encode (lat, lng) to a geohash string of given precision.
 * Standard geohash algorithm. Precision 7 ≈ 153m × 153m at equator.
 */
export function geohashEncode(lat: number, lng: number, precision = 7): string {
  if (lat < -90 || lat > 90) throw new Error('Invalid latitude');
  if (lng < -180 || lng > 180) throw new Error('Invalid longitude');

  let latRange: [number, number] = [-90, 90];
  let lngRange: [number, number] = [-180, 180];

  let bit = 0;
  let ch = 0;
  let isLng = true;
  let geohash = '';

  while (geohash.length < precision) {
    if (isLng) {
      const mid = (lngRange[0] + lngRange[1]) / 2;
      if (lng >= mid) {
        ch = (ch << 1) | 1;
        lngRange = [mid, lngRange[1]];
      } else {
        ch = ch << 1;
        lngRange = [lngRange[0], mid];
      }
    } else {
      const mid = (latRange[0] + latRange[1]) / 2;
      if (lat >= mid) {
        ch = (ch << 1) | 1;
        latRange = [mid, latRange[1]];
      } else {
        ch = ch << 1;
        latRange = [latRange[0], mid];
      }
    }
    isLng = !isLng;
    bit++;
    if (bit === 5) {
      geohash += BASE32[ch];
      bit = 0;
      ch = 0;
    }
  }

  return geohash;
}
