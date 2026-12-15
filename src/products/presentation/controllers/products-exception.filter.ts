import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { PriceFloorViolationError } from '../../domain/errors/price-floor-violation.error.js';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error.js';

/**
 * The translation layer between domain language and HTTP language.
 * The domain says "this product does not exist"; this filter says 404.
 * The domain says "sale price below cost price"; this filter says 422.
 */
@Catch(ProductNotFoundError, PriceFloorViolationError)
export class ProductsExceptionFilter implements ExceptionFilter {
  catch(
    exception: ProductNotFoundError | PriceFloorViolationError,
    host: ArgumentsHost,
  ): void {
    const response = host.switchToHttp().getResponse<Response>();

    const status =
      exception instanceof ProductNotFoundError
        ? HttpStatus.NOT_FOUND
        : HttpStatus.UNPROCESSABLE_ENTITY;

    response.status(status).json({
      statusCode: status,
      error: exception.name,
      message: exception.message,
    });
  }
}
