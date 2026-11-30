export function formatINR(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function normalizeTableNumber(raw: string | null | undefined): string {
  if (!raw) return 'T-01';
  const cleaned = raw.trim().toUpperCase();
  const digits = cleaned.replace(/[^0-9]/g, '');
  if (digits) {
    return `T-${digits.padStart(2, '0')}`;
  }
  return cleaned.startsWith('T-') ? cleaned : `T-${cleaned}`;
}

export function formatFirestoreTime(ts: any): string {
  if (!ts) return 'Just now';
  const date = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : new Date(ts);
  if (isNaN(date.getTime())) return 'Just now';
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatFirestoreDateTime(ts: any): string {
  if (!ts) return 'Just now';
  const date = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : new Date(ts);
  if (isNaN(date.getTime())) return 'Just now';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function toDateSafe(ts: any): Date {
  if (!ts) return new Date();
  const d = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : new Date(ts);
  return isNaN(d.getTime()) ? new Date() : d;
}

export function buildUpiLink(params: {
  upiId: string;
  upiName: string;
  amount: number;
  orderNote: string;
}): string {
  const pa = encodeURIComponent(params.upiId || 'sarvagya.hotel@okaxis');
  const pn = encodeURIComponent(params.upiName || 'Sarvagya Hotel');
  const am = encodeURIComponent(params.amount.toFixed(2));
  const tn = encodeURIComponent(params.orderNote);
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

function randomToken(length = 10): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint8Array(length);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => chars[b % chars.length]).join('');
  }
  return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

export function generateSlugId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${randomToken(10)}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function generateGuestId(): string {
  return `guest_${Date.now().toString(36)}_${randomToken(12)}`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
