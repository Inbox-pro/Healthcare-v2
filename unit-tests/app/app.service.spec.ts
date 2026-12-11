import { Test, TestingModule } from '@nestjs/testing';
import { AppService } from '../../backend/src/app.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('AppService (Unit)', () => {
  let service: AppService;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<AppService>(AppService);
  });

  describe('getRoot', () => {
    it('should return service name and timestamp', () => {
      const root = service.getRoot();
      expect(root.success).toBe(true);
      expect(root.message).toBe('Inbox Health HMS Backend API');
      expect(typeof root.timestamp).toBe('string');
    });
  });

  describe('getLive', () => {
    it('should return ok status and process uptime', () => {
      const live = service.getLive();
      expect(live.status).toBe('ok');
      expect(typeof live.uptime).toBe('number');
      expect(typeof live.timestamp).toBe('string');
    });
  });

  describe('getHealth', () => {
    it('should report ok when postgres is reachable', async () => {
      mockPrisma.$queryRawUnsafe.mockResolvedValueOnce([{ health_check: 1 }]);
      const health = await service.getHealth();

      expect(health.status).toBe('ok');
      expect(health.database).toBe('connected');
      expect(health.databases).toEqual({ postgres: 'connected' });
    });

    it('should report error when postgres is unreachable', async () => {
      mockPrisma.$queryRawUnsafe.mockRejectedValueOnce(new Error('PG connection lost'));
      const health = await service.getHealth();

      expect(health.status).toBe('error');
      expect(health.database).toBe('disconnected');
      expect(health.databases.postgres).toBe('disconnected');
    });
  });
});

