import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { createId } from '@paralleldrive/cuid2';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  CreateZoneDto,
  UpdateZoneDto,
  ZoneResponseDto,
  GeoJsonPolygonDto,
} from '../dto/zone.dto';

@Injectable()
export class DeliveryZonesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a delivery zone. Polygon is GeoJSON; converted to PostGIS geometry via ST_GeomFromGeoJSON.
   */
  async create(dto: CreateZoneDto): Promise<ZoneResponseDto> {
    this.validatePolygon(dto.polygon);

    const city = await this.prisma.city.findUnique({
      where: { id: dto.cityId },
      include: { country: true },
    });
    if (!city) throw new NotFoundException(`City ${dto.cityId} not found`);

    const id = createId();
    const polygonJson = JSON.stringify(dto.polygon);
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO delivery_zones (
         id, "cityId", code, "nameEn", "nameAr", status,
         "baseDeliveryFee", "minOrderValue", "surgeMultiplier",
         polygon, "createdAt", "updatedAt"
       ) VALUES (
         $1, $2, $3, $4, $5, $6::"ZoneStatus",
         $7, $8, $9,
         ST_SetSRID(ST_GeomFromGeoJSON($10), 4326), now(), now()
       )`,
      id,
      dto.cityId,
      dto.code,
      dto.nameEn,
      dto.nameAr,
      dto.status ?? 'ACTIVE',
      dto.baseDeliveryFee,
      dto.minOrderValue ?? 0,
      dto.surgeMultiplier ?? 1.0,
      polygonJson,
    );
    return this.findById(id);
  }

  async update(id: string, dto: UpdateZoneDto): Promise<ZoneResponseDto> {
    const existing = await this.prisma.deliveryZone.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Zone ${id} not found`);

    if (dto.polygon) this.validatePolygon(dto.polygon);

    const sets: string[] = [];
    const params: unknown[] = [];
    let p = 1;

    if (dto.nameEn !== undefined) {
      sets.push(`"nameEn" = $${p++}`);
      params.push(dto.nameEn);
    }
    if (dto.nameAr !== undefined) {
      sets.push(`"nameAr" = $${p++}`);
      params.push(dto.nameAr);
    }
    if (dto.status !== undefined) {
      sets.push(`status = $${p++}::"ZoneStatus"`);
      params.push(dto.status);
    }
    if (dto.baseDeliveryFee !== undefined) {
      sets.push(`"baseDeliveryFee" = $${p++}`);
      params.push(dto.baseDeliveryFee);
    }
    if (dto.minOrderValue !== undefined) {
      sets.push(`"minOrderValue" = $${p++}`);
      params.push(dto.minOrderValue);
    }
    if (dto.surgeMultiplier !== undefined) {
      sets.push(`"surgeMultiplier" = $${p++}`);
      params.push(dto.surgeMultiplier);
    }
    if (dto.polygon !== undefined) {
      sets.push(`polygon = ST_SetSRID(ST_GeomFromGeoJSON($${p++}), 4326)`);
      params.push(JSON.stringify(dto.polygon));
    }
    sets.push(`"updatedAt" = now()`);

    if (sets.length > 1) {
      await this.prisma.$executeRawUnsafe(
        `UPDATE delivery_zones SET ${sets.join(', ')} WHERE id = $${p}`,
        ...params,
        id,
      );
    }
    return this.findById(id);
  }

  async findById(id: string): Promise<ZoneResponseDto> {
    const rows = await this.prisma.$queryRawUnsafe<ZoneRow[]>(
      `SELECT z.id, z."cityId", z.code, z."nameEn", z."nameAr", z.status,
              z."baseDeliveryFee", z."minOrderValue", z."surgeMultiplier",
              ST_AsGeoJSON(z.polygon) AS polygon_geojson,
              z."createdAt",
              c.code AS "cityCode", co.code AS "countryCode"
       FROM delivery_zones z
       JOIN cities c ON z."cityId" = c.id
       JOIN countries co ON c."countryId" = co.id
       WHERE z.id = $1`,
      id,
    );
    if (rows.length === 0) throw new NotFoundException(`Zone ${id} not found`);
    return this.rowToDto(rows[0]);
  }

  async listByCity(cityId: string): Promise<ZoneResponseDto[]> {
    const rows = await this.prisma.$queryRawUnsafe<ZoneRow[]>(
      `SELECT z.id, z."cityId", z.code, z."nameEn", z."nameAr", z.status,
              z."baseDeliveryFee", z."minOrderValue", z."surgeMultiplier",
              ST_AsGeoJSON(z.polygon) AS polygon_geojson,
              z."createdAt",
              c.code AS "cityCode", co.code AS "countryCode"
       FROM delivery_zones z
       JOIN cities c ON z."cityId" = c.id
       JOIN countries co ON c."countryId" = co.id
       WHERE z."cityId" = $1 AND z.status = 'ACTIVE'
       ORDER BY z.code ASC`,
      cityId,
    );
    return rows.map((r) => this.rowToDto(r));
  }

  async delete(id: string): Promise<void> {
    const existing = await this.prisma.deliveryZone.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Zone ${id} not found`);
    await this.prisma.deliveryZone.delete({ where: { id } });
  }

  /**
   * Find which zone (if any) contains the given point.
   * Returns null if no active zone matches.
   */
  async findContainingZone(lat: number, lng: number): Promise<ZoneResponseDto | null> {
    const rows = await this.prisma.$queryRawUnsafe<ZoneRow[]>(
      `SELECT z.id, z."cityId", z.code, z."nameEn", z."nameAr", z.status,
              z."baseDeliveryFee", z."minOrderValue", z."surgeMultiplier",
              ST_AsGeoJSON(z.polygon) AS polygon_geojson,
              z."createdAt",
              c.code AS "cityCode", co.code AS "countryCode"
       FROM delivery_zones z
       JOIN cities c ON z."cityId" = c.id
       JOIN countries co ON c."countryId" = co.id
       WHERE z.status = 'ACTIVE'
       AND ST_Contains(z.polygon, ST_SetSRID(ST_MakePoint($1, $2), 4326))
       LIMIT 1`,
      lng,
      lat,
    );
    return rows.length > 0 ? this.rowToDto(rows[0]) : null;
  }

  validatePolygon(p: GeoJsonPolygonDto) {
    if (p.type !== 'Polygon') {
      throw new BadRequestException('Polygon type must be "Polygon"');
    }
    if (!Array.isArray(p.coordinates) || p.coordinates.length === 0) {
      throw new BadRequestException('Polygon must have at least one ring');
    }
    for (const ring of p.coordinates) {
      if (!Array.isArray(ring) || ring.length < 4) {
        throw new BadRequestException('Polygon ring must have at least 4 points (closed)');
      }
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (!Array.isArray(first) || !Array.isArray(last)) {
        throw new BadRequestException('Polygon ring points must be arrays');
      }
      if (first[0] !== last[0] || first[1] !== last[1]) {
        throw new BadRequestException('Polygon ring must be closed (first point == last point)');
      }
      for (const pt of ring) {
        if (!Array.isArray(pt) || pt.length !== 2) {
          throw new BadRequestException('Polygon point must be [lng, lat]');
        }
        const [lng, lat] = pt;
        if (typeof lng !== 'number' || typeof lat !== 'number') {
          throw new BadRequestException('Polygon point coordinates must be numbers');
        }
        if (lng < -180 || lng > 180) throw new BadRequestException(`Invalid lng: ${lng}`);
        if (lat < -90 || lat > 90) throw new BadRequestException(`Invalid lat: ${lat}`);
      }
    }
  }

  private rowToDto(row: ZoneRow): ZoneResponseDto {
    return {
      id: row.id,
      cityId: row.cityId,
      cityCode: row.cityCode,
      countryCode: row.countryCode,
      code: row.code,
      nameEn: row.nameEn,
      nameAr: row.nameAr,
      status: row.status,
      baseDeliveryFee: Number(row.baseDeliveryFee),
      minOrderValue: Number(row.minOrderValue),
      surgeMultiplier: Number(row.surgeMultiplier),
      polygon: JSON.parse(row.polygon_geojson) as GeoJsonPolygonDto,
      createdAt:
        row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    };
  }
}

interface ZoneRow {
  id: string;
  cityId: string;
  cityCode: string;
  countryCode: string;
  code: string;
  nameEn: string;
  nameAr: string;
  status: 'ACTIVE' | 'INACTIVE';
  baseDeliveryFee: string | number;
  minOrderValue: string | number;
  surgeMultiplier: string | number;
  polygon_geojson: string;
  createdAt: Date | string;
}
