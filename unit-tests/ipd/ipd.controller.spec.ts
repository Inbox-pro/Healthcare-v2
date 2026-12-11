import { IpdController } from '../../backend/src/ipd/ipd.controller';
import { IpdService } from '../../backend/src/ipd/ipd.service';

describe('IpdController (Unit)', () => {
  let controller: IpdController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'doctor' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      // Admissions
      listAdmissions: jest.fn().mockResolvedValue({ admissions: [{ id: 'adm-1', status: 'Admitted' }], total: 1 }),
      getAdmissionById: jest.fn().mockResolvedValue({ id: 'adm-1', status: 'Admitted' }),
      createAdmission: jest.fn().mockResolvedValue({ id: 'adm-1', status: 'Admitted' }),
      updateAdmission: jest.fn().mockResolvedValue({ id: 'adm-1', primaryDiagnosis: 'Pneumonia' }),
      updateAdmissionStatus: jest.fn().mockResolvedValue({ id: 'adm-1', status: 'Discharged' }),
      // Beds
      listBeds: jest.fn().mockResolvedValue({ beds: [{ id: 'bed-1', bedNumber: '101-A' }], total: 1 }),
      getBedById: jest.fn().mockResolvedValue({ id: 'bed-1', bedNumber: '101-A' }),
      createBed: jest.fn().mockResolvedValue({ id: 'bed-1', bedNumber: '101-A' }),
      updateBed: jest.fn().mockResolvedValue({ id: 'bed-1', bedNumber: '101-A-UPD' }),
      updateBedStatus: jest.fn().mockResolvedValue({ id: 'bed-1', status: 'Maintenance' }),
      deleteBed: jest.fn().mockResolvedValue({ success: true, message: 'Bed deleted' }),
      // Allocations & Transfers
      assignBed: jest.fn().mockResolvedValue({ id: 'adm-1', bedId: 'bed-1' }),
      transferPatient: jest.fn().mockResolvedValue({ id: 'adm-1', bedId: 'bed-2' }),
      // Rooms
      listRooms: jest.fn().mockResolvedValue({ rooms: [{ id: 'room-1', roomNumber: '101' }], total: 1 }),
      getRoomById: jest.fn().mockResolvedValue({ id: 'room-1', roomNumber: '101' }),
      createRoom: jest.fn().mockResolvedValue({ id: 'room-1', roomNumber: '101' }),
      updateRoom: jest.fn().mockResolvedValue({ id: 'room-1', roomNumber: '101-UPD' }),
      deleteRoom: jest.fn().mockResolvedValue({ success: true, message: 'Room deleted' }),
      // Vitals
      listVitals: jest.fn().mockResolvedValue([{ id: 'vit-1', temperature: 98.6 }]),
      recordVitals: jest.fn().mockResolvedValue({ id: 'vit-1', temperature: 98.6 }),
      updateVital: jest.fn().mockResolvedValue({ id: 'vit-1', temperature: 99.1 }),
      // Discharge Summaries
      getDischargeSummary: jest.fn().mockResolvedValue({ id: 'ds-1', summary: 'Patient recovered' }),
      createDischargeSummary: jest.fn().mockResolvedValue({ id: 'ds-1', summary: 'Patient recovered' }),
      updateDischargeSummary: jest.fn().mockResolvedValue({ id: 'ds-1', summary: 'Updated recovery notes' }),
      updateDischargeStatus: jest.fn().mockResolvedValue({ id: 'ds-1', status: 'Approved' }),
    };

    controller = new IpdController(mockService as unknown as IpdService);
  });

  describe('Admissions Endpoints', () => {
    it('GET /ipd/admissions (listAdmissions)', async () => {
      const result = await controller.listAdmissions(mockReq, {} as any);
      expect(mockService.listAdmissions).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('GET /ipd/admissions/:id (getAdmissionById)', async () => {
      const result = await controller.getAdmissionById(mockReq, 'adm-1');
      expect(mockService.getAdmissionById).toHaveBeenCalledWith(mockUser, 'adm-1');
      expect(result).toHaveProperty('id', 'adm-1');
    });

    it('POST /ipd/admissions (createAdmission)', async () => {
      const dto: any = { patientId: 'pat-1', primaryDiagnosis: 'Pneumonia' };
      const result = await controller.createAdmission(mockReq, dto);
      expect(mockService.createAdmission).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'adm-1');
    });

    it('PATCH /ipd/admissions/:id (updateAdmission)', async () => {
      const dto: any = { primaryDiagnosis: 'Pneumonia' };
      const result = await controller.updateAdmission(mockReq, 'adm-1', dto);
      expect(mockService.updateAdmission).toHaveBeenCalledWith(mockUser, 'adm-1', dto);
      expect(result).toHaveProperty('primaryDiagnosis', 'Pneumonia');
    });

    it('PATCH /ipd/admissions/:id/status (updateAdmissionStatus)', async () => {
      const dto: any = { status: 'Discharged' };
      const result = await controller.updateAdmissionStatus(mockReq, 'adm-1', dto);
      expect(mockService.updateAdmissionStatus).toHaveBeenCalledWith(mockUser, 'adm-1', dto);
      expect(result).toHaveProperty('status', 'Discharged');
    });
  });

  describe('Beds Endpoints', () => {
    it('GET /ipd/beds (listBeds)', async () => {
      const result = await controller.listBeds(mockReq, {} as any);
      expect(mockService.listBeds).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('GET /ipd/beds/:id (getBedById)', async () => {
      const result = await controller.getBedById(mockReq, 'bed-1');
      expect(mockService.getBedById).toHaveBeenCalledWith(mockUser, 'bed-1');
      expect(result).toHaveProperty('id', 'bed-1');
    });

    it('POST /ipd/beds (createBed)', async () => {
      const dto: any = { bedNumber: '101-A', wardId: 'ward-1' };
      const result = await controller.createBed(mockReq, dto);
      expect(mockService.createBed).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'bed-1');
    });

    it('PATCH /ipd/beds/:id (updateBed)', async () => {
      const dto: any = { bedNumber: '101-A-UPD' };
      const result = await controller.updateBed(mockReq, 'bed-1', dto);
      expect(mockService.updateBed).toHaveBeenCalledWith(mockUser, 'bed-1', dto);
      expect(result).toHaveProperty('bedNumber', '101-A-UPD');
    });

    it('PATCH /ipd/beds/:id/status (updateBedStatus)', async () => {
      const dto: any = { status: 'Maintenance' };
      const result = await controller.updateBedStatus(mockReq, 'bed-1', dto);
      expect(mockService.updateBedStatus).toHaveBeenCalledWith(mockUser, 'bed-1', dto);
      expect(result).toHaveProperty('status', 'Maintenance');
    });

    it('DELETE /ipd/beds/:id (deleteBed)', async () => {
      const result = await controller.deleteBed(mockReq, 'bed-1');
      expect(mockService.deleteBed).toHaveBeenCalledWith(mockUser, 'bed-1');
      expect(result).toHaveProperty('success', true);
    });
  });

  describe('Bed Allocations & Patient Transfers', () => {
    it('POST /ipd/admissions/:id/bed (assignBed)', async () => {
      const dto: any = { bedId: 'bed-1' };
      const result = await controller.assignBed(mockReq, 'adm-1', dto);
      expect(mockService.assignBed).toHaveBeenCalledWith(mockUser, 'adm-1', dto);
      expect(result).toHaveProperty('bedId', 'bed-1');
    });

    it('POST /ipd/admissions/:id/transfer (transferPatient)', async () => {
      const dto: any = { newBedId: 'bed-2', reason: 'ICU upgrade' };
      const result = await controller.transferPatient(mockReq, 'adm-1', dto);
      expect(mockService.transferPatient).toHaveBeenCalledWith(mockUser, 'adm-1', dto);
      expect(result).toHaveProperty('bedId', 'bed-2');
    });
  });

  describe('Rooms Endpoints', () => {
    it('GET /ipd/rooms (listRooms)', async () => {
      const result = await controller.listRooms(mockReq, {} as any);
      expect(mockService.listRooms).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('GET /ipd/rooms/:id (getRoomById)', async () => {
      const result = await controller.getRoomById(mockReq, 'room-1');
      expect(mockService.getRoomById).toHaveBeenCalledWith(mockUser, 'room-1');
      expect(result).toHaveProperty('id', 'room-1');
    });

    it('POST /ipd/rooms (createRoom)', async () => {
      const dto: any = { roomNumber: '101', type: 'Private' };
      const result = await controller.createRoom(mockReq, dto);
      expect(mockService.createRoom).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'room-1');
    });

    it('PATCH /ipd/rooms/:id (updateRoom)', async () => {
      const dto: any = { roomNumber: '101-UPD' };
      const result = await controller.updateRoom(mockReq, 'room-1', dto);
      expect(mockService.updateRoom).toHaveBeenCalledWith(mockUser, 'room-1', dto);
      expect(result).toHaveProperty('roomNumber', '101-UPD');
    });

    it('DELETE /ipd/rooms/:id (deleteRoom)', async () => {
      const result = await controller.deleteRoom(mockReq, 'room-1');
      expect(mockService.deleteRoom).toHaveBeenCalledWith(mockUser, 'room-1');
      expect(result).toHaveProperty('success', true);
    });
  });

  describe('Vitals Endpoints', () => {
    it('GET /ipd/admissions/:id/vitals (listVitals)', async () => {
      const query: any = {};
      const result = await controller.listVitals(mockReq, 'adm-1', query);
      expect(mockService.listVitals).toHaveBeenCalledWith(mockUser, 'adm-1', query);
      expect(result).toHaveLength(1);
    });

    it('POST /ipd/admissions/:id/vitals (recordVitals)', async () => {
      const dto: any = { temperature: 98.6, bloodPressure: '120/80' };
      const result = await controller.recordVitals(mockReq, 'adm-1', dto);
      expect(mockService.recordVitals).toHaveBeenCalledWith(mockUser, 'adm-1', dto);
      expect(result).toHaveProperty('temperature', 98.6);
    });

    it('PATCH /ipd/vitals/:id (updateVital)', async () => {
      const dto: any = { temperature: 99.1 };
      const result = await controller.updateVital(mockReq, 'vit-1', dto);
      expect(mockService.updateVital).toHaveBeenCalledWith(mockUser, 'vit-1', dto);
      expect(result).toHaveProperty('temperature', 99.1);
    });
  });

  describe('Discharge Summary Endpoints', () => {
    it('GET /ipd/admissions/:id/discharge (getDischargeSummary)', async () => {
      const result = await controller.getDischargeSummary(mockReq, 'adm-1');
      expect(mockService.getDischargeSummary).toHaveBeenCalledWith(mockUser, 'adm-1');
      expect(result).toHaveProperty('summary', 'Patient recovered');
    });

    it('POST /ipd/admissions/:id/discharge (createDischargeSummary)', async () => {
      const dto: any = { summary: 'Patient recovered', dischargePlan: 'Rest' };
      const result = await controller.createDischargeSummary(mockReq, 'adm-1', dto);
      expect(mockService.createDischargeSummary).toHaveBeenCalledWith(mockUser, 'adm-1', dto);
      expect(result).toHaveProperty('summary', 'Patient recovered');
    });

    it('PATCH /ipd/discharge/:id (updateDischargeSummary)', async () => {
      const dto: any = { summary: 'Updated recovery notes' };
      const result = await controller.updateDischargeSummary(mockReq, 'ds-1', dto);
      expect(mockService.updateDischargeSummary).toHaveBeenCalledWith(mockUser, 'ds-1', dto);
      expect(result).toHaveProperty('summary', 'Updated recovery notes');
    });

    it('PATCH /ipd/discharge/:id/status (updateDischargeStatus)', async () => {
      const dto: any = { status: 'Approved' };
      const result = await controller.updateDischargeStatus(mockReq, 'ds-1', dto);
      expect(mockService.updateDischargeStatus).toHaveBeenCalledWith(mockUser, 'ds-1', dto);
      expect(result).toHaveProperty('status', 'Approved');
    });
  });
});
