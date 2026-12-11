import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Escapes text for safe interpolation into HTML content and attribute values. */
function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmailSendResult {
  attempted: boolean;
  delivered: boolean;
  message: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  // In-memory holder for testing/development inspection
  public lastDispatch?: {
    to: string;
    resetUrl: string;
    token: string;
    timestamp: Date;
  };

  constructor(private readonly configService: ConfigService) {}

  /**
   * Resolves the authoritative frontend base URL for secure reset links.
   * Strips untrusted trailing slashes and rejects untrusted Host headers.
   */
  public getFrontendBaseUrl(): string {
    const rawUrl =
      this.configService.get<string>('FRONTEND_URL') ||
      this.configService.get<string>('frontend.url') ||
      'http://localhost:5173';

    // Handle comma-separated origins if configured (e.g. "http://localhost:5173,http://localhost:3000")
    const primaryUrl = rawUrl.split(',')[0].trim();
    return primaryUrl.replace(/\/+$/, '');
  }

  /**
   * Constructs the secure password reset link for the given token.
   */
  public buildResetUrl(token: string): string {
    const baseUrl = this.getFrontendBaseUrl();
    return `${baseUrl}/?resetToken=${encodeURIComponent(token)}`;
  }

  /**
   * Sends the password reset instructions to the user's registered email.
   * Uses SMTP if configured; otherwise safely logs instructions in non-production.
   */
  async sendPasswordResetEmail(
    toEmail: string,
    rawToken: string,
    recipientName?: string,
  ): Promise<EmailSendResult> {
    const resetUrl = this.buildResetUrl(rawToken);
    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production';

    const smtpHost = this.configService.get<string>('SMTP_HOST');
    const smtpPort = this.configService.get<string>('SMTP_PORT');
    const smtpUser = this.configService.get<string>('SMTP_USER');
    const smtpPass = this.configService.get<string>('SMTP_PASS');
    const smtpFrom =
      this.configService.get<string>('SMTP_FROM') ||
      'Inbox Health Security <security@inboxhealth.org>';

    // Store in dev/test inspection reference
    this.lastDispatch = {
      to: toEmail,
      resetUrl,
      token: rawToken,
      timestamp: new Date(),
    };

    const hasSmtpConfig = Boolean(smtpHost && smtpUser && smtpPass);

    if (hasSmtpConfig) {
      try {
        // Dynamic require if nodemailer is available in deployment
        const nodemailer = require('nodemailer');
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port: Number(smtpPort) || 587,
          secure: Number(smtpPort) === 465,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
        });

        await transporter.sendMail({
          from: smtpFrom,
          to: toEmail,
          subject: 'Action Required: Reset Your Healthcare Portal Password',
          text: `Hello ${recipientName || 'User'},\n\nA password reset request was received for your account. Please use the following secure link within 15 minutes to reset your password:\n\n${resetUrl}\n\nIf you did not request this, please disregard this email or notify your hospital administrator immediately.`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; rounded: 8px;">
              <h2 style="color: #0369a1;">Inbox Health System</h2>
              <p>Hello <strong>${escapeHtml(recipientName || 'User')}</strong>,</p>
              <p>A password reset request was initiated for your institutional account.</p>
              <p style="margin: 25px 0;">
                <a href="${escapeHtml(resetUrl)}"style="background-color: #0284c7; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
                  Reset Your Password
                </a>
              </p>
              <p style="font-size: 13px; color: #64748b;">
                This link will expire in 15 minutes. For security reasons, single-use rules apply.
              </p>
              <p style="font-size: 12px; color: #94a3b8; margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 15px;">
                If you did not request a password reset, please contact your hospital administrator immediately.
              </p>
            </div>
          `,
        });

        this.logger.log(`Password reset email successfully dispatched to ${toEmail}`);
        return {
          attempted: true,
          delivered: true,
          message: 'Password reset email sent via configured SMTP provider.',
        };
      } catch (err: any) {
        this.logger.error(`SMTP delivery error for ${toEmail}: ${err.message}`);
        return {
          attempted: true,
          delivered: false,
          message: `Failed to deliver email via SMTP: ${err.message}`,
        };
      }
    }

    // SMTP not configured:
    if (!isProduction) {
      this.logger.log(
        `[EmailService:Development] Password reset token generated for ${toEmail}. Reset URL: ${resetUrl}`,
      );
    } else {
      this.logger.warn(
        `[EmailService:Production] SMTP provider is not configured. Email delivery was not attempted for password reset.`,
      );
    }

    return {
      attempted: false,
      delivered: false,
      message:
        'SMTP provider not configured. Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS to enable live email delivery.',
    };
  }
}

