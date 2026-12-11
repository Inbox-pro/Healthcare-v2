import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../database/prisma.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EmailService } from './email.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    PrismaModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        // No fallback: a hardcoded secret would let anyone forge tokens. Fail at startup instead,
        // consistent with JwtStrategy and AuthService.generateTokens.
        const secret = configService.get<string>('jwt.accessSecret');
        if (!secret) {
          throw new Error('JWT access secret configuration is missing (jwt.accessSecret)');
        }
        return {
          secret,
          signOptions: {
            expiresIn: configService.get<string>('jwt.accessExpiresIn') || '15m',
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, EmailService, JwtStrategy, JwtAuthGuard],
  exports: [AuthService, EmailService, JwtAuthGuard, PassportModule, JwtModule],
})
export class AuthModule {}
