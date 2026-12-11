import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from './database/prisma.service';

export interface HealthResponse {
  status: 'ok' | 'degraded' | 'error';
  database: 'connected' | 'degraded' | 'disconnected';
  databases: {
    postgres: 'connected' | 'disconnected' | 'error';
  };
  details?: {
    postgres: { status: string };
  };
  timestamp: string;
}

export interface LivenessResponse {
  status: 'ok';
  uptime: number;
  timestamp: string;
}

@Injectable()
export class AppService {
  private readonly logger = new Logger(AppService.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  getRoot(): { success: boolean; message: string; timestamp: string } {
    return {
      success: true,
      message: 'Inbox Health HMS Backend API',
      timestamp: new Date().toISOString(),
    };
  }

  getLive(): LivenessResponse {
    return {
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  }

  async getHealth(): Promise<HealthResponse> {
    // 1. Probe PostgreSQL with a lightweight SELECT 1 query
    let postgresStatus: 'connected' | 'disconnected' | 'error' = 'disconnected';
    try {
      if (this.prisma && this.prisma.isAvailable) {
        await this.prisma.$queryRawUnsafe('SELECT 1 as health_check');
        postgresStatus = 'connected';
      }
    } catch (err: any) {
      postgresStatus = 'disconnected';
      this.logger.warn(`PostgreSQL health check probe failed: ${err.message}`);
    }

    // PostgreSQL is the only datastore, so overall health mirrors its status.
    const isHealthy = postgresStatus === 'connected';

    return {
      status: isHealthy ? 'ok' : 'error',
      database: isHealthy ? 'connected' : 'disconnected',
      databases: {
        postgres: postgresStatus,
      },
      details: {
        postgres: { status: postgresStatus },
      },
      timestamp: new Date().toISOString(),
    };
  }
}
