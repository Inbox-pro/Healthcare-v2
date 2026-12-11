import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RbacModule } from '../rbac/rbac.module';
import { IpdController } from './ipd.controller';
import { IpdService } from './ipd.service';

@Module({
  imports: [
    AuthModule,
    RbacModule,
  ],
  controllers: [IpdController],
  providers: [IpdService],
  exports: [IpdService],
})
export class IpdModule {}
