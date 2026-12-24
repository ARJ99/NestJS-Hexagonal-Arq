import { IsInt } from 'class-validator';

export class ChangePriceDto {
  @IsInt()
  newPriceCents: number;
}
