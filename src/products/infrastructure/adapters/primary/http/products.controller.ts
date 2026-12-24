import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseFilters,
} from '@nestjs/common';
import { ChangePriceUseCase } from '../../../../application/use-case/change-price.use-case.js';
import { CreateProductUseCase } from '../../../../application/use-case/create-product.use-case.js';
import { DeleteProductUseCase } from '../../../../application/use-case/delete-product.use-case.js';
import { GetProductUseCase } from '../../../../application/use-case/get-product.use-case.js';
import { ListProductsUseCase } from '../../../../application/use-case/list-products.use-case.js';
import { ChangePriceDto } from './dto/change-price.dto.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { toProductResponse } from './dto/product.response.js';
import { ProductsExceptionFilter } from './products-exception.filter.js';

/**
 * A thin primary adapter: every method is "translate HTTP into a
 * use-case call". No business rules here — the controller couldn't
 * violate the Price Floor even if it tried, because it has no way to
 * touch a price except through ChangePriceUseCase.
 */
@Controller('products')
@UseFilters(ProductsExceptionFilter)
export class ProductsController {
  constructor(
    private readonly createProduct: CreateProductUseCase,
    private readonly getProduct: GetProductUseCase,
    private readonly listProducts: ListProductsUseCase,
    private readonly changePriceUseCase: ChangePriceUseCase,
    private readonly deleteProduct: DeleteProductUseCase,
  ) {}

  @Post()
  async create(@Body() dto: CreateProductDto) {
    const product = await this.createProduct.execute(dto);
    return toProductResponse(product);
  }

  @Get()
  async list() {
    const products = await this.listProducts.execute();
    return products.map(toProductResponse);
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    const product = await this.getProduct.execute(id);
    return toProductResponse(product);
  }

  @Patch(':id/price')
  async changePrice(@Param('id') id: string, @Body() dto: ChangePriceDto) {
    const product = await this.changePriceUseCase.execute({
      productId: id,
      newPriceCents: dto.newPriceCents,
    });
    return toProductResponse(product);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  async delete(@Param('id') id: string) {
    await this.deleteProduct.execute(id);
  }
}
