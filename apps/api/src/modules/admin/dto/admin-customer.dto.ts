import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class ListCustomersQuery extends PaginationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'BANNED'] })
  @IsOptional()
  @IsString()
  status?: string;
}
