import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  cancelLibraryRequest,
  createLibraryBook,
  deleteLibraryBook,
  fetchLibraryBooks,
  fetchLibraryRecords,
  fetchManageLibraryLoans,
  fetchMyLibraryBooks,
  handoverLibraryLoan,
  rejectLibraryLoan,
  requestLibraryBook,
  returnLibraryLoan,
  updateLibraryBook,
  type CreateBookPayload,
  type HandoverLoanPayload,
  type RecordsFilterParams,
  type ReturnLoanPayload,
  type UpdateBookPayload,
} from "@/lib/library";

function normStr(val: string | undefined) {
  const s = val?.trim();
  return s && s !== "ALL" ? s : undefined;
}

export const libraryKeys = {
  all: ["library"] as const,
  booksRoot: () => [...libraryKeys.all, "books"] as const,
  books: (
    params?: {
      search?: string;
      category?: string;
      bookClass?: string;
      subClass?: string;
      includeArchived?: boolean;
    },
    actorUserId?: string | null,
  ) =>
    [
      ...libraryKeys.booksRoot(),
      actorUserId ?? "anon",
      {
        search: normStr(params?.search),
        category: normStr(params?.category),
        bookClass: normStr(params?.bookClass),
        subClass: normStr(params?.subClass),
        includeArchived: Boolean(params?.includeArchived),
      },
    ] as const,
  myBooks: (actorUserId?: string | null) =>
    [...libraryKeys.all, "my-books", actorUserId ?? "anon"] as const,
  manageLoansRoot: () => [...libraryKeys.all, "manage-loans"] as const,
  manageLoans: (params?: { status?: string; search?: string }) =>
    [
      ...libraryKeys.manageLoansRoot(),
      {
        status: normStr(params?.status),
        search: normStr(params?.search),
      },
    ] as const,
  recordsRoot: () => [...libraryKeys.all, "records"] as const,
  records: (params?: RecordsFilterParams) =>
    [
      ...libraryKeys.recordsRoot(),
      {
        status: normStr(params?.status),
        date: normStr(params?.date),
        from: normStr(params?.from),
        to: normStr(params?.to),
        departmentId: normStr(params?.departmentId),
        employeeNo: normStr(params?.employeeNo),
        search: normStr(params?.search),
      },
    ] as const,
};

export function useLibraryBooks(
  params?: {
    search?: string;
    category?: string;
    bookClass?: string;
    subClass?: string;
    includeArchived?: boolean;
  },
  enabled = true,
) {
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  return useQuery({
    queryKey: libraryKeys.books(params, actorUserId),
    queryFn: () => fetchLibraryBooks(params),
    enabled: enabled && Boolean(actorUserId),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}

export function useMyLibraryBooks(enabled = true) {
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  return useQuery({
    queryKey: libraryKeys.myBooks(actorUserId),
    queryFn: () => fetchMyLibraryBooks(),
    enabled: enabled && Boolean(actorUserId),
    staleTime: 20_000,
  });
}

export function useManageLibraryLoans(
  params?: { status?: string; search?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: libraryKeys.manageLoans(params),
    queryFn: () => fetchManageLibraryLoans(params),
    enabled,
    staleTime: 15_000,
    placeholderData: keepPreviousData,
  });
}

export function useLibraryRecords(params?: RecordsFilterParams, enabled = true) {
  return useQuery({
    queryKey: libraryKeys.records(params),
    queryFn: () => fetchLibraryRecords(params),
    enabled,
    staleTime: 20_000,
    placeholderData: keepPreviousData,
  });
}

export function useCreateLibraryBook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateBookPayload) => createLibraryBook(payload),
    onSuccess: (book) => {
      toast.success(`Added "${book.title}" (${book.bookCode}) to the library`);
      void qc.invalidateQueries({ queryKey: libraryKeys.booksRoot() });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not add book");
    },
  });
}

export function useUpdateLibraryBook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateBookPayload }) =>
      updateLibraryBook(id, payload),
    onSuccess: (book) => {
      toast.success(`Updated "${book.title}"`);
      void qc.invalidateQueries({ queryKey: libraryKeys.booksRoot() });
      void qc.invalidateQueries({ queryKey: libraryKeys.manageLoansRoot() });
      void qc.invalidateQueries({ queryKey: libraryKeys.myBooks() });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not update book");
    },
  });
}

export function useDeleteLibraryBook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteLibraryBook(id),
    onSuccess: (res) => {
      toast.success(res.message);
      void qc.invalidateQueries({ queryKey: libraryKeys.booksRoot() });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not remove book");
    },
  });
}

export function useRequestLibraryBook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { bookId: string; notes?: string }) =>
      requestLibraryBook(payload),
    onSuccess: (loan) => {
      toast.success(`Book request sent to the Librarian (${loan.loanNo})`);
      void qc.invalidateQueries({ queryKey: libraryKeys.booksRoot() });
      void qc.invalidateQueries({ queryKey: libraryKeys.myBooks() });
      void qc.invalidateQueries({ queryKey: libraryKeys.manageLoansRoot() });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not send book request");
    },
  });
}

export function useCancelLibraryRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (loanId: string) => cancelLibraryRequest(loanId),
    onSuccess: () => {
      toast.success("Book request cancelled");
      void qc.invalidateQueries({ queryKey: libraryKeys.booksRoot() });
      void qc.invalidateQueries({ queryKey: libraryKeys.myBooks() });
      void qc.invalidateQueries({ queryKey: libraryKeys.manageLoansRoot() });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not cancel request");
    },
  });
}

export function useHandoverLibraryLoan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ loanId, payload }: { loanId: string; payload: HandoverLoanPayload }) =>
      handoverLibraryLoan(loanId, payload),
    onSuccess: (loan) => {
      toast.success(
        `Handed over "${loan.book.title}" to ${loan.employeeName} (due ${loan.dueDate})`,
      );
      void qc.invalidateQueries({ queryKey: libraryKeys.booksRoot() });
      void qc.invalidateQueries({ queryKey: libraryKeys.manageLoansRoot() });
      void qc.invalidateQueries({ queryKey: libraryKeys.recordsRoot() });
      void qc.invalidateQueries({ queryKey: libraryKeys.myBooks() });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not complete handover");
    },
  });
}

export function useReturnLibraryLoan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ loanId, payload }: { loanId: string; payload: ReturnLoanPayload }) =>
      returnLibraryLoan(loanId, payload),
    onSuccess: (loan) => {
      toast.success(`Marked "${loan.book.title}" returned complete`);
      void qc.invalidateQueries({ queryKey: libraryKeys.booksRoot() });
      void qc.invalidateQueries({ queryKey: libraryKeys.manageLoansRoot() });
      void qc.invalidateQueries({ queryKey: libraryKeys.recordsRoot() });
      void qc.invalidateQueries({ queryKey: libraryKeys.myBooks() });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not mark return complete");
    },
  });
}

export function useRejectLibraryLoan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ loanId, reason }: { loanId: string; reason?: string }) =>
      rejectLibraryLoan(loanId, reason),
    onSuccess: () => {
      toast.success("Book request declined");
      void qc.invalidateQueries({ queryKey: libraryKeys.manageLoansRoot() });
      void qc.invalidateQueries({ queryKey: libraryKeys.recordsRoot() });
      void qc.invalidateQueries({ queryKey: libraryKeys.myBooks() });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not decline request");
    },
  });
}
