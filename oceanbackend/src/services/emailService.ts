import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import { withRetry } from '../utils/retry';

dotenv.config();

const createTransporter = () => {
  if (process.env.EMAIL_SERVICE === 'gmail' || process.env.SMTP_HOST) {
    return nodemailer.createTransport({
      service: process.env.EMAIL_SERVICE || undefined,
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD,
      },
    });
  }

  return nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    auth: {
      user: process.env.EMAIL_USER || 'test@ethereal.email',
      pass: process.env.EMAIL_PASSWORD || 'test',
    },
  });
};

export interface EmailNotificationData {
  type: string;
  location: { lat: number; lng: number };
  severity: number;
  description?: string;
  reportedBy: string;
  reportId: string;
}

export const sendHazardNotificationEmail = async (data: EmailNotificationData): Promise<boolean> => {
  try {
    const oceanAuthorityEmail = process.env.OCEAN_AUTHORITY_EMAIL;

    if (!oceanAuthorityEmail) {
      console.warn('OCEAN_AUTHORITY_EMAIL not configured in .env file');
      return false;
    }

    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
      console.warn('   Please add EMAIL_USER and EMAIL_PASSWORD to your .env file');
      return false;
    }

    const transporter = createTransporter();

    const severityLabel = data.severity <= 3 ? 'Low' : data.severity <= 6 ? 'Medium' : data.severity <= 8 ? 'High' : 'Critical';
    const googleMapsLink = `https://www.google.com/maps?q=${data.location.lat},${data.location.lng}`;

    const mailOptions = {
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER || 'noreply@oceanguard.com',
      to: oceanAuthorityEmail,
      subject: ` New Ocean Hazard Report: ${data.type} - ${severityLabel} Severity`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background-color: #1e40af; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
            .content { background-color: #f9fafb; padding: 20px; border: 1px solid #e5e7eb; }
            .footer { background-color: #f3f4f6; padding: 15px; text-align: center; font-size: 12px; color: #6b7280; border-radius: 0 0 8px 8px; }
            .severity-high { color: #dc2626; font-weight: bold; }
            .severity-medium { color: #f59e0b; font-weight: bold; }
            .severity-low { color: #10b981; font-weight: bold; }
            .button { display: inline-block; padding: 10px 20px; background-color: #2563eb; color: white; text-decoration: none; border-radius: 5px; margin-top: 10px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>New Ocean Hazard Report</h1>
            </div>
            <div class="content">
              <h2>Hazard Details</h2>
              <p><strong>Type:</strong> ${data.type}</p>
              <p><strong>Severity:</strong> <span class="severity-${data.severity <= 6 ? 'medium' : 'high'}">${severityLabel} (${data.severity}/10)</span></p>
              <p><strong>Location:</strong> ${data.location.lat.toFixed(4)}°N, ${data.location.lng.toFixed(4)}°E</p>
              <p><strong>Reported By:</strong> ${data.reportedBy}</p>
              ${data.description ? `<p><strong>Description:</strong> ${data.description}</p>` : ''}
              <p><strong>Report ID:</strong> ${data.reportId}</p>
              
              <a href="${googleMapsLink}" class="button">View on Google Maps</a>
              
              <hr style="margin: 20px 0; border: none; border-top: 1px solid #e5e7eb;">
              
              <p style="font-size: 12px; color: #6b7280;">
                This is an automated notification from OceanGuard. Please review this report and take appropriate action.
              </p>
            </div>
            <div class="footer">
              <p>OceanGuard Hazard Monitoring System</p>
              <p>This email was automatically generated. Please do not reply.</p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `
New Ocean Hazard Report

Type: ${data.type}
Severity: ${severityLabel} (${data.severity}/10)
Location: ${data.location.lat.toFixed(4)}°N, ${data.location.lng.toFixed(4)}°E
Reported By: ${data.reportedBy}
${data.description ? `Description: ${data.description}` : ''}
Report ID: ${data.reportId}

View on Google Maps: ${googleMapsLink}

This is an automated notification from OceanGuard.
      `,
    };

    await withRetry(() => transporter.sendMail(mailOptions), {
      label: 'sendHazardNotificationEmail',
      retries: 3,
      // SMTP errors expose a numeric `responseCode`; retry transient (4xx) ones.
      shouldRetry: (err: any) => {
        const code = err?.responseCode;
        return code === undefined || (code >= 400 && code < 500) || code >= 500;
      },
    });
    return true;
  } catch (error: any) {
    console.error(' Error sending email:', error.message || error);
    return false;
  }
};

export const sendEmail = async (to: string, subject: string, html: string): Promise<boolean> => {
  try {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
      return false;
    }

    const transporter = createTransporter();

    const mailOptions = {
      from: `"OceanGuard Alert System" <${process.env.EMAIL_USER || 'noreply@oceanguard.com'}>`,
      to,
      subject,
      html,
    };
    await withRetry(() => transporter.sendMail(mailOptions), {
      label: `sendEmail ${to}`,
      retries: 3,
      shouldRetry: () => true,
    });
    console.log(` Email sent successfully to ${to}`);
    return true;
  } catch (error: any) {
    console.error(`Error sending email to ${to}:`, error.message);
    return false;
  }
};

/** Minimal branded wrapper around arbitrary inner HTML for transactional mail. */
const wrapTemplate = (heading: string, bodyHtml: string): string => `
  <!DOCTYPE html>
  <html>
  <head><meta charset="utf-8" /></head>
  <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; background:#f3f4f6; padding:24px;">
    <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;">
      <div style="background:#1e40af;color:#fff;padding:20px;"><h1 style="margin:0;font-size:20px;">${heading}</h1></div>
      <div style="padding:24px;">${bodyHtml}</div>
      <div style="background:#f3f4f6;padding:15px;text-align:center;font-size:12px;color:#6b7280;">
        OceanGuard Hazard Monitoring System &middot; automated message, please do not reply.
      </div>
    </div>
  </body>
  </html>
`;

const buttonHtml = (href: string, label: string): string =>
  `<a href="${href}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;margin:12px 0;">${label}</a>`;

/** Email a verification link to a newly-registered user. */
export const sendVerificationEmail = async (
  to: string,
  name: string,
  verifyUrl: string
): Promise<boolean> => {
  const html = wrapTemplate(
    'Verify your email',
    `<p>Hi ${name},</p>
     <p>Welcome to OceanGuard! Please confirm your email address to activate all features.</p>
     ${buttonHtml(verifyUrl, 'Verify Email')}
     <p style="font-size:13px;color:#6b7280;">Or paste this link into your browser:<br>${verifyUrl}</p>
     <p style="font-size:13px;color:#6b7280;">This link expires in 24 hours. If you didn't create this account, you can ignore this email.</p>`
  );
  return sendEmail(to, 'Verify your OceanGuard email', html);
};

/** Email a password-reset link. */
export const sendPasswordResetEmail = async (
  to: string,
  name: string,
  resetUrl: string
): Promise<boolean> => {
  const html = wrapTemplate(
    'Reset your password',
    `<p>Hi ${name},</p>
     <p>We received a request to reset your OceanGuard password. Click below to choose a new one.</p>
     ${buttonHtml(resetUrl, 'Reset Password')}
     <p style="font-size:13px;color:#6b7280;">Or paste this link into your browser:<br>${resetUrl}</p>
     <p style="font-size:13px;color:#6b7280;">This link expires in 1 hour. If you didn't request a reset, your password is unchanged and you can ignore this email.</p>`
  );
  return sendEmail(to, 'Reset your OceanGuard password', html);
};
