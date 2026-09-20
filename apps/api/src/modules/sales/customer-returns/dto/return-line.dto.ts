import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsUUID, Min } from 'class-validator';
import { EmptyToUndefined } from '../../../../common/transformers';

export class ReturnLineInputDto {
  @ApiProperty({ description: 'The sales_order_lines.id being returned against' })
  @IsUUID()
  salesOrderLineId!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0.001)
  quantity!: number;

  @ApiPropertyOptional({ description: 'Defaults to the return header warehouse if omitted' })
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
