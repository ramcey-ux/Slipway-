import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsUUID, Min } from 'class-validator';
import { EmptyToUndefined } from '../../../../common/transformers';

export class DeliveryLineInputDto {
  @ApiProperty({ description: 'The sales_order_lines.id being (partially) delivered' })
  @IsUUID()
  salesOrderLineId!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0.001)
  quantity!: number;

  @ApiPropertyOptional({ description: 'Defaults to the delivery header warehouse if omitted' })
  @EmptyToUndefined()
  @IsUUID()
  @IsOptional()
  warehouseId?: string;

  @ApiPropertyOptional()
  @EmptyToUndefined()
  @IsUUID()
  @IsOptional()
  locationId?: string;
}
