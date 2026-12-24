import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { OffersModule } from '../offers/offers.module';
import { ParserModule } from '../parser/parser.module';
import { PriceListImportController } from './price-list-import.controller';
import { PriceListImportService } from './price-list-import.service';

@Module({
  imports: [ParserModule, OffersModule, NotificationsModule],
  controllers: [PriceListImportController],
  providers: [PriceListImportService],
})
export class PriceListImportModule {}
