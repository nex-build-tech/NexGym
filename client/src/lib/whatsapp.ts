import { normalizeIndianPhone } from "@/lib/format";

/**
 * Formats a phone number into digits with country code (no '+') for Web WhatsApp.
 * Defaults 10-digit Indian numbers to country code 91.
 */
export function formatWhatsAppPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const indian = normalizeIndianPhone(phone);
  if (indian) return `91${indian}`;

  const digits = phone.replace(/\D/g, "");
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return null;
}

/**
 * Builds a Web WhatsApp URL (`web.whatsapp.com/send`) pre-filled with recipient phone and message draft.
 */
export function buildWebWhatsAppUrl(
  phone: string | null | undefined,
  message: string
): string {
  const params = new URLSearchParams();
  const waPhone = formatWhatsAppPhone(phone);
  if (waPhone) {
    params.set("phone", waPhone);
  }
  params.set("text", message);
  return `https://web.whatsapp.com/send?${params.toString()}`;
}

/**
 * Opens Web WhatsApp in a new tab with the pre-filled message draft.
 * Call synchronously from a user click handler to avoid popup blockers.
 */
export function openWebWhatsApp(
  phone: string | null | undefined,
  message: string
): boolean {
  const url = buildWebWhatsAppUrl(phone, message);
  const win = window.open(url, "_blank", "noopener,noreferrer");
  return Boolean(win);
}
