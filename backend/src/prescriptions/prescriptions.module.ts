import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { RbacModule } from '../rbac/rbac.module';
import { PrescriptionsController } from './prescriptions.controller';
import { MedicationsController } from './medications.controller';
import { PrescriptionsService } from './prescriptions.service';

@Module({
  imports: [
    AuthModule,
    RbacModule,
    PrismaModule,
  ],
  controllers: [PrescriptionsController, MedicationsController],
  providers: [PrescriptionsService],
  exports: [PrescriptionsService],
})
export class PrescriptionsModule {}
