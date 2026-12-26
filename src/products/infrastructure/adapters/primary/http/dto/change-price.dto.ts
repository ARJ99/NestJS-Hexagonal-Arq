import { IsString, Matches } from 'class-validator';
import { DOLLARS_DTO_PATTERN } from './create-product.dto.js';

export class ChangePriceDto {
  @IsString()
  @Matches(DOLLARS_DTO_PATTERN)
  newPrice: string;
}
