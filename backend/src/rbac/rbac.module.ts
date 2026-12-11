import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module';
import { PermissionsGuard } from './guards/permissions.guard';
import { RolesGuard } from './guards/roles.guard';
import { ScopeGuard } from './guards/scope.guard';
import { RbacService } from './rbac.service';
import { OwnershipService } from './services/ownership.service';

@Module({
  imports: [
    PrismaModule,
  ],
  providers: [RbacService, RolesGuard, PermissionsGuard, ScopeGuard, OwnershipService],
  exports: [RbacService, RolesGuard, PermissionsGuard, ScopeGuard, OwnershipService],
})
export class RbacModule {}
