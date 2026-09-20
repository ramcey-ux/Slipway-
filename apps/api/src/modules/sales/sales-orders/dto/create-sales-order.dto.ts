import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { SalesOrderLineInputDto } from './sales-order-line.dto';
import { EmptyToUndefined } from '../../../../common/transformers';

export class CreateSalesOrderDto {
  @ApiProperty()
  @IsUUID()
  customerId!: string;

  @ApiProperty()
  @IsDateString()
  orderDate!: string;

  @ApiPropertyOptional()
  @EmptyToUndefined()
  @IsDateString()
  @IsOptional()
  requestedDeliveryDate?: string;

  @ApiPropertyOptional()
  @EmptyToUndefined()
  @IsUUID()
  @IsOptional()
  salespersonId?: string;

  @ApiProperty({ description: 'Default warehouse; individual lines may override' })
  @IsUUID()
  warehouseId!: string;

  @ApiPropertyOptional({ default: 'KES' })
  @IsString()
  @IsOptional()
  currency?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  deliveryAddress?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  customerReference?: string;

  @ApiPropertyOptional()
  @EmptyToUndefined()
  @IsUUID()
  @IsOptional()
  quotationId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiProperty({ type: [SalesOrderLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SalesOrderLineInputDto)
  lines!: SalesOrderLineInputDto[];
}
