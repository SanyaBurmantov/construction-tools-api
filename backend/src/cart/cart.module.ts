import { Module } from '@nestjs/common';
import { ProductsModule } from '../products/products.module';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';
import { ServerCartService } from './server-cart.service';
import { ListMatchService } from './list-match.service';
import { CartCleanupCron } from './cart-cleanup.cron';

@Module({
  imports: [ProductsModule],
  controllers: [CartController],
  providers: [
    CartService,
    ServerCartService,
    ListMatchService,
    CartCleanupCron,
  ],
  // OrdersModule clears the stored cart once an order from an account is
  // committed; nothing else writes to it.
  exports: [CartService, ServerCartService],
})
export class CartModule {}
