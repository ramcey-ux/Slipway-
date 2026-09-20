import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsUUID, Min } from 'class-validator';
import { EmptyToUndefined } from '../../../../common/transformers';

export class InvoiceLineInputDto {
  @ApiPropertyOptional({ description: 'For traceability back to the originating sales order line' })
  @EmptyToUndefined()
  @IsUUID()
  @IsOptional()
  salesOrderLineId?: string;

  @ApiProperty()
  @IsUUID()
  itemId!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0.001)
  quantity!: number;

  @ApiPropertyOptional({ description: 'Defaults to the item retail price if omitted' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  unitPrice?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  discountAmount?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  taxRate?: number;
}
