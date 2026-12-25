import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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

export const libraryKeys = {
  all: ["library"] as const,
  books: (params?: { search?: string; category?: string; includeArchived?: boolean }) =>
    [...libraryKeys.all, "books", params ?? {}] as const,
  myBooks: () => [...libraryKeys.all, "my-books"] as const,
  manageLoans: (params?: { status?: string; search?: string }) =>
    [...libraryKeys.all, "manage-loans", params ?? {}] as const,
  records: (params?: RecordsFilterParams) =>
    [...libraryKeys.all, "records", params ?? {}] as const,
};

export function useLibraryBooks(
  params?: { search?: string; category?: string; includeArchived?: boolean },
  enabled = true,
) {
  return useQuery({
    queryKey: libraryKeys.books(params),
    queryFn: () => fetchLibraryBooks(params),
    enabled,
    staleTime: 30_000,
  });
}

export function useMyLibraryBooks(enabled = true) {
  return useQuery({
    queryKey: libraryKeys.myBooks(),
    queryFn: () => fetchMyLibraryBooks(),
    enabled,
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
  });
}

export function useLibraryRecords(params?: RecordsFilterParams, enabled = true) {
  return useQuery({
    queryKey: libraryKeys.records(params),
    queryFn: () => fetchLibraryRecords(params),
    enabled,
    staleTime: 20_000,
  });
}

export function useCreateLibraryBook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateBookPayload) => createLibraryBook(payload),
    onSuccess: (book) => {
      toast.success(`Added "${book.title}" (${book.bookCode}) to the library`);
      void qc.invalidateQueries({ queryKey: libraryKeys.all });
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
      void qc.invalidateQueries({ queryKey: libraryKeys.all });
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
      void qc.invalidateQueries({ queryKey: libraryKeys.all });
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
      void qc.invalidateQueries({ queryKey: libraryKeys.all });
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
      void qc.invalidateQueries({ queryKey: libraryKeys.all });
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
      void qc.invalidateQueries({ queryKey: libraryKeys.all });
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
      void qc.invalidateQueries({ queryKey: libraryKeys.all });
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
      void qc.invalidateQueries({ queryKey: libraryKeys.all });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not decline request");
    },
  });
}
