import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma.module';

/**
 * Database access for feature modules. PostgreSQL (via Prisma) is the only database;
 * this module re-exports PrismaModule so existing `imports: [DatabaseModule]` keep working.
 */
@Module({
  imports: [PrismaModule],
  exports: [PrismaModule],
})
export class DatabaseModule {}
