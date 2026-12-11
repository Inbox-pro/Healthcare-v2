import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { RbacModule } from '../rbac/rbac.module';
import { AmbulanceController } from './ambulance.controller';
import { AmbulanceService } from './ambulance.service';

@Module({
  imports: [
    DatabaseModule,
    RbacModule,
  ],
  controllers: [AmbulanceController],
  providers: [AmbulanceService],
  exports: [AmbulanceService],
})
export class AmbulanceModule {}

