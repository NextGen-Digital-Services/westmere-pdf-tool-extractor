"use client";

import { Crosshair } from "lucide-react";
import { FIELD_LABELS } from "@/lib/constants";
import { computeCertificateStatus } from "@/lib/statusUtils";
import { CertificateFieldKey, CertificateRecord } from "@/types/certificate";
import { EditableCell } from "./EditableCell";
import { StatusBadge } from "./StatusBadge";

const FIELD_KEYS: CertificateFieldKey[] = [
  "certificateName",
  "certificateNo",
  "issuedDate",
  "expiryDate",
];

interface SourceViewerSidebarProps {
  record: CertificateRecord;
  activeField: CertificateFieldKey | null;
  mobileVisible: boolean;
  onSelectField: (key: CertificateFieldKey) => void;
  onEditField: (
    recordId: string,
    field: CertificateFieldKey,
    newValue: string
  ) => void;
}

export function SourceViewerSidebar({
  record,
  activeField,
  mobileVisible,
  onSelectField,
  onEditField,
}: SourceViewerSidebarProps) {
  const status = computeCertificateStatus(record.expiryDate);

  return (
    <aside
      className={`w-full md:w-[360px] lg:w-[400px] shrink-0 overflow-y-auto bg-[#FAF8F4] p-4 ${
        mobileVisible ? "block" : "hidden md:block"
      }`}
    >
      <div className="flex items-center justify-between border-b border-[#DDD6C7] pb-3">
        <div>
          <h3 className="font-serif text-base font-bold text-[#0B1F3A]">
            Extracted Fields
          </h3>
          <p className="text-xs text-[#5A6472]">
            Click a field to locate it on the page, or edit inline.
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      <div className="mt-4 space-y-3">
        {FIELD_KEYS.map((key) => {
          const field = record[key];
          const isSelected = activeField === key;
          return (
            <div
              key={key}
              onClick={() => onSelectField(key)}
              className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                isSelected
                  ? "border-[#0B1F3A] bg-white ring-2 ring-[#C9A24B]"
                  : "border-[#DDD6C7] bg-white hover:border-[#C9A24B]"
              }`}
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#5A6472]">
                  {FIELD_LABELS[key]}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-[#F5F1E8] px-1.5 py-0.5 text-[10px] font-semibold text-[#0B1F3A]">
                    {field.confidence}
                  </span>
                  {field.box && (
                    <span
                      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#A8832E]"
                      title={`Found on page ${field.box.pageNumber}`}
                    >
                      <Crosshair className="h-3 w-3" />
                      p.{field.box.pageNumber}
                    </span>
                  )}
                </div>
              </div>
              <EditableCell
                field={field}
                label={FIELD_LABELS[key]}
                onSave={(v) => onEditField(record.id, key, v)}
              />
            </div>
          );
        })}
      </div>
    </aside>
  );
}
