import { cn } from "@/lib/utils";

export type MemberStatus = "active" | "expiring" | "expired" | "frozen" | "inactive";

const STATUS_STYLES: Record<MemberStatus, { bg: string; text: string; label: string }> = {
  active: { bg: "bg-[#E7F6D5]", text: "text-[#2F5A0B]", label: "Active" },
  expiring: { bg: "bg-[#FFF1DC]", text: "text-[#8A4B00]", label: "Expiring" },
  expired: { bg: "bg-[#FDE4E4]", text: "text-[#A11B1B]", label: "Expired" },
  frozen: { bg: "bg-[#E3EEFF]", text: "text-[#1F4FA3]", label: "Frozen" },
  inactive: { bg: "bg-[#F4F5F7]", text: "text-[#5B6472]", label: "Inactive" },
};

export function StatusBadge({ status, className }: { status: MemberStatus; className?: string }) {
  const s = STATUS_STYLES[status] ?? STATUS_STYLES.inactive;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold",
        s.bg,
        s.text,
        className
      )}
    >
      {s.label}
    </span>
  );
}
