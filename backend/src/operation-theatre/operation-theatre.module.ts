import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { RbacModule } from '../rbac/rbac.module';
import { OperationTheatreController } from './operation-theatre.controller';
import { OperationTheatreService } from './operation-theatre.service';

@Module({
  imports: [
    DatabaseModule,
    RbacModule,
  ],
  controllers: [OperationTheatreController],
  providers: [OperationTheatreService],
  exports: [OperationTheatreService],
})
export class OperationTheatreModule {}

