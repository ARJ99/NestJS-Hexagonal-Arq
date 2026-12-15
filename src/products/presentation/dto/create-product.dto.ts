import { IsNumber, IsString } from 'class-validator';

/**
 * Shape only: this class says whether the HTTP payload is well-formed.
 * Whether the prices make sense is the domain's job (Price Floor).
 */
export class CreateProductDto {
  @IsString()
  name: string;

  @IsNumber()
  costPrice: number;

  @IsNumber()
  salePrice: number;
}
