import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RbacModule } from '../rbac/rbac.module';
import { NursesController } from './nurses.controller';
import { NursesService } from './nurses.service';

@Module({
  imports: [
    AuthModule,
    RbacModule,
  ],
  controllers: [NursesController],
  providers: [NursesService],
  exports: [NursesService],
})
export class NursesModule {}
