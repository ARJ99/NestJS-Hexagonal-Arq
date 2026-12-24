import { IsInt, IsString } from 'class-validator';

export class AddOrderLineDto {
  @IsString()
  productId: string;

  @IsInt()
  quantity: number;
}
