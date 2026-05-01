-- Spatial index on delivery_zones.polygon for fast point-in-polygon lookups.
CREATE INDEX delivery_zones_polygon_gist_idx ON delivery_zones USING GIST (polygon);
