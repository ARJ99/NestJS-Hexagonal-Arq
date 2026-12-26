import { IsString, Matches } from 'class-validator';

/** Dollars with up to two decimals, e.g. "8", "12.5", "12.50". */
export const DOLLARS_DTO_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * Shape only: this class says whether the HTTP payload is well-formed.
 * SKU format, name emptiness and the Price Floor are the domain's job.
 * Prices travel as dollar strings.
 */
export class CreateProductDto {
  @IsString()
  name: string;

  @IsString()
  sku: string;

  @IsString()
  @Matches(DOLLARS_DTO_PATTERN)
  costPrice: string;

  @IsString()
  @Matches(DOLLARS_DTO_PATTERN)
  salePrice: string;
}
