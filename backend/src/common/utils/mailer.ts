import nodemailer from 'nodemailer';
import { config } from '../../config.js';

// Lazy-initialised — only created if EMAIL_HOST is set.
let _transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function getTransporter() {
  if (_transporter) return _transporter;
  if (!config.SMTP_HOST) return null;

  _transporter = nodemailer.createTransport({
    host:   config.SMTP_HOST,
    port:   config.SMTP_PORT,
    secure: config.SMTP_SECURE === 'true',
    auth:   config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
  });
  return _transporter;
}

interface MailOptions {
  to: string | string[];
  subject: string;
  html: string;
}

export async function sendMail(opts: MailOptions): Promise<boolean> {
  const transport = getTransporter();
  if (!transport) {
    console.warn('[mailer] SMTP_HOST not configured — email skipped:', opts.subject);
    return false;
  }
  try {
    await transport.sendMail({ from: config.SMTP_FROM, ...opts });
    return true;
  } catch (err) {
    console.error('[mailer] Failed to send email:', err);
    return false;
  }
}

// ── Email templates ───────────────────────────────────────────────────────────

interface SalaryPaidEmailData {
  staffName:    string;
  salaryMonth:  string; // e.g. "May 2026"
  baseSalary:   string;
  adjustments:  { type: 'bonus' | 'deduction'; amount: string; reason: string }[];
  finalAmount:  string;
  paidAt:       string;
  currency:     string;
}

export function buildSalaryPaidEmail(d: SalaryPaidEmailData): string {
  const adjRows = d.adjustments.length
    ? d.adjustments.map((a) => `
        <tr>
          <td style="padding:6px 12px;border-bottom:1px solid #f0f0f0;color:${a.type === 'bonus' ? '#16a34a' : '#dc2626'}">
            ${a.type === 'bonus' ? '+ Bonus' : '− Deduction'}
          </td>
          <td style="padding:6px 12px;border-bottom:1px solid #f0f0f0;text-align:right;font-weight:600;color:${a.type === 'bonus' ? '#16a34a' : '#dc2626'}">
            ${a.type === 'bonus' ? '+' : '-'}${d.currency}${a.amount}
          </td>
          <td style="padding:6px 12px;border-bottom:1px solid #f0f0f0;color:#6b7280;font-size:13px">
            ${a.reason}
          </td>
        </tr>`).join('')
    : `<tr><td colspan="3" style="padding:8px 12px;color:#9ca3af;font-style:italic">No adjustments</td></tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <div style="max-width:560px;margin:40px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.08)">
    <div style="background:#1d4ed8;padding:28px 32px">
      <h1 style="margin:0;color:#fff;font-size:20px;font-weight:700">Salary Credited ✓</h1>
      <p style="margin:4px 0 0;color:#bfdbfe;font-size:14px">${d.salaryMonth}</p>
    </div>
    <div style="padding:28px 32px">
      <p style="margin:0 0 20px;color:#374151;font-size:15px">Hi <strong>${d.staffName}</strong>,</p>
      <p style="margin:0 0 20px;color:#6b7280;font-size:14px">Your salary for <strong>${d.salaryMonth}</strong> has been processed.</p>

      <table style="width:100%;border-collapse:collapse;margin-bottom:20px;font-size:14px">
        <tr style="background:#f9fafb">
          <td style="padding:8px 12px;font-weight:600;color:#374151;border-bottom:1px solid #e5e7eb">Base Salary</td>
          <td style="padding:8px 12px;text-align:right;font-weight:600;color:#374151;border-bottom:1px solid #e5e7eb" colspan="2">${d.currency}${d.baseSalary}</td>
        </tr>
        ${adjRows}
        <tr style="background:#eff6ff">
          <td style="padding:10px 12px;font-weight:700;color:#1d4ed8;font-size:15px">Final Amount</td>
          <td style="padding:10px 12px;text-align:right;font-weight:700;color:#1d4ed8;font-size:16px" colspan="2">${d.currency}${d.finalAmount}</td>
        </tr>
      </table>

      <p style="margin:0;color:#9ca3af;font-size:12px">Paid on ${d.paidAt}</p>
    </div>
    <div style="padding:16px 32px;background:#f9fafb;border-top:1px solid #f3f4f6">
      <p style="margin:0;color:#9ca3af;font-size:12px">This is an automated message from Restaurant OS. Do not reply.</p>
    </div>
  </div>
</body>
</html>`;
}

interface SalaryAlertEmailData {
  recipientName: string;
  alerts: { staffName: string; salaryMonth: string; dueDate: string; isOverdue: boolean }[];
  restaurantName: string;
}

export function buildSalaryAlertEmail(d: SalaryAlertEmailData): string {
  const rows = d.alerts.map((a) => `
    <tr>
      <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;color:#374151">${a.staffName}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;color:#374151">${a.salaryMonth}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;color:#374151">${a.dueDate}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0">
        <span style="background:${a.isOverdue ? '#fee2e2' : '#fef3c7'};color:${a.isOverdue ? '#dc2626' : '#d97706'};padding:2px 8px;border-radius:9999px;font-size:12px;font-weight:600">
          ${a.isOverdue ? 'OVERDUE' : 'DUE TODAY'}
        </span>
      </td>
    </tr>`).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <div style="max-width:600px;margin:40px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.08)">
    <div style="background:#dc2626;padding:24px 32px">
      <h1 style="margin:0;color:#fff;font-size:18px;font-weight:700">⚠ Salary Alert — ${d.restaurantName}</h1>
    </div>
    <div style="padding:24px 32px">
      <p style="margin:0 0 16px;color:#374151;font-size:15px">Hi <strong>${d.recipientName}</strong>, the following salary payments require attention:</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px">
        <thead>
          <tr style="background:#f9fafb">
            <th style="padding:8px 12px;text-align:left;font-weight:600;color:#6b7280;border-bottom:2px solid #e5e7eb">Staff</th>
            <th style="padding:8px 12px;text-align:left;font-weight:600;color:#6b7280;border-bottom:2px solid #e5e7eb">Month</th>
            <th style="padding:8px 12px;text-align:left;font-weight:600;color:#6b7280;border-bottom:2px solid #e5e7eb">Due Date</th>
            <th style="padding:8px 12px;text-align:left;font-weight:600;color:#6b7280;border-bottom:2px solid #e5e7eb">Status</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="margin:20px 0 0;color:#6b7280;font-size:13px">Please process these payments as soon as possible via the Salary Dashboard.</p>
    </div>
  </div>
</body>
</html>`;
}
