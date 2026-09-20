import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';

export class CreateItemDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  itemCode!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ default: 'EA' })
  @IsString()
  @IsOptional()
  uom?: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  retailPrice!: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  wholesalePrice!: number;
}
