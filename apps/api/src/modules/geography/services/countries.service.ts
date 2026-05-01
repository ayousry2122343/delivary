import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CountryResponseDto } from '../dto/country.dto';

@Injectable()
export class CountriesService {
  constructor(private readonly prisma: PrismaService) {}

  async listActive(): Promise<CountryResponseDto[]> {
    const countries = await this.prisma.country.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
    });
    return countries.map((c) => this.toDto(c));
  }

  async findByCode(code: string): Promise<CountryResponseDto | null> {
    const country = await this.prisma.country.findUnique({
      where: { code: code.toUpperCase() },
    });
    return country && country.isActive ? this.toDto(country) : null;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private toDto(c: any): CountryResponseDto {
    return {
      id: c.id,
      code: c.code,
      nameEn: c.nameEn,
      nameAr: c.nameAr,
      currency: c.currency,
      vatPercent: Number(c.vatPercent),
      phonePrefix: c.phonePrefix,
      isActive: c.isActive,
    };
  }
}
