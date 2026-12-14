import { CertificateStatus } from "@/types/certificate";

interface StatusBadgeProps {
  status: CertificateStatus;
}

const STYLES: Record<CertificateStatus, string> = {
  Valid: "bg-[#DCFCE7] text-[#166534] border-[#86EFAC]",
  "Expiring Soon": "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]",
  Expired: "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]",
  "No Expiry": "bg-[#E0E7FF] text-[#3730A3] border-[#A5B4FC]",
  Unknown: "bg-[#E5E7EB] text-[#374151] border-[#D1D5DB]",
};

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${STYLES[status]}`}
    >
      {status}
    </span>
  );
}
