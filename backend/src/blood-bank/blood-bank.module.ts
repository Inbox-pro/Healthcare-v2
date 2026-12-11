import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { RbacModule } from '../rbac/rbac.module';
import { BloodBankController } from './blood-bank.controller';
import { BloodBankService } from './blood-bank.service';

@Module({
  imports: [
    DatabaseModule,
    RbacModule,
  ],
  controllers: [BloodBankController],
  providers: [BloodBankService],
  exports: [BloodBankService],
})
export class BloodBankModule {}

