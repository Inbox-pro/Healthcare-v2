import * as path from 'path';
import { ConfigService } from '@nestjs/config';
import { EmailService } from '../../backend/src/auth/email.service';

const sendMail = jest.fn();
const createTransport = jest.fn(() => ({ sendMail }));

jest.mock('nodemailer', () => ({ createTransport }));

function buildService(env: Record<string, string | undefined>): EmailService {
  const config = {
    get: jest.fn((key: string) => env[key]),
  } as unknown as ConfigService;
  return new EmailService(config);
}

const SMTP_ENV = {
  NODE_ENV: 'production',
  FRONTEND_URL: 'https://hms.example.test',
  SMTP_HOST: 'smtp.example.test',
  SMTP_PORT: '587',
  SMTP_USER: 'mailer',
  SMTP_PASS: 'not-a-real-secret',
};

describe('EmailService', () => {
  beforeEach(() => {
    sendMail.mockReset();
    createTransport.mockClear();
  });

  it('nodemailer is an installed, resolvable dependency of the backend', () => {
    const backendSrc = path.resolve(__dirname, '../../backend/src/auth');
    expect(() => require.resolve('nodemailer', { paths: [backendSrc] })).not.toThrow();
  });

  it('delivers the reset email through SMTP when SMTP is configured', async () => {
    sendMail.mockResolvedValue({ messageId: 'abc' });
    const service = buildService(SMTP_ENV);

    const result = await service.sendPasswordResetEmail('user@example.test', 'tok123', 'Test User');

    expect(createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.test',
      port: 587,
      secure: false,
      auth: { user: 'mailer', pass: 'not-a-real-secret' },
    });
    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe('user@example.test');
    expect(mail.text).toContain('https://hms.example.test/?resetToken=tok123');
    expect(result).toEqual(expect.objectContaining({ attempted: true, delivered: true }));
  });

  it('escapes the recipient name in the HTML body', async () => {
    sendMail.mockResolvedValue({});
    const service = buildService(SMTP_ENV);

    await service.sendPasswordResetEmail(
      'user@example.test',
      'tok',
      '<a href="https://evil.example">Click</a>',
    );

    const mail = sendMail.mock.calls[0][0];
    expect(mail.html).not.toContain('<a href="https://evil.example">');
    expect(mail.html).toContain('&lt;a href=&quot;https://evil.example&quot;&gt;Click&lt;/a&gt;');
  });

  it('uses an implicit-TLS connection on port 465', async () => {
    sendMail.mockResolvedValue({});
    const service = buildService({ ...SMTP_ENV, SMTP_PORT: '465' });

    await service.sendPasswordResetEmail('user@example.test', 'tok');

    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ port: 465, secure: true }));
  });

  it('reports a failed delivery when the SMTP server rejects the message', async () => {
    sendMail.mockRejectedValue(new Error('connection refused'));
    const service = buildService(SMTP_ENV);

    const result = await service.sendPasswordResetEmail('user@example.test', 'tok');

    expect(result).toEqual(expect.objectContaining({ attempted: true, delivered: false }));
  });

  it('does not attempt delivery when SMTP is not configured', async () => {
    const service = buildService({ NODE_ENV: 'production' });

    const result = await service.sendPasswordResetEmail('user@example.test', 'tok');

    expect(createTransport).not.toHaveBeenCalled();
    expect(result).toEqual(expect.objectContaining({ attempted: false, delivered: false }));
  });
});
