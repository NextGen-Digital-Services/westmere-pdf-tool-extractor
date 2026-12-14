"use client";

import { computeCertificateStatus, recordNeedsReview } from "@/lib/statusUtils";
import { CertificateRecord, ProcessedFileItem } from "@/types/certificate";
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  FileText,
  Flag,
  HelpCircle,
  Infinity as InfinityIcon,
  XCircle,
} from "lucide-react";

interface StatsStripProps {
  files: ProcessedFileItem[];
  records: CertificateRecord[];
  hydrated: boolean;
}

export function StatsStrip({ files, records, hydrated }: StatsStripProps) {
  const filesProcessed = files.filter((f) => f.status === "done").length;
  let validCount = 0;
  let expiringCount = 0;
  let expiredCount = 0;
  let noExpiryCount = 0;
  let unknownCount = 0;

  for (const rec of records) {
    const status = computeCertificateStatus(rec.expiryDate);
    if (status === "Valid") validCount++;
    else if (status === "Expiring Soon") expiringCount++;
    else if (status === "Expired") expiredCount++;
    else if (status === "No Expiry") noExpiryCount++;
    else unknownCount++;
  }

  const stats = [
    {
      label: "Files processed",
      value: filesProcessed,
      icon: FileText,
      tone: "text-[#0B1F3A] bg-[#EEF2F7]",
    },
    {
      label: "Certificates found",
      value: records.length,
      icon: FileCheck2,
      tone: "text-[#0B1F3A] bg-[#F6EFE0]",
    },
    {
      label: "Valid",
      value: validCount,
      icon: CheckCircle2,
      tone: "text-[#166534] bg-[#DCFCE7]",
    },
    {
      label: "Expiring soon",
      value: expiringCount,
      icon: AlertTriangle,
      tone: "text-[#92400E] bg-[#FEF3C7]",
    },
    {
      label: "Expired",
      value: expiredCount,
      icon: XCircle,
      tone: "text-[#991B1B] bg-[#FEE2E2]",
    },
    {
      label: "No expiry",
      value: noExpiryCount,
      icon: InfinityIcon,
      tone: "text-[#3730A3] bg-[#E0E7FF]",
    },
    {
      label: "Unknown",
      value: unknownCount,
      icon: HelpCircle,
      tone: "text-[#374151] bg-[#E5E7EB]",
    },
    {
      label: "Needs review",
      value: records.filter(recordNeedsReview).length,
      icon: Flag,
      tone: "text-[#92400E] bg-[#FEF3C7]",
    },
  ];

  return (
    <section aria-label="Extraction summary">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="rounded-xl border border-[#DDD6C7] bg-white px-4 py-3 flex items-center gap-3 shadow-xs"
            >
              <div
                className={`h-9 w-9 shrink-0 rounded-lg flex items-center justify-center ${item.tone}`}
                aria-hidden="true"
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                {hydrated ? (
                  <p className="text-xl font-bold text-[#0B1F3A] leading-tight tabular-nums">
                    {item.value}
                  </p>
                ) : (
                  <div className="h-6 w-10 animate-pulse rounded bg-[#E8E2D5]" />
                )}
                <p className="text-xs font-medium text-[#5A6472] truncate">
                  {item.label}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
