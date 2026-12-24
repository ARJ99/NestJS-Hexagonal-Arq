import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { InvalidMoneyError } from '../../../../../shared/domain/errors/invalid-money.error.js';
import { InvalidProductNameError } from '../../../../domain/errors/invalid-product-name.error.js';
import { InvalidSkuError } from '../../../../domain/errors/invalid-sku.error.js';
import { PriceFloorViolationError } from '../../../../domain/errors/price-floor-violation.error.js';
import { ProductNotFoundError } from '../../../../domain/errors/product-not-found.error.js';
import { SkuAlreadyExistsError } from '../../../../domain/errors/sku-already-exists.error.js';

type ProductDomainError =
  | ProductNotFoundError
  | SkuAlreadyExistsError
  | PriceFloorViolationError
  | InvalidSkuError
  | InvalidProductNameError
  | InvalidMoneyError;

/**
 * The translation layer between domain language and HTTP language.
 * The domain says "this product does not exist"; this filter says 404.
 * "Duplicate SKU" is a conflict (409); rule violations are 422.
 */
@Catch(
  ProductNotFoundError,
  SkuAlreadyExistsError,
  PriceFloorViolationError,
  InvalidSkuError,
  InvalidProductNameError,
  InvalidMoneyError,
)
export class ProductsExceptionFilter implements ExceptionFilter {
  catch(exception: ProductDomainError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    let status: HttpStatus;
    if (exception instanceof ProductNotFoundError) {
      status = HttpStatus.NOT_FOUND;
    } else if (exception instanceof SkuAlreadyExistsError) {
      status = HttpStatus.CONFLICT;
    } else {
      status = HttpStatus.UNPROCESSABLE_ENTITY;
    }

    response.status(status).json({
      statusCode: status,
      error: exception.name,
      message: exception.message,
    });
  }
}
