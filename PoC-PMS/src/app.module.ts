import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HotelModule } from './hotel/hotel.module.js';
import { RoomModule } from './room/room.module.js';
import { CustomerModule } from './customer/customer.module.js';
import { ReservationModule } from './reservation/reservation.module.js';
import { PricingModule } from './pricing/pricing.module.js';
import { ServiceModule } from './service/service.module.js';
import { BillingModule } from './billing/billing.module.js';
import { SystemModule } from './system/system.module.js';
import { HealthModule } from './health/health.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'poc-pms',
    }),
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    HotelModule,
    RoomModule,
    CustomerModule,
    ReservationModule,
    PricingModule,
    ServiceModule,
    BillingModule,
    SystemModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
