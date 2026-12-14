"use client";

import { useState } from "react";
import { AlertTriangle, Pencil } from "lucide-react";
import { fieldNeedsReview } from "@/lib/statusUtils";
import { ExtractedField } from "@/types/certificate";

interface EditableCellProps {
  field: ExtractedField;
  label: string;
  onSave: (newValue: string) => void;
}

export function EditableCell({ field, label, onSave }: EditableCellProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(field.value);

  const startEditing = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraft(field.value);
    setEditing(true);
  };

  const commit = () => {
    setEditing(false);
    if (draft.trim() !== field.value.trim()) {
      onSave(draft);
    }
  };

  if (editing) {
    return (
      <input
        type="text"
        autoFocus
        value={draft}
        aria-label={`Edit ${label}`}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setDraft(field.value);
            setEditing(false);
          }
        }}
        className="w-full min-w-[120px] rounded-md border border-[#C9A24B] bg-white px-2 py-1 text-sm text-[#0B1F3A] focus:outline-none"
      />
    );
  }

  const isEmpty = !field.value.trim();
  const needsReview = fieldNeedsReview(field);

  return (
    <button
      type="button"
      onClick={startEditing}
      title="Click to edit"
      className="group flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left hover:bg-[#F5F1E8]"
    >
      <span
        className={
          isEmpty
            ? "text-xs italic text-[#8A94A3]"
            : "text-sm text-[#132238] break-words"
        }
      >
        {isEmpty ? "Not found" : field.value}
      </span>

      {field.note && !field.edited && (
        <span className="shrink-0 text-[10px] text-[#8A94A3]" title={field.rule}>
          ({field.note})
        </span>
      )}

      {field.edited && (
        <span
          className="inline-flex shrink-0 items-center rounded bg-[#EEF2F7] px-1.5 py-0.5 text-[10px] font-semibold text-[#0B1F3A]"
          title="Manually edited"
        >
          Edited
        </span>
      )}

      {needsReview && (
        <span
          className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E]"
          title="Missing or low confidence — click to review"
        >
          <AlertTriangle className="h-2.5 w-2.5" />
          Review
        </span>
      )}

      <Pencil
        className="ml-auto h-3 w-3 shrink-0 text-[#8A94A3] opacity-0 group-hover:opacity-100"
        aria-hidden="true"
      />
    </button>
  );
}
