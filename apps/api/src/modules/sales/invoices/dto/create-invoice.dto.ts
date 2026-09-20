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
import { InvoiceLineInputDto } from './invoice-line.dto';
import { EmptyToUndefined } from '../../../../common/transformers';

export class CreateSalesInvoiceDto {
  @ApiPropertyOptional({ description: 'Sales order this invoice bills against, if any' })
  @EmptyToUndefined()
  @IsUUID()
  @IsOptional()
  salesOrderId?: string;

  @ApiPropertyOptional({ description: 'Delivery this invoice corresponds to, if any' })
  @EmptyToUndefined()
  @IsUUID()
  @IsOptional()
  salesDeliveryId?: string;

  @ApiPropertyOptional({ description: 'Required if salesOrderId is not provided' })
  @EmptyToUndefined()
  @IsUUID()
  @IsOptional()
  customerId?: string;

  @ApiProperty()
  @IsDateString()
  invoiceDate!: string;

  @ApiPropertyOptional()
  @EmptyToUndefined()
  @IsDateString()
  @IsOptional()
  dueDate?: string;

  @ApiPropertyOptional({ default: 'KES' })
  @IsString()
  @IsOptional()
  currency?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiProperty({ type: [InvoiceLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineInputDto)
  lines!: InvoiceLineInputDto[];
}
