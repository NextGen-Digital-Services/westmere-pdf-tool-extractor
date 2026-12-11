import { ShieldCheck } from "lucide-react";

export function Header() {
  return (
    <header className="bg-[#0B1F3A] text-white border-b-2 border-[#C9A24B]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#C9A24B] text-[#0B1F3A]"
            aria-hidden="true"
          >
            <ShieldCheck className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <h1 className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-white leading-tight">
              CertScan
            </h1>
            <p className="text-xs sm:text-sm text-[#D6DCE5] truncate">
              Instant certificate extraction &amp; expiry audit — text &amp; scanned PDFs
            </p>
          </div>
        </div>
        <span className="hidden sm:inline-flex items-center rounded-full border border-[#C9A24B]/50 bg-[#132C4E] px-3 py-1 text-xs font-medium text-[#EBD69C] shrink-0">
          100% In-Browser OCR
        </span>
      </div>
    </header>
  );
}
