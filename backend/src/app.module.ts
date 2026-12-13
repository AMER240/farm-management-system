import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthGuardsModule } from './common/auth/auth-guards.module';
import { validateEnv } from './config/env.validation';
import { CropsModule } from './crops/crops.module';
import { HealthController } from './health/health.controller';
import { InventoryModule } from './inventory/inventory.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReportsModule } from './reports/reports.module';
import { TasksModule } from './tasks/tasks.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    AuthGuardsModule,
    CropsModule,
    InventoryModule,
    TasksModule,
    ReportsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
