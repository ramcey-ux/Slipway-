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
import { ReturnLineInputDto } from './return-line.dto';
import { EmptyToUndefined } from '../../../../common/transformers';

export class CreateCustomerReturnDto {
  @ApiProperty()
  @IsUUID()
  salesOrderId!: string;

  @ApiPropertyOptional()
  @EmptyToUndefined()
  @IsUUID()
  @IsOptional()
  salesDeliveryId?: string;

  @ApiProperty()
  @IsDateString()
  returnDate!: string;

  @ApiProperty({ description: 'Warehouse the returned goods are received back into' })
  @IsUUID()
  warehouseId!: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  reason?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiProperty({ type: [ReturnLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReturnLineInputDto)
  lines!: ReturnLineInputDto[];
}
