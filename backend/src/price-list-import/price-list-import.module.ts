import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { OffersModule } from '../offers/offers.module';
import { ParserModule } from '../parser/parser.module';
import { PricingModule } from '../pricing/pricing.module';
import { PriceListImportController } from './price-list-import.controller';
import { PriceListImportService } from './price-list-import.service';

@Module({
  imports: [ParserModule, OffersModule, NotificationsModule, PricingModule],
  controllers: [PriceListImportController],
  providers: [PriceListImportService],
})
export class PriceListImportModule {}
