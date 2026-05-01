# Geography Module

Manages countries, cities, and delivery zones for the Delivary platform. Uses PostGIS for spatial queries.

## Endpoints

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| GET | `/geography/countries` | List active countries | Public |
| GET | `/geography/countries/:code/cities` | List cities in a country | Public |
| GET | `/geography/zones/check?lat=&lng=` | Point-in-zone lookup | Public |
| POST | `/admin/zones` | Create delivery zone | Super-admin |
| PUT | `/admin/zones/:id` | Update delivery zone | Super-admin |
| DELETE | `/admin/zones/:id` | Delete delivery zone | Super-admin |
| GET | `/admin/zones/cities/:cityId` | List zones by city | Super-admin |

## Data Model

- **Country**: ISO 3166-1 alpha-2 code, en+ar names, currency (ISO 4217), VAT %, phone prefix.
- **City**: Code unique within country (e.g., `CAI`, `RUH`, `DXB`), center lat/lng.
- **DeliveryZone**: Code unique within city, GeoJSON polygon stored as PostGIS `geometry(Polygon, 4326)`, base delivery fee, min order value, surge multiplier.

Cities and DeliveryZones are platform-global (not tenant-scoped) — tenants subscribe to operate in any country/city.

## Coordinate System

All coordinates use **WGS84 (SRID 4326)**, the standard GPS coordinate system. GeoJSON polygons follow the [GeoJSON spec](https://geojson.org/) — coordinates are `[lng, lat]` (longitude first, then latitude).

## Caching Strategy

`/geography/zones/check` results are cached in Redis bucketed by **geohash precision-7** (~150m × 150m cells) for **10 minutes**. Cache is invalidated coarsely on any zone CRUD operation (SCAN + DEL across the `geo:zone:*` key prefix).

## PostGIS Functions Used

- `ST_GeomFromGeoJSON` — Parse GeoJSON polygon to geometry
- `ST_SetSRID` — Set spatial reference to 4326
- `ST_Contains` — Point-in-polygon test (excludes boundary)
- `ST_AsGeoJSON` — Serialize geometry back to GeoJSON for API responses
- `ST_MakePoint` — Build a point geometry from (x=lng, y=lat)

A GIST index `delivery_zones_polygon_gist_idx` accelerates spatial lookups.

## GeoJSON Polygon Format

```json
{
  "type": "Polygon",
  "coordinates": [
    [
      [31.2, 30.0],
      [31.4, 30.0],
      [31.4, 30.2],
      [31.2, 30.2],
      [31.2, 30.0]
    ]
  ]
}
```

The first ring is the exterior boundary; subsequent rings are holes (cutouts). Each ring must close (first point == last point).

## Tests

- Unit: `countries.service.spec.ts`, `cities.service.spec.ts`, `delivery-zones.service.spec.ts`, `geohash.util.spec.ts`
- E2E: `geography-countries.e2e-spec.ts`, `geography-cities.e2e-spec.ts`, `geography-zone-check.e2e-spec.ts`, `geography-postgis-edge.e2e-spec.ts`
- Admin: `admin-zones.e2e-spec.ts`

## Known Limitations

- **Boundary semantics**: `ST_Contains` excludes points on the polygon edge or vertices. Use `ST_Within` if inclusive boundary is needed.
- **Anti-meridian**: Polygons crossing ±180° longitude are not specially handled.
- **Overlapping zones**: When zones overlap, `findContainingZone` returns the first one PostgreSQL picks (effectively non-deterministic). Future task: add zone priority/precedence.
- **MultiPolygon**: Not supported. A delivery area with disconnected pieces requires multiple zones.

## TODO (Phase 2)

- Multi-zone polygon (MultiPolygon support)
- Zone precedence/priority for overlaps
- Zone-level time-of-day pricing
- Surge zones with auto-detection from order density
