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
import { DeliveryLineInputDto } from './delivery-line.dto';

export class CreateDeliveryDto {
  @ApiProperty()
  @IsUUID()
  salesOrderId!: string;

  @ApiProperty()
  @IsDateString()
  deliveryDate!: string;

  @ApiProperty({ description: 'Default warehouse; individual lines may override' })
  @IsUUID()
  warehouseId!: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiProperty({ type: [DeliveryLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => DeliveryLineInputDto)
  lines!: DeliveryLineInputDto[];
}
