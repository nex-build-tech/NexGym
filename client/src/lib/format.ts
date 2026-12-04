import { format, parseISO } from "date-fns";
import { toZonedTime } from "date-fns-tz";

export const IST_TIMEZONE = "Asia/Kolkata";

export function formatINR(amount: number | string | null | undefined, showDecimals = false): string {
  const num = typeof amount === "number" ? amount : Number(amount ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function maskIndianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return phone;
  const last10 = digits.slice(-10);
  return `+91 ${last10.slice(0, 5)} ${last10.slice(5)}`;
}

export function normalizeIndianPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]/.test(digits)) return digits;
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  return null;
}

export function formatIST(dateInput: string | Date, pattern = "dd MMM yyyy"): string {
  try {
    const date = typeof dateInput === "string" ? parseISO(dateInput) : dateInput;
    const zoned = toZonedTime(date, IST_TIMEZONE);
    return format(zoned, pattern);
  } catch {
    return String(dateInput);
  }
}
