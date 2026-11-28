import type { PaymentMethod, PaymentReceiptRecord, PaymentStatus } from '../types/index.ts';
import { formatInr } from './indianStates.ts';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  gpay: 'Google Pay (UPI)',
  phonepe: 'PhonePe (UPI)',
  upi_app: 'Other UPI Apps',
  upi_qr: 'UPI QR Code',
  netbanking_card: 'Cards / NetBanking',
};

export const PAYMENT_METHOD_LABELS_HI: Record<PaymentMethod, string> = {
  gpay: 'गूगल पे (यूपीआई)',
  phonepe: 'फोनपे (यूपीआई)',
  upi_app: 'अन्य यूपीआई ऐप',
  upi_qr: 'यूपीआई क्यूआर कोड',
  netbanking_card: 'कार्ड / नेटबैंकिंग',
};

export function formatPaymentMethodLabel(method: string, language: 'en' | 'hi' = 'en'): string {
  const key = method.toLowerCase();
  if (language === 'hi') {
    if (key in PAYMENT_METHOD_LABELS_HI) return PAYMENT_METHOD_LABELS_HI[key as PaymentMethod];
    if (key === 'upi') return 'यूपीआई';
    if (key === 'card') return 'कार्ड';
    if (key === 'netbanking') return 'नेटबैंकिंग';
    return method || 'यूपीआई / गेटवे';
  }
  if (key in PAYMENT_METHOD_LABELS) return PAYMENT_METHOD_LABELS[key as PaymentMethod];
  if (key === 'upi') return 'UPI';
  if (key === 'card') return 'Card';
  if (key === 'netbanking') return 'NetBanking';
  return method || 'UPI / Gateway';
}

export function getPaymentStatusLabel(status: PaymentStatus, language: 'en' | 'hi'): string {
  if (language !== 'hi') return status;
  switch (status) {
    case 'Paid':
      return 'भुगतान पूर्ण';
    case 'Processing':
      return 'प्रक्रिया में';
    case 'Failed':
      return 'विफल';
    case 'Expired':
      return 'समाप्त';
    case 'Pending':
    default:
      return 'लंबित';
  }
}

export function getPaymentStatusClasses(status: PaymentStatus): string {
  switch (status) {
    case 'Paid':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'Processing':
      return 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800';
    case 'Failed':
      return 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800';
    case 'Expired':
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700';
    case 'Pending':
    default:
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function downloadDigitalReceipt(receipt: PaymentReceiptRecord): void {
  const paidDate = new Date(receipt.paid_at).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>BijliSense AI — Payment Receipt ${escapeHtml(receipt.receipt_number)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; padding: 32px; margin: 0; }
    .card { max-width: 640px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 28px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 20px; font-weight: 700; color: #0B1F3A; }
    .sub { font-size: 12px; color: #64748b; margin-top: 4px; }
    .badge { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 6px; }
    .amount-box { background: #f1f5f9; border-radius: 8px; padding: 14px 16px; margin-bottom: 20px; }
    .amount-label { font-size: 12px; color: #475569; }
    .amount-value { font-size: 26px; font-weight: 700; color: #0B1F3A; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    td { padding: 10px 0; border-bottom: 1px solid #f1f5f9; }
    td.label { color: #64748b; width: 42%; }
    td.val { font-weight: 600; text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .footer { margin-top: 20px; font-size: 11px; color: #64748b; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <div class="brand">BijliSense AI</div>
        <div class="sub">Verified Electricity Bill Payment Receipt</div>
      </div>
      <div class="badge">PAID &amp; VERIFIED</div>
    </div>
    <div class="amount-box">
      <div class="amount-label">Total Amount Paid</div>
      <div class="amount-value">${escapeHtml(formatInr(receipt.amount_inr))}</div>
    </div>
    <table>
      <tr><td class="label">Receipt Number</td><td class="val">${escapeHtml(receipt.receipt_number)}</td></tr>
      <tr><td class="label">Electricity Provider</td><td class="val">${escapeHtml(receipt.provider_name)}</td></tr>
      <tr><td class="label">Consumer / Account No.</td><td class="val">${escapeHtml(receipt.consumer_number)}</td></tr>
      <tr><td class="label">Billing Month</td><td class="val">${escapeHtml(receipt.billing_month)}</td></tr>
      <tr><td class="label">Gateway Transaction Ref</td><td class="val">${escapeHtml(receipt.provider_payment_id)}</td></tr>
      <tr><td class="label">Payment Method</td><td class="val">${escapeHtml(formatPaymentMethodLabel(receipt.payment_method))}</td></tr>
      <tr><td class="label">Payment Timestamp</td><td class="val">${escapeHtml(paidDate)}</td></tr>
    </table>
    <div class="footer">
      This receipt was generated after server-side gateway verification and transaction recording. Keep this receipt number for your household billing records.
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${receipt.receipt_number.toLowerCase()}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
