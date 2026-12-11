import { DocumentsController } from '../../backend/src/documents/documents.controller';
import { DocumentsService } from '../../backend/src/documents/documents.service';

describe('DocumentsController (Unit)', () => {
  let controller: DocumentsController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'doctor' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listDocuments: jest.fn().mockResolvedValue([{ id: 'doc-1', title: 'Blood Report.pdf' }]),
      getDocumentById: jest.fn().mockResolvedValue({ id: 'doc-1', title: 'Blood Report.pdf' }),
      createDocument: jest.fn().mockResolvedValue({ id: 'doc-1', title: 'Blood Report.pdf' }),
      deleteDocument: jest.fn().mockResolvedValue({ success: true, message: 'Document deleted' }),
    };

    controller = new DocumentsController(mockService as unknown as DocumentsService);
  });

  describe('GET /documents (listDocuments)', () => {
    it('should list documents with filter query', async () => {
      const result = await controller.listDocuments(mockReq, 'pat-1', 'lab', 'Blood');
      expect(mockService.listDocuments).toHaveBeenCalledWith(mockUser, {
        patientId: 'pat-1',
        category: 'lab',
        search: 'Blood',
      });
      expect(result).toHaveLength(1);
    });

    it('should propagate service errors', async () => {
      mockService.listDocuments.mockRejectedValueOnce(new Error('Document list error'));
      await expect(controller.listDocuments(mockReq)).rejects.toThrow('Document list error');
    });
  });

  describe('GET /documents/:id (getDocumentById)', () => {
    it('should retrieve document by ID', async () => {
      const result = await controller.getDocumentById(mockReq, 'doc-1');
      expect(mockService.getDocumentById).toHaveBeenCalledWith(mockUser, 'doc-1');
      expect(result).toHaveProperty('title', 'Blood Report.pdf');
    });
  });

  describe('POST /documents (createDocument)', () => {
    it('should upload/create document metadata', async () => {
      const dto: any = { title: 'Blood Report.pdf', patientId: 'pat-1', category: 'lab' };
      const result = await controller.createDocument(mockReq, dto);
      expect(mockService.createDocument).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'doc-1');
    });
  });

  describe('DELETE /documents/:id (deleteDocument)', () => {
    it('should delete document', async () => {
      const result = await controller.deleteDocument(mockReq, 'doc-1');
      expect(mockService.deleteDocument).toHaveBeenCalledWith(mockUser, 'doc-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

