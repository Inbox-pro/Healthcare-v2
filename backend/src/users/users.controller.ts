import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { ScopeGuard } from '../rbac/guards/scope.guard';
import { CreateUserDto, UpdateUserDto, UpdateUserStatusDto } from './dto';
import { UsersService } from './users.service';

/**
 * Controller managing user accounts, administrative staff roles, and tenant assignments.
 * Secured by JWT authentication and RBAC permissions for the 'users' module.
 */
@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * Lists user accounts with filtering by role, status, or search term.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param role - Optional role filter (e.g. DOCTOR, NURSE, PHARMACIST)
   * @param status - Optional account status filter (e.g. ACTIVE, SUSPENDED)
   * @param search - Optional query string matching name or email
   * @param limit - Optional pagination limit
   * @param skip - Optional pagination offset
   * @returns Paginated list of users
   */
  @Get()
  @RequirePermission('users', 'VIEW')
  async listUsers(
    @Req() req: any,
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('skip') skip?: string,
  ) {
    return this.usersService.listUsers(req.user, {
      role,
      status,
      search,
      limit: limit ? parseInt(limit, 10) : undefined,
      skip: skip ? parseInt(skip, 10) : undefined,
    });
  }

  /**
   * Retrieves user details by user ID.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the user
   * @returns User entity excluding password hash
   */
  @Get(':id')
  @RequirePermission('users', 'VIEW')
  async getUserById(@Req() req: any, @Param('id') id: string) {
    return this.usersService.getUserById(req.user, id);
  }

  /**
   * Creates a new hospital staff or admin user within the tenant.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param dto - User creation payload (email, name, role, department)
   * @returns Created user entity
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('users', 'CREATE')
  async createUser(@Req() req: any, @Body() dto: CreateUserDto) {
    return this.usersService.createUser(req.user, dto);
  }

  /**
   * Updates profile or role assignments for a user.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the user
   * @param dto - Updated user fields
   * @returns Updated user entity
   */
  @Patch(':id')
  @RequirePermission('users', 'EDIT')
  async updateUser(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.updateUser(req.user, id, dto);
  }

  /**
   * Changes the active or suspended status of a user account.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the user
   * @param dto - Status update payload
   * @returns Updated user entity
   */
  @Patch(':id/status')
  @RequirePermission('users', 'EDIT')
  async updateUserStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.usersService.updateUserStatus(req.user, id, dto);
  }

  /**
   * Deactivates or removes a user account.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the user
   * @returns Deletion status confirmation
   */
  @Delete(':id')
  @RequirePermission('users', 'DELETE')
  async deleteUser(@Req() req: any, @Param('id') id: string) {
    return this.usersService.deleteUser(req.user, id);
  }
}

