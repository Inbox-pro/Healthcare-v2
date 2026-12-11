import { HttpStatus } from '@nestjs/common';
import { AppController } from '../../backend/src/app.controller';
import { AppService, HealthResponse, LivenessResponse } from '../../backend/src/app.service';

describe('AppController (Unit)', () => {
  let controller: AppController;
  let mockAppService: {
    getRoot: jest.Mock;
    getHealth: jest.Mock;
    getLive: jest.Mock;
  };
  let mockResponse: {
    status: jest.Mock;
  };

  beforeEach(() => {
    mockAppService = {
      getRoot: jest.fn().mockReturnValue({
        success: true,
        message: 'Inbox Health HMS Backend API',
        timestamp: '2026-11-02T00:00:00.000Z',
      }),
      getHealth: jest.fn().mockResolvedValue({
        status: 'ok',
        database: 'connected',
        databases: { postgres: 'connected' },
        timestamp: '2026-11-02T00:00:00.000Z',
      } as HealthResponse),
      getLive: jest.fn().mockReturnValue({
        status: 'ok',
        uptime: 120,
        timestamp: '2026-11-02T00:00:00.000Z',
      } as LivenessResponse),
    };

    mockResponse = {
      status: jest.fn().mockReturnThis(),
    };

    controller = new AppController(mockAppService as unknown as AppService);
  });

  describe('GET / (getRoot)', () => {
    it('should return backend API info', () => {
      const result = controller.getRoot();
      expect(mockAppService.getRoot).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.message).toContain('Inbox Health HMS Backend API');
    });
  });

  describe('GET /health (getHealth)', () => {
    it('should return healthy status without changing HTTP status when ok', async () => {
      const result = await controller.getHealth(mockResponse as any);
      expect(mockAppService.getHealth).toHaveBeenCalled();
      expect(result.status).toBe('ok');
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should set HTTP status 503 SERVICE_UNAVAILABLE when degraded or error', async () => {
      mockAppService.getHealth.mockResolvedValueOnce({
        status: 'error',
        database: 'disconnected',
        databases: { postgres: 'error' },
        timestamp: '2026-11-02T00:00:00.000Z',
      });

      const result = await controller.getHealth(mockResponse as any);
      expect(result.status).toBe('error');
      expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    });
  });

  describe('GET /health/live (getLive)', () => {
    it('should return liveness uptime response', () => {
      const result = controller.getLive();
      expect(mockAppService.getLive).toHaveBeenCalled();
      expect(result.status).toBe('ok');
      expect(result.uptime).toBe(120);
    });
  });

  describe('GET /health/ready (getReady)', () => {
    it('should delegate readiness check to getHealth', async () => {
      const result = await controller.getReady(mockResponse as any);
      expect(mockAppService.getHealth).toHaveBeenCalled();
      expect(result.status).toBe('ok');
    });
  });
});

