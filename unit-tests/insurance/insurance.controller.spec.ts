import { InsuranceController } from '../../backend/src/insurance/insurance.controller';
import { InsuranceService } from '../../backend/src/insurance/insurance.service';

describe('InsuranceController (Unit)', () => {
  let controller: InsuranceController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'insurance_officer' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listClaims: jest.fn().mockResolvedValue([{ id: 'claim-1', claimNumber: 'CLM-101', status: 'Submitted' }]),
      getStats: jest.fn().mockResolvedValue({ totalClaims: 20, approvedClaims: 15, pendingClaims: 5 }),
      getClaimById: jest.fn().mockResolvedValue({ id: 'claim-1', claimNumber: 'CLM-101', status: 'Submitted' }),
      createClaim: jest.fn().mockResolvedValue({ id: 'claim-1', claimNumber: 'CLM-101', status: 'Submitted' }),
      updateClaimStatus: jest.fn().mockResolvedValue({ id: 'claim-1', status: 'Approved' }),
      updateClaim: jest.fn().mockResolvedValue({ id: 'claim-1', claimNumber: 'CLM-101-UPD' }),
      deleteClaim: jest.fn().mockResolvedValue({ success: true, message: 'Claim deleted' }),
    };

    controller = new InsuranceController(mockService as unknown as InsuranceService);
  });

  describe('GET /insurance/claims (listClaims)', () => {
    it('should list claims with filters', async () => {
      const result = await controller.listClaims(mockReq, 'Submitted', 'pat-1', 'CLM', 'Aetna');
      expect(mockService.listClaims).toHaveBeenCalledWith(mockUser, {
        status: 'Submitted',
        patientId: 'pat-1',
        search: 'CLM',
        company: 'Aetna',
      });
      expect(result).toHaveLength(1);
    });

    it('should propagate service errors', async () => {
      mockService.listClaims.mockRejectedValueOnce(new Error('Claims query error'));
      await expect(controller.listClaims(mockReq)).rejects.toThrow('Claims query error');
    });
  });

  describe('GET /insurance/claims/stats (getClaimsStats)', () => {
    it('should return claim statistics', async () => {
      const result = await controller.getClaimsStats(mockReq);
      expect(mockService.getStats).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveProperty('totalClaims', 20);
    });
  });

  describe('GET /insurance/stats (getStats)', () => {
    it('should return stats via root stats route', async () => {
      const result = await controller.getStats(mockReq);
      expect(mockService.getStats).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveProperty('totalClaims', 20);
    });
  });

  describe('GET /insurance/claims/:id (getClaimById)', () => {
    it('should retrieve claim by ID', async () => {
      const result = await controller.getClaimById(mockReq, 'claim-1');
      expect(mockService.getClaimById).toHaveBeenCalledWith(mockUser, 'claim-1');
      expect(result).toHaveProperty('id', 'claim-1');
    });
  });

  describe('POST /insurance/claims (createClaim)', () => {
    it('should submit new insurance claim', async () => {
      const dto: any = { patientId: 'pat-1', policyNumber: 'POL-123', totalAmount: 1200 };
      const result = await controller.createClaim(mockReq, dto);
      expect(mockService.createClaim).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'claim-1');
    });
  });

  describe('PATCH /insurance/claims/:id/status (updateClaimStatus)', () => {
    it('should update adjudication status', async () => {
      const dto: any = { status: 'Approved', approvedAmount: 1000 };
      const result = await controller.updateClaimStatus(mockReq, 'claim-1', dto);
      expect(mockService.updateClaimStatus).toHaveBeenCalledWith(mockUser, 'claim-1', dto);
      expect(result).toHaveProperty('status', 'Approved');
    });
  });

  describe('PATCH /insurance/claims/:id (updateClaim)', () => {
    it('should update claim details', async () => {
      const dto: any = { notes: 'Updated notes' };
      const result = await controller.updateClaim(mockReq, 'claim-1', dto);
      expect(mockService.updateClaim).toHaveBeenCalledWith(mockUser, 'claim-1', dto);
      expect(result).toHaveProperty('claimNumber', 'CLM-101-UPD');
    });
  });

  describe('DELETE /insurance/claims/:id (deleteClaim)', () => {
    it('should delete claim record', async () => {
      const result = await controller.deleteClaim(mockReq, 'claim-1');
      expect(mockService.deleteClaim).toHaveBeenCalledWith(mockUser, 'claim-1');
      expect(result).toHaveProperty('success', true);
    });
  });

  describe('Root alias endpoints (/insurance)', () => {
    it('GET / (listRootClaims) should retrieve claims list', async () => {
      const result = await controller.listRootClaims(mockReq, 'Submitted', 'pat-1', 'CLM', 'Aetna');
      expect(mockService.listClaims).toHaveBeenCalledWith(mockUser, {
        status: 'Submitted',
        patientId: 'pat-1',
        search: 'CLM',
        company: 'Aetna',
      });
      expect(result).toHaveLength(1);
    });

    it('POST / (createRootClaim) should submit claim', async () => {
      const dto: any = { policyNumber: 'POL-123' };
      const result = await controller.createRootClaim(mockReq, dto);
      expect(mockService.createClaim).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'claim-1');
    });

    it('GET /:id (getRootClaimById) should get claim by ID', async () => {
      const result = await controller.getRootClaimById(mockReq, 'claim-1');
      expect(mockService.getClaimById).toHaveBeenCalledWith(mockUser, 'claim-1');
      expect(result).toHaveProperty('id', 'claim-1');
    });

    it('PATCH /:id (updateRootClaim) should update claim', async () => {
      const dto: any = { notes: 'Updated notes' };
      const result = await controller.updateRootClaim(mockReq, 'claim-1', dto);
      expect(mockService.updateClaim).toHaveBeenCalledWith(mockUser, 'claim-1', dto);
      expect(result).toHaveProperty('claimNumber', 'CLM-101-UPD');
    });

    it('DELETE /:id (deleteRootClaim) should delete claim', async () => {
      const result = await controller.deleteRootClaim(mockReq, 'claim-1');
      expect(mockService.deleteClaim).toHaveBeenCalledWith(mockUser, 'claim-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

