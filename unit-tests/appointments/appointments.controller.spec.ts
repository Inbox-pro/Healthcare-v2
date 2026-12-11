import { AppointmentsController } from '../../backend/src/appointments/appointments.controller';
import { AppointmentsService } from '../../backend/src/appointments/appointments.service';

describe('AppointmentsController (Unit)', () => {
  let controller: AppointmentsController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'hospital_admin' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listAppointments: jest.fn().mockResolvedValue({ appointments: [{ id: 'apt-1', status: 'Scheduled' }], total: 1 }),
      getAppointmentById: jest.fn().mockResolvedValue({ id: 'apt-1', status: 'Scheduled' }),
      createAppointment: jest.fn().mockResolvedValue({ id: 'apt-1', status: 'Scheduled' }),
      updateAppointment: jest.fn().mockResolvedValue({ id: 'apt-1', status: 'Rescheduled' }),
      updateAppointmentStatus: jest.fn().mockResolvedValue({ id: 'apt-1', status: 'Completed' }),
      deleteAppointment: jest.fn().mockResolvedValue({ success: true, message: 'Appointment deleted' }),
    };

    controller = new AppointmentsController(mockService as unknown as AppointmentsService);
  });

  describe('GET /appointments (listAppointments)', () => {
    it('should delegate to appointmentsService.listAppointments with user and query', async () => {
      const query: any = { page: 1, limit: 10, status: 'Scheduled' };
      const result = await controller.listAppointments(mockReq, query);
      expect(mockService.listAppointments).toHaveBeenCalledWith(mockUser, query);
      expect(result).toHaveProperty('total', 1);
    });

    it('should propagate service errors', async () => {
      mockService.listAppointments.mockRejectedValueOnce(new Error('Query failed'));
      await expect(controller.listAppointments(mockReq, {} as any)).rejects.toThrow('Query failed');
    });
  });

  describe('GET /appointments/:id (getAppointmentById)', () => {
    it('should retrieve appointment by ID', async () => {
      const result = await controller.getAppointmentById(mockReq, 'apt-1');
      expect(mockService.getAppointmentById).toHaveBeenCalledWith(mockUser, 'apt-1');
      expect(result).toHaveProperty('id', 'apt-1');
    });
  });

  describe('POST /appointments (createAppointment)', () => {
    it('should create new appointment', async () => {
      const dto: any = { doctorId: 'doc-1', patientId: 'pat-1', appointmentDate: '2026-11-05' };
      const result = await controller.createAppointment(mockReq, dto);
      expect(mockService.createAppointment).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'apt-1');
    });
  });

  describe('PATCH /appointments/:id (updateAppointment)', () => {
    it('should update appointment details', async () => {
      const dto: any = { notes: 'Updated notes' };
      const result = await controller.updateAppointment(mockReq, 'apt-1', dto);
      expect(mockService.updateAppointment).toHaveBeenCalledWith(mockUser, 'apt-1', dto);
      expect(result).toHaveProperty('status', 'Rescheduled');
    });
  });

  describe('PATCH /appointments/:id/status (updateAppointmentStatus)', () => {
    it('should update appointment status', async () => {
      const dto: any = { status: 'Completed' };
      const result = await controller.updateAppointmentStatus(mockReq, 'apt-1', dto);
      expect(mockService.updateAppointmentStatus).toHaveBeenCalledWith(mockUser, 'apt-1', dto);
      expect(result).toHaveProperty('status', 'Completed');
    });
  });

  describe('DELETE /appointments/:id (deleteAppointment)', () => {
    it('should cancel or delete appointment', async () => {
      const result = await controller.deleteAppointment(mockReq, 'apt-1');
      expect(mockService.deleteAppointment).toHaveBeenCalledWith(mockUser, 'apt-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

