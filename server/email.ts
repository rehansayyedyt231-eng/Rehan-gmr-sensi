import nodemailer from 'nodemailer';

export type OtpEmailPurpose = 'register' | 'reset_password';

export class EmailNotConfiguredError extends Error {
  public readonly code = 'EMAIL_SERVICE_NOT_CONFIGURED';

  constructor() {
    super(
      'Email OTP service is not configured on the server. Set SMTP_USER and SMTP_PASS (e.g. a Gmail App Password) or RESEND_API_KEY in environment secrets.'
    );
    this.name = 'EmailNotConfiguredError';
  }
}

export function getEmailProviderStatus(): {
  configured: boolean;
  provider: 'resend' | 'smtp' | 'none';
} {
  if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim().length > 0) {
    return { configured: true, provider: 'resend' };
  }
  if (
    process.env.SMTP_USER &&
    process.env.SMTP_USER.trim().length > 0 &&
    process.env.SMTP_PASS &&
    process.env.SMTP_PASS.trim().length > 0
  ) {
    return { configured: true, provider: 'smtp' };
  }
  return { configured: false, provider: 'none' };
}

function buildOtpEmailContent(
  otp: string,
  purpose: OtpEmailPurpose,
  displayName?: string
) {
  const safeName = (displayName || 'Player').replace(/[<>&"']/g, '');
  const isRegister = purpose === 'register';
  const subject = isRegister
    ? 'REHAN GMR AUTO SENSI — Email Verification OTP'
    : 'REHAN GMR AUTO SENSI — Password Reset OTP';
  const heading = isRegister
    ? 'Verify Your Email Address'
    : 'Reset Your Account Password';
  const bodyCopy = isRegister
    ? `Hi ${safeName}, enter this 6-digit verification code on the Sign Up screen to activate your REHAN GMR AUTO SENSI account.`
    : `Hi ${safeName}, enter this 6-digit verification code on the Reset Password screen to set a new password for your REHAN GMR AUTO SENSI account.`;

  const text = [
    subject,
    '',
    bodyCopy,
    '',
    `Your OTP Code: ${otp}`,
    '',
    'This code expires in 10 minutes. Never share it with anyone.',
    'If you did not request this code, you can safely ignore this email.',
  ].join('\n');

  const html = `
    <div style="background-color:#03050b;color:#f8fafc;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;">
      <div style="max-width:480px;margin:0 auto;background:#0a1128;border:1px solid rgba(139,92,246,0.35);border-radius:16px;padding:28px;">
        <p style="margin:0 0 8px 0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#67e8f9;font-weight:700;">
          REHAN GMR AUTO SENSI
        </p>
        <h1 style="margin:0 0 12px 0;font-size:22px;color:#ffffff;">${heading}</h1>
        <p style="margin:0 0 24px 0;font-size:14px;line-height:1.6;color:#cbd5e1;">
          ${bodyCopy}
        </p>
        <div style="background:#040714;border:1px solid rgba(34,211,238,0.45);border-radius:12px;padding:18px;text-align:center;margin-bottom:20px;">
          <span style="display:block;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#94a3b8;margin-bottom:6px;">
            One-Time Passcode (OTP)
          </span>
          <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#ffffff;">
            ${otp}
          </span>
        </div>
        <p style="margin:0;font-size:12px;line-height:1.5;color:#94a3b8;">
          Expires in <strong style="color:#e2e8f0;">10 minutes</strong>. Do not share this code with anyone.
        </p>
      </div>
    </div>
  `;

  return { subject, text, html };
}

export async function sendOtpEmail(params: {
  to: string;
  otp: string;
  purpose: OtpEmailPurpose;
  displayName?: string;
}): Promise<void> {
  const status = getEmailProviderStatus();
  if (!status.configured) {
    throw new EmailNotConfiguredError();
  }

  const { subject, text, html } = buildOtpEmailContent(
    params.otp,
    params.purpose,
    params.displayName
  );

  if (status.provider === 'resend') {
    const apiKey = process.env.RESEND_API_KEY!.trim();
    const from =
      process.env.SMTP_FROM?.trim() || 'REHAN GMR AUTO SENSI <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(
        `Email delivery failed (${res.status}). ${errBody.slice(0, 140) || 'Check RESEND_API_KEY and sender domain.'}`
      );
    }
    return;
  }

  const smtpUser = process.env.SMTP_USER!.trim();
  const smtpPass = process.env.SMTP_PASS!.trim();
  const smtpHost = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const smtpPort = Number(process.env.SMTP_PORT || '465');
  const smtpSecure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : smtpPort === 465;
  const from = process.env.SMTP_FROM?.trim() || `REHAN GMR AUTO SENSI <${smtpUser}>`;

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpSecure,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  await transporter.sendMail({
    from,
    to: params.to,
    subject,
    text,
    html,
  });
}
