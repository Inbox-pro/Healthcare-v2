import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RbacModule } from '../rbac/rbac.module';
import { PrismaModule } from '../database/prisma.module';
import {
  DoctorAvailabilityController,
  DoctorAvailabilityGlobalController,
} from './doctor-availability.controller';
import { DoctorAvailabilityService } from './doctor-availability.service';

@Module({
  imports: [
    AuthModule,
    RbacModule,
    PrismaModule,
  ],
  controllers: [DoctorAvailabilityController, DoctorAvailabilityGlobalController],
  providers: [DoctorAvailabilityService],
  exports: [DoctorAvailabilityService],
})
export class DoctorAvailabilityModule {}
