"use client";

import { FileText } from "lucide-react";
import { toast } from "sonner";
import { openQuotationFile, type Quotation } from "@/lib/assets";

export function QuotationFileLink({
  requestId,
  quote,
}: {
  requestId: string;
  quote: Quotation;
}) {
  if (!quote.fileUrl && !quote.fileName) return null;

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        void openQuotationFile(requestId, quote).catch((error: unknown) => {
          toast.error(
            error instanceof Error ? error.message : "Could not open this quotation file",
          );
        });
      }}
      className="mt-1 inline-flex items-center gap-1 text-steel hover:underline dark:text-primary"
    >
      <FileText className="size-3" />
      {quote.fileName ?? "View PDF"}
    </button>
  );
}
