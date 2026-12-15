import { IsNumber } from 'class-validator';

export class ChangePriceDto {
  @IsNumber()
  newPrice: number;
}
