import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import {
  BootstrapSuperAdminDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyResetTokenDto,
} from './dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

/**
 * Controller handling authentication, session lifecycle, credential recovery, and initial system bootstrapping.
 * The access token is returned in the JSON body; the refresh token is issued ONLY as an
 * HttpOnly SameSite=Strict cookie (path /api/auth) so page scripts can never read it.
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * Checks whether the system requires initial super-admin bootstrapping.
   *
   * @returns Object indicating whether bootstrapping is needed or already completed
   */
  @Get('bootstrap/status')
  @HttpCode(HttpStatus.OK)
  async getBootstrapStatus() {
    const status = await this.authService.getBootstrapStatus();
    return {
      success: true,
      message: 'Bootstrap status retrieved successfully',
      data: status,
    };
  }

  /**
   * Initializes the primary super-administrator account for first-time installation.
   * Requires a valid bootstrap setup token provided in the header.
   *
   * @param dto - Super-admin account parameters
   * @param req - HTTP request with bootstrap authorization header
   * @returns Initialized user entity
   */
  @Post('bootstrap/super-admin')
  @HttpCode(HttpStatus.CREATED)
  async createInitialSuperAdmin(
    @Body() dto: BootstrapSuperAdminDto,
    @Req() req: Request,
  ) {
    const headerToken = req.headers['x-bootstrap-token'] as string;
    const { ipAddress } = this.getClientMetadata(req);
    const user = await this.authService.createInitialSuperAdmin(dto, headerToken, ipAddress);
    return {
      success: true,
      message: 'Super Administrator account created successfully',
      data: {
        user,
      },
    };
  }


  private extractCookie(req: Request, cookieName: string): string | null {
    if ((req as any).cookies?.[cookieName]) {
      return (req as any).cookies[cookieName];
    }
    const cookieHeader = req.headers.cookie;
    if (cookieHeader) {
      const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${cookieName}=([^;]+)`));
      if (match) {
        return decodeURIComponent(match[1]);
      }
    }
    return null;
  }

  private getClientMetadata(req: Request) {
    const ipAddress =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      '';
    const userAgent = req.headers['user-agent'] || '';
    return { ipAddress, userAgent };
  }

  /**
   * Registers a new user account with hashed credentials and issues initial access/refresh tokens.
   * Also sets an HttpOnly Secure cookie for browser sessions.
   *
   * @param dto - Registration payload (email, password, name, hospital)
   * @param req - Express HTTP request for client IP and User-Agent capture
   * @param res - Express HTTP response for setting secure session cookies
   * @returns Created user summary and access token (refresh token is set as an HttpOnly cookie)
   */
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { ipAddress, userAgent } = this.getClientMetadata(req);
    const result = await this.authService.register(dto, ipAddress, userAgent);

    // Attach HttpOnly, Secure, SameSite=Strict cookie for session refresh
    const isProd = process.env.NODE_ENV === 'production';
    if (res && typeof res.cookie === 'function') {
      res.cookie('inbox_hms_refresh_token', result.tokens.refreshToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: 'strict',
        path: '/api/auth',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }

    return {
      success: true,
      message: 'Account registered successfully',
      data: {
        user: result.user,
        accessToken: result.tokens.accessToken,
      },
    };
  }

  /**
   * Authenticates user credentials, generates JWT token pair, and sets refresh cookie.
   *
   * @param dto - Login credentials (email, password)
   * @param req - Express HTTP request
   * @param res - Express HTTP response
   * @returns User profile and access token (refresh token is set as an HttpOnly cookie)
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { ipAddress, userAgent } = this.getClientMetadata(req);
    const result = await this.authService.login(dto, ipAddress, userAgent);

    // Attach HttpOnly, Secure, SameSite=Strict cookie for session refresh
    const isProd = process.env.NODE_ENV === 'production';
    if (res && typeof res.cookie === 'function') {
      res.cookie('inbox_hms_refresh_token', result.tokens.refreshToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: 'strict',
        path: '/api/auth',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }

    return {
      success: true,
      message: 'Login successful',
      data: {
        user: result.user,
        accessToken: result.tokens.accessToken,
      },
    };
  }

  /**
   * Exchanges a valid refresh token for a fresh access and refresh token pair.
   * Accepts token from either request body or HttpOnly cookie.
   *
   * @param dto - Refresh token payload
   * @param req - Express HTTP request
   * @param res - Express HTTP response
   * @returns New access token (the rotated refresh token is set as an HttpOnly cookie)
   */
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { ipAddress, userAgent } = this.getClientMetadata(req);
    const rawRefreshToken =
      dto.refreshToken || this.extractCookie(req, 'inbox_hms_refresh_token') || '';

    const tokens = await this.authService.refresh(
      { refreshToken: rawRefreshToken },
      ipAddress,
      userAgent,
    );

    const isProd = process.env.NODE_ENV === 'production';
    if (res && typeof res.cookie === 'function') {
      res.cookie('inbox_hms_refresh_token', tokens.refreshToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: 'strict',
        path: '/api/auth',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }

    return {
      success: true,
      message: 'Token refreshed successfully',
      data: {
        accessToken: tokens.accessToken,
      },
    };
  }

  /**
   * Invalidates active user session and clears refresh cookies.
   *
   * @param dto - Optional refresh token to revoke
   * @param req - Express HTTP request
   * @param res - Express HTTP response
   * @returns Logout confirmation message
   */
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Body() dto: RefreshTokenDto | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawRefreshToken =
      dto?.refreshToken || this.extractCookie(req, 'inbox_hms_refresh_token') || undefined;
    const result = await this.authService.logout(
      rawRefreshToken ? { refreshToken: rawRefreshToken } : undefined,
    );

    if (res && typeof res.clearCookie === 'function') {
      res.clearCookie('inbox_hms_refresh_token', {
        path: '/api/auth',
        httpOnly: true,
        sameSite: 'strict',
        secure: process.env.NODE_ENV === 'production',
      });
    }

    return {
      success: true,
      message: result.message,
    };
  }

  /**
   * Retrieves profile information and RBAC permissions for the currently authenticated user.
   *
   * @param req - Authenticated request containing JWT payload
   * @returns User profile details
   */
  @Get(['me', 'profile'])
  @UseGuards(JwtAuthGuard)
  async getProfile(@Req() req: any) {
    const safeUser = await this.authService.getProfile(req.user.id);
    return {
      success: true,
      message: 'User profile retrieved successfully',
      data: {
        ...safeUser,
        user: safeUser,
      },
    };
  }

  /**
   * Initiates password recovery workflow and sends secure reset token.
   *
   * @param dto - Recovery request containing user email
   * @param req - Express HTTP request
   * @returns Generic success message to prevent user enumeration
   */
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    const { ipAddress, userAgent } = this.getClientMetadata(req);
    const result = await this.authService.forgotPassword(dto, ipAddress, userAgent);
    return {
      success: true,
      message: result.message,
    };
  }

  /**
   * Validates a password reset token via GET query parameter.
   *
   * @param token - One-time password reset token
   * @param req - Express HTTP request
   * @returns Token validity confirmation
   */
  @Get('verify-reset-token')
  @HttpCode(HttpStatus.OK)
  async verifyResetToken(@Query('token') token: string, @Req() req: Request) {
    const { ipAddress } = this.getClientMetadata(req);
    const result = await this.authService.verifyResetToken({ token }, ipAddress);
    return {
      success: true,
      message: 'Password reset link is valid',
      data: result,
    };
  }

  /**
   * Validates a password reset token via POST body parameter.
   *
   * @param dto - Reset token payload
   * @param req - Express HTTP request
   * @returns Token validity confirmation
   */
  @Post('verify-reset-token')
  @HttpCode(HttpStatus.OK)
  async verifyResetTokenPost(@Body() dto: VerifyResetTokenDto, @Req() req: Request) {
    const { ipAddress } = this.getClientMetadata(req);
    const result = await this.authService.verifyResetToken(dto, ipAddress);
    return {
      success: true,
      message: 'Password reset link is valid',
      data: result,
    };
  }

  /**
   * Completes password reset using a verified reset token and new password.
   *
   * @param dto - Reset password payload with token and new password
   * @param req - Express HTTP request
   * @returns Password reset confirmation message
   */
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    const { ipAddress, userAgent } = this.getClientMetadata(req);
    const result = await this.authService.resetPassword(dto, ipAddress, userAgent);
    return {
      success: true,
      message: result.message,
    };
  }

  /**
   * Changes the password of an actively authenticated user after verifying old password.
   *
   * @param dto - Password change payload (currentPassword, newPassword)
   * @param req - Authenticated request
   * @returns Password change confirmation message
   */
  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @Req() req: any,
  ) {
    const { ipAddress, userAgent } = this.getClientMetadata(req);
    const result = await this.authService.changePassword(
      req.user.id,
      dto,
      ipAddress,
      userAgent,
    );
    return {
      success: true,
      message: result.message,
    };
  }
}

