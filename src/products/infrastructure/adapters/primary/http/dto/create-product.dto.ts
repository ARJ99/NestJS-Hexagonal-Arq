import { IsInt, IsString } from 'class-validator';

/**
 * Shape only: this class says whether the HTTP payload is well-formed.
 * SKU format, name emptiness and the Price Floor are the domain's job.
 * Prices travel as integer cents.
 */
export class CreateProductDto {
  @IsString()
  name: string;

  @IsString()
  sku: string;

  @IsInt()
  costPriceCents: number;

  @IsInt()
  salePriceCents: number;
}
