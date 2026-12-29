import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import { LIBRARY_DEWEY_CATEGORY_LABELS } from "@/lib/library-classification";

export const LIBRARY_CATEGORIES = LIBRARY_DEWEY_CATEGORY_LABELS;

export type LibraryClassificationFacet = {
  category: string;
  bookClass: string | null;
  subClass: string | null;
  count: number;
};

export type LibraryLoanStatus =
  | "REQUESTED"
  | "ISSUED"
  | "RETURNED"
  | "REJECTED"
  | "CANCELLED";

export type LibraryBook = {
  id: string;
  bookCode: string;
  title: string;
  author: string;
  isbn: string | null;
  category: string;
  bookClass: string | null;
  subClass: string | null;
  publisher: string | null;
  publicationYear: number | null;
  edition: string | null;
  language: string;
  shelfLocation: string | null;
  description: string | null;
  coverImageUrl: string | null;
  totalQty: number;
  availableQty: number;
  issuedQty: number;
  isActive: boolean;
  myActiveLoanStatus: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type LibraryBooksResponse = {
  isLibrarian: boolean;
  books: LibraryBook[];
  categories: string[];
  classificationFacets?: LibraryClassificationFacet[];
  summary: {
    totalTitles: number;
    totalCopies: number;
    availableCopies: number;
    issuedCopies: number;
  };
};

export type LibraryLoan = {
  id: string;
  loanNo: string;
  bookId: string;
  book: {
    id: string;
    bookCode: string;
    title: string;
    author: string;
    category: string;
    bookClass?: string | null;
    subClass?: string | null;
    isbn: string | null;
    shelfLocation: string | null;
    coverImageUrl: string | null;
    availableQty: number;
    totalQty: number;
  };
  userId: string;
  employeeNo: string | null;
  employeeName: string;
  employeeEmail: string | null;
  departmentId: string | null;
  departmentName: string | null;
  status: LibraryLoanStatus;
  effectiveStatus: LibraryLoanStatus | "OVERDUE";
  requestNotes: string | null;
  requestedAt: string | null;
  handoverDate: string | null;
  dueDate: string | null;
  durationDays: number | null;
  issuedAt: string | null;
  issuedById: string | null;
  issuedByName: string | null;
  handoverNotes: string | null;
  reminderSentAt: string | null;
  returnedDate: string | null;
  returnedAt: string | null;
  returnedById: string | null;
  returnedByName: string | null;
  returnCondition: string | null;
  returnNotes: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  daysRemaining: number | null;
  isOverdue: boolean;
  isDueToday: boolean;
  isDueTomorrow: boolean;
};

export type MyLibraryBooksResponse = {
  today: string;
  items: LibraryLoan[];
  summary: {
    issued: number;
    requested: number;
    dueSoon: number;
    returned: number;
  };
};

export type ManageLibraryLoansResponse = {
  today: string;
  items: LibraryLoan[];
  summary: {
    pendingRequests: number;
    activeIssued: number;
    dueTomorrow: number;
    overdue: number;
    returnedTotal: number;
  };
};

export type LibraryRecordsResponse = {
  generatedAt: string;
  today: string;
  filters: {
    status: string;
    date: string | null;
    from: string | null;
    to: string | null;
    departmentId: string | null;
    employeeNo: string | null;
    search: string | null;
  };
  summary: {
    total: number;
    requested: number;
    issued: number;
    overdue: number;
    returned: number;
    rejected: number;
    cancelled: number;
  };
  items: LibraryLoan[];
};

export type CreateBookPayload = {
  bookCode?: string;
  title: string;
  author: string;
  isbn?: string;
  category?: string;
  bookClass?: string;
  subClass?: string;
  publisher?: string;
  publicationYear?: number;
  edition?: string;
  language?: string;
  shelfLocation?: string;
  description?: string;
  coverImageUrl?: string;
  coverFileName?: string;
  totalQty: number;
};

export type UpdateBookPayload = Partial<
  Omit<
    CreateBookPayload,
    "coverImageUrl" | "publicationYear" | "bookClass" | "subClass"
  >
> & {
  bookClass?: string | null;
  subClass?: string | null;
  coverImageUrl?: string | null;
  publicationYear?: number | null;
  isActive?: boolean;
};

export type HandoverLoanPayload = {
  handoverDate: string;
  dueDate?: string;
  durationDays?: number;
  notes?: string;
};

export type ReturnLoanPayload = {
  returnedDate?: string;
  returnCondition?: "GOOD" | "FAIR" | "DAMAGED";
  notes?: string;
};

export type RecordsFilterParams = {
  status?: string;
  date?: string;
  from?: string;
  to?: string;
  departmentId?: string;
  employeeNo?: string;
  search?: string;
};

export function fetchLibraryBooks(params?: {
  search?: string;
  category?: string;
  bookClass?: string;
  subClass?: string;
  includeArchived?: boolean;
}) {
  return apiGet<LibraryBooksResponse>("/library/books", {
    search: params?.search?.trim() || undefined,
    category: params?.category && params.category !== "ALL" ? params.category : undefined,
    bookClass:
      params?.bookClass && params.bookClass !== "ALL"
        ? params.bookClass
        : undefined,
    subClass:
      params?.subClass && params.subClass !== "ALL"
        ? params.subClass
        : undefined,
    includeArchived: params?.includeArchived ? "true" : undefined,
  });
}

export function createLibraryBook(payload: CreateBookPayload) {
  return apiPost<LibraryBook>("/library/books", payload);
}

export function updateLibraryBook(id: string, payload: UpdateBookPayload) {
  return apiPatch<LibraryBook>(`/library/books/${id}`, payload);
}

export function deleteLibraryBook(id: string) {
  return apiDelete<{ id: string; archived: boolean; deleted: boolean; message: string }>(
    `/library/books/${id}`,
  );
}

export function fetchMyLibraryBooks() {
  return apiGet<MyLibraryBooksResponse>("/library/my-books");
}

export function requestLibraryBook(payload: { bookId: string; notes?: string }) {
  return apiPost<LibraryLoan>("/library/requests", payload);
}

export function cancelLibraryRequest(loanId: string) {
  return apiPatch<LibraryLoan>(`/library/requests/${loanId}/cancel`, {});
}

export function fetchManageLibraryLoans(params?: {
  status?: string;
  search?: string;
}) {
  return apiGet<ManageLibraryLoansResponse>("/library/manage/loans", {
    status: params?.status && params.status !== "ALL" ? params.status : undefined,
    search: params?.search?.trim() || undefined,
  });
}

export function handoverLibraryLoan(loanId: string, payload: HandoverLoanPayload) {
  return apiPost<LibraryLoan>(`/library/loans/${loanId}/handover`, payload);
}

export function returnLibraryLoan(loanId: string, payload: ReturnLoanPayload) {
  return apiPost<LibraryLoan>(`/library/loans/${loanId}/return`, payload);
}

export function rejectLibraryLoan(loanId: string, reason?: string) {
  return apiPost<LibraryLoan>(`/library/loans/${loanId}/reject`, {
    reason: reason?.trim() || undefined,
  });
}

export function fetchLibraryRecords(params?: RecordsFilterParams) {
  return apiGet<LibraryRecordsResponse>("/library/records", {
    status: params?.status && params.status !== "ALL" ? params.status : undefined,
    date: params?.date || undefined,
    from: params?.from || undefined,
    to: params?.to || undefined,
    departmentId:
      params?.departmentId && params.departmentId !== "ALL"
        ? params.departmentId
        : undefined,
    employeeNo: params?.employeeNo?.trim() || undefined,
    search: params?.search?.trim() || undefined,
  });
}

export function resolveLibraryCoverUrl(
  url: string | null | undefined,
): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("data:") || /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith("/api/")) {
    const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
    try {
      const origin = new URL(apiBase).origin;
      return `${origin}${trimmed}`;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export function formatLibraryDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = iso.length === 10 ? new Date(`${iso}T12:00:00+05:30`) : new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Colombo",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}
