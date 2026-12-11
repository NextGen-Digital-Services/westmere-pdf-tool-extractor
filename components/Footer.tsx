import { Lock } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-[#DDD6C7] bg-[#EFE9DC] py-4 pb-20 md:pb-4">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex items-center justify-center gap-2 text-xs text-[#4A5565] text-center">
        <Lock className="h-3.5 w-3.5 text-[#0B1F3A] shrink-0" aria-hidden="true" />
        <span>
          100% private: all PDF parsing and OCR happen locally in your browser — files never leave your device.
        </span>
      </div>
    </footer>
  );
}
