import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CityResponseDto } from '../dto/city.dto';

@Injectable()
export class CitiesService {
  constructor(private readonly prisma: PrismaService) {}

  async listByCountry(countryCode: string): Promise<CityResponseDto[]> {
    const cities = await this.prisma.city.findMany({
      where: {
        country: { code: countryCode.toUpperCase() },
        isActive: true,
      },
      include: { country: true },
      orderBy: { code: 'asc' },
    });
    return cities.map((c) => this.toDto(c));
  }

  async findById(id: string): Promise<CityResponseDto | null> {
    const city = await this.prisma.city.findUnique({
      where: { id },
      include: { country: true },
    });
    if (!city || !city.isActive) return null;
    return this.toDto(city);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private toDto(c: any): CityResponseDto {
    return {
      id: c.id,
      code: c.code,
      nameEn: c.nameEn,
      nameAr: c.nameAr,
      countryCode: c.country.code,
      centerLat: Number(c.centerLat),
      centerLng: Number(c.centerLng),
      isActive: c.isActive,
    };
  }
}
