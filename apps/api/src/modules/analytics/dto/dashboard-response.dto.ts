import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TopProductDto {
  @ApiProperty()
  productId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  quantity!: number;

  @ApiProperty()
  revenue!: number;
}

export class DashboardResponseDto {
  @ApiProperty()
  orderCount!: number;

  @ApiProperty()
  revenue!: number;

  @ApiPropertyOptional()
  avgDeliveryMinutes!: number | null;

  @ApiPropertyOptional()
  avgRating!: number | null;

  @ApiProperty()
  activeDrivers!: number;

  @ApiProperty()
  activeCustomers!: number;

  @ApiProperty({ type: [TopProductDto] })
  topProducts!: TopProductDto[];
}

export class DriverDashboardResponseDto {
  @ApiProperty()
  deliveryCount!: number;

  @ApiProperty()
  totalEarnings!: number;

  @ApiPropertyOptional()
  avgRating!: number | null;

  @ApiPropertyOptional()
  avgDeliveryMinutes!: number | null;
}

export class TimeSeriesPointDto {
  @ApiProperty()
  date!: string;

  @ApiProperty()
  orderCount!: number;

  @ApiProperty()
  revenue!: number;

  @ApiPropertyOptional()
  avgDeliveryMinutes!: number | null;

  @ApiPropertyOptional()
  avgRating!: number | null;
}

export class RankingItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  revenue!: number;

  @ApiProperty()
  orderCount!: number;
}
