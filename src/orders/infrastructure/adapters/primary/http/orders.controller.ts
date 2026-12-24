import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseFilters,
} from '@nestjs/common';
import { AddOrderLineUseCase } from '../../../../application/use-case/add-order-line.use-case.js';
import { CancelOrderUseCase } from '../../../../application/use-case/cancel-order.use-case.js';
import { CreateOrderUseCase } from '../../../../application/use-case/create-order.use-case.js';
import { GetOrderUseCase } from '../../../../application/use-case/get-order.use-case.js';
import { ListOrdersUseCase } from '../../../../application/use-case/list-orders.use-case.js';
import { PlaceOrderUseCase } from '../../../../application/use-case/place-order.use-case.js';
import { RemoveOrderLineUseCase } from '../../../../application/use-case/remove-order-line.use-case.js';
import { AddOrderLineDto } from './dto/add-order-line.dto.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { toOrderResponse } from './dto/order.response.js';
import { OrdersExceptionFilter } from './orders-exception.filter.js';

/**
 * Primary adapter for orders. Every route is a thin translation into one
 * use case; the Order aggregate alone decides what state transitions are legal.
 */
@Controller('orders')
@UseFilters(OrdersExceptionFilter)
export class OrdersController {
  constructor(
    private readonly createOrder: CreateOrderUseCase,
    private readonly addOrderLine: AddOrderLineUseCase,
    private readonly removeOrderLine: RemoveOrderLineUseCase,
    private readonly placeOrder: PlaceOrderUseCase,
    private readonly cancelOrder: CancelOrderUseCase,
    private readonly getOrder: GetOrderUseCase,
    private readonly listOrders: ListOrdersUseCase,
  ) {}

  @Post()
  async create(@Body() dto: CreateOrderDto) {
    const order = await this.createOrder.execute({
      customerName: dto.customerName,
    });
    return toOrderResponse(order);
  }

  @Get()
  async list() {
    const orders = await this.listOrders.execute();
    return orders.map(toOrderResponse);
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return toOrderResponse(await this.getOrder.execute(id));
  }

  @Post(':id/lines')
  async addLine(@Param('id') id: string, @Body() dto: AddOrderLineDto) {
    const order = await this.addOrderLine.execute({
      orderId: id,
      productId: dto.productId,
      quantity: dto.quantity,
    });
    return toOrderResponse(order);
  }

  @Delete(':id/lines/:productId')
  async removeLine(
    @Param('id') id: string,
    @Param('productId') productId: string,
  ) {
    const order = await this.removeOrderLine.execute({
      orderId: id,
      productId,
    });
    return toOrderResponse(order);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/place')
  async place(@Param('id') id: string) {
    return toOrderResponse(await this.placeOrder.execute(id));
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/cancel')
  async cancel(@Param('id') id: string) {
    return toOrderResponse(await this.cancelOrder.execute(id));
  }
}
