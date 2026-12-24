import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { InvalidMoneyError } from '../../../../../shared/domain/errors/invalid-money.error.js';
import { InvalidQuantityError } from '../../../../../shared/domain/errors/invalid-quantity.error.js';
import { ProductNotFoundError } from '../../../../../products/domain/errors/product-not-found.error.js';
import { InvalidCustomerNameError } from '../../../../domain/errors/invalid-customer-name.error.js';
import { InvalidOrderStateError } from '../../../../domain/errors/invalid-order-state.error.js';
import { OrderHasNoLinesError } from '../../../../domain/errors/order-has-no-lines.error.js';
import { OrderNotFoundError } from '../../../../domain/errors/order-not-found.error.js';

type OrderDomainError =
  | OrderNotFoundError
  | ProductNotFoundError
  | InvalidOrderStateError
  | OrderHasNoLinesError
  | InvalidCustomerNameError
  | InvalidQuantityError
  | InvalidMoneyError;

/**
 * Translates the orders module's domain errors into HTTP statuses:
 * missing order or product → 404; illegal state transition → 409;
 * any other rule violation → 422.
 */
@Catch(
  OrderNotFoundError,
  ProductNotFoundError,
  InvalidOrderStateError,
  OrderHasNoLinesError,
  InvalidCustomerNameError,
  InvalidQuantityError,
  InvalidMoneyError,
)
export class OrdersExceptionFilter implements ExceptionFilter {
  catch(exception: OrderDomainError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    let status: HttpStatus;
    if (
      exception instanceof OrderNotFoundError ||
      exception instanceof ProductNotFoundError
    ) {
      status = HttpStatus.NOT_FOUND;
    } else if (exception instanceof InvalidOrderStateError) {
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
