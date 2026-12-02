import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type { OtpPurpose } from './authDb.ts';

export interface MailDeliveryResult {
  deliveryMode: 'smtp' | 'ethereal';
  previewUrl?: string;
}

let cachedSmtpTransport: Transporter | null = null;
let cachedEtherealTransport: Transporter | null = null;

function isLiveSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

async function getTransporter(): Promise<{
  transporter: Transporter;
  mode: 'smtp' | 'ethereal';
  fromAddress: string;
}> {
  if (isLiveSmtpConfigured()) {
    if (!cachedSmtpTransport) {
      const user = process.env.SMTP_USER || '';
      const pass = process.env.SMTP_PASS || '';
      const host =
        process.env.SMTP_HOST ||
        (user.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '');
      const port = Number(process.env.SMTP_PORT || 587);
      const secure = process.env.SMTP_SECURE === 'true' || port === 465;

      if (!host) {
        throw new Error(
          'SMTP_HOST is required when using custom SMTP credentials.'
        );
      }

      cachedSmtpTransport = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      });
    }

    return {
      transporter: cachedSmtpTransport,
      mode: 'smtp',
      fromAddress:
        process.env.SMTP_FROM ||
        `REHAN GMR AUTO SENSI <${process.env.SMTP_USER}>`,
    };
  }

  if (!cachedEtherealTransport) {
    const testAccount = await nodemailer.createTestAccount();
    cachedEtherealTransport = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
  }

  return {
    transporter: cachedEtherealTransport,
    mode: 'ethereal',
    fromAddress: 'REHAN GMR AUTO SENSI <no-reply@rehangmr.app>',
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendOtpEmail(params: {
  to: string;
  otp: string;
  purpose: OtpPurpose;
  displayName: string;
}): Promise<MailDeliveryResult> {
  const { transporter, mode, fromAddress } = await getTransporter();
  const isRegister = params.purpose === 'register';
  const subject = isRegister
    ? 'Verify your REHAN GMR AUTO SENSI account (OTP Code)'
    : 'Reset your REHAN GMR AUTO SENSI password (OTP Code)';
  const heading = isRegister
    ? 'Verify Your Email Address'
    : 'Password Reset Verification Code';
  const description = isRegister
    ? 'Use the 6-digit One-Time Password (OTP) below to complete your REHAN GMR AUTO SENSI registration.'
    : 'Use the 6-digit One-Time Password (OTP) below to reset your REHAN GMR AUTO SENSI account password.';

  const safeName = escapeHtml(params.displayName || 'Player');
  const safeOtp = escapeHtml(params.otp);

  const html = `
    <div style="margin:0;padding:24px;background-color:#03050b;font-family:Arial,Helvetica,sans-serif;color:#e2e8f0;">
      <div style="max-width:480px;margin:0 auto;background:#0a1128;border:1px solid #4c1d95;border-radius:16px;padding:28px;">
        <p style="margin:0 0 8px 0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#22d3ee;font-weight:bold;">
          REHAN GMR AUTO SENSI
        </p>
        <h1 style="margin:0 0 12px 0;font-size:22px;color:#ffffff;">
          ${heading}
        </h1>
        <p style="margin:0 0 18px 0;font-size:14px;line-height:1.5;color:#cbd5e1;">
          Hi ${safeName},<br/>${description}
        </p>
        <div style="margin:20px 0;padding:18px;border-radius:12px;background:#040714;border:1px solid #22d3ee;text-align:center;">
          <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:bold;letter-spacing:8px;color:#22d3ee;">
            ${safeOtp}
          </span>
        </div>
        <p style="margin:0 0 8px 0;font-size:12px;color:#94a3b8;">
          This code expires in <strong>10 minutes</strong>. Never share this OTP with anyone.
        </p>
        <p style="margin:0;font-size:12px;color:#64748b;">
          If you did not request this email, you can safely ignore it.
        </p>
      </div>
    </div>
  `;

  const text = [
    'REHAN GMR AUTO SENSI',
    heading,
    '',
    `Hi ${params.displayName || 'Player'},`,
    description,
    '',
    `Your 6-digit OTP code: ${params.otp}`,
    '',
    'This code expires in 10 minutes. Never share this code with anyone.',
  ].join('\n');

  const info = await transporter.sendMail({
    from: fromAddress,
    to: params.to,
    subject,
    text,
    html,
  });

  if (mode === 'ethereal') {
    const preview = nodemailer.getTestMessageUrl(info);
    return {
      deliveryMode: 'ethereal',
      previewUrl: typeof preview === 'string' ? preview : undefined,
    };
  }

  return { deliveryMode: 'smtp' };
}
