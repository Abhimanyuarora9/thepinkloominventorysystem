// Sends invoices by email via SMTP. Configure via server/.env:
//   SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, MAIL_FROM, MAIL_FROM_NAME
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const nodemailer = require('nodemailer');

const SMTP_HOST = process.env.SMTP_HOST;
const SMTP_PORT = Number(process.env.SMTP_PORT) || 587;
const SMTP_SECURE = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : SMTP_PORT === 465;
const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASS = process.env.SMTP_PASS;
const MAIL_FROM = process.env.MAIL_FROM || 'sales@pinkloomhome.com';
const MAIL_FROM_NAME = process.env.MAIL_FROM_NAME || 'The Pink Loom';

let transporter = null;
function getTransporter() {
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error('Email is not configured — set SMTP_HOST, SMTP_USER and SMTP_PASS in server/.env');
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE, // true for port 465, false for 587/25 (STARTTLS)
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
  }
  return transporter;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function money(n, currency) {
  return `${currency} ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function invoiceEmailHtml(inv, items, currency) {
  const rows = items.map((it) => `
    <tr>
      <td style="padding:8px 10px;border-bottom:1px solid #efe0e5;">${escapeHtml(it.product_name)}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #efe0e5;text-align:right;">${it.qty}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #efe0e5;text-align:right;">${money(it.unit_price, currency)}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #efe0e5;text-align:right;">${money(it.line_total, currency)}</td>
    </tr>`).join('');

  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#3a2530;">
    <div style="background:linear-gradient(135deg,#c17a8f,#a85d74);padding:22px 26px;border-radius:12px 12px 0 0;">
      <div style="color:#ffffff;font-size:22px;font-weight:bold;">The Pink Loom</div>
      <div style="color:#f3dbe1;font-size:12px;letter-spacing:1px;">A &amp; S HERITAGE TRADING FZ-LLC</div>
    </div>
    <div style="border:1px solid #efe0e5;border-top:none;padding:22px 26px;border-radius:0 0 12px 12px;">
      <table style="width:100%;margin-bottom:18px;"><tr>
        <td>
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#c9a44c;">Invoice</div>
          <div style="font-size:18px;font-weight:bold;">${escapeHtml(inv.invoice_no)}</div>
          <div style="font-size:12px;color:#9a8790;">${new Date(inv.created_at).toLocaleString()}</div>
        </td>
        <td style="text-align:right;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#c9a44c;">Status</div>
          <div style="font-size:14px;text-transform:capitalize;">${escapeHtml(inv.status)}</div>
        </td>
      </tr></table>

      <div style="margin-bottom:16px;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#c9a44c;">Billed To</div>
        <div style="font-size:14px;font-weight:bold;">${escapeHtml(inv.customer_name || 'Walk-in')}</div>
        ${inv.customer_phone ? `<div style="font-size:12px;color:#9a8790;">${escapeHtml(inv.customer_phone)}</div>` : ''}
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
        <thead>
          <tr style="background:#faecef;">
            <th style="padding:8px 10px;text-align:left;font-size:11px;text-transform:uppercase;color:#a85d74;">Item</th>
            <th style="padding:8px 10px;text-align:right;font-size:11px;text-transform:uppercase;color:#a85d74;">Qty</th>
            <th style="padding:8px 10px;text-align:right;font-size:11px;text-transform:uppercase;color:#a85d74;">Unit Price</th>
            <th style="padding:8px 10px;text-align:right;font-size:11px;text-transform:uppercase;color:#a85d74;">Amount</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <table style="margin-left:auto;width:260px;">
        ${inv.discount > 0 ? `<tr><td style="font-size:13px;padding:3px 0;">Discount</td><td style="font-size:13px;padding:3px 0;text-align:right;">− ${money(inv.discount, currency)}</td></tr>` : ''}
        <tr><td style="font-size:13px;padding:3px 0;">Base Price</td><td style="font-size:13px;padding:3px 0;text-align:right;">${money(inv.subtotal, currency)}</td></tr>
        <tr><td style="font-size:13px;padding:3px 0;">VAT (${inv.tax_rate}%) incl.</td><td style="font-size:13px;padding:3px 0;text-align:right;">${money(inv.tax_amount, currency)}</td></tr>
        <tr><td style="font-size:17px;font-weight:bold;border-top:2px solid #e6d199;padding-top:8px;color:#a85d74;">Total</td><td style="font-size:17px;font-weight:bold;border-top:2px solid #e6d199;padding-top:8px;text-align:right;color:#a85d74;">${money(inv.total, currency)}</td></tr>
      </table>

      <div style="margin-top:24px;padding-top:16px;border-top:1px solid #efe0e5;font-size:12px;color:#9a8790;line-height:1.6;">
        <div style="font-weight:bold;color:#3a2530;margin-bottom:4px;">Bank Details for Payment</div>
        <div>Bank Name: Mashreq Bank PSC</div>
        <div>Account Name: A &amp; S Heritage Trading FZ-LLC</div>
        <div>Account Number: 019102221659</div>
        <div>IBAN: AE830330000019102221659</div>
      </div>

      <div style="margin-top:20px;text-align:center;color:#9a8790;font-size:12px;font-style:italic;">
        Thank you for choosing The Pink Loom
      </div>
    </div>
  </div>`;
}

async function sendInvoiceEmail({ to, inv, items, currency }) {
  const transport = getTransporter();
  await transport.sendMail({
    from: `"${MAIL_FROM_NAME}" <${MAIL_FROM}>`,
    to,
    subject: `Invoice ${inv.invoice_no} — The Pink Loom`,
    html: invoiceEmailHtml(inv, items, currency || 'AED'),
  });
}

module.exports = { sendInvoiceEmail };
