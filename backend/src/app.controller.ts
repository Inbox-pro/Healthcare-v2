import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { Response } from 'express';
import { AppService, HealthResponse, LivenessResponse } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getRoot() {
    return this.appService.getRoot();
  }

  @Get('health')
  async getHealth(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    const health = await this.appService.getHealth();
    if (health.status !== 'ok') {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return health;
  }

  @Get('health/live')
  getLive(): LivenessResponse {
    return this.appService.getLive();
  }

  @Get('health/ready')
  async getReady(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    return this.getHealth(res);
  }
}
