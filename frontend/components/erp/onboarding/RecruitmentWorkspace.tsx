"use client";

import { motion } from "framer-motion";
import { copyTextToClipboard } from "@/lib/clipboard";
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Copy,
  Download,
  Eye,
  HeartHandshake,
  History,
  IdCard,
  Landmark,
  Laptop,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Package,
  Plus,
  Search,
  Trash2,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { TabNotificationBell } from "@/components/erp/notifications/TabNotificationBell";
import { WriteButton } from "@/components/erp/WriteButton";
import { HodRequirementsDialog } from "@/components/erp/onboarding/HodRequirementsDialog";
import { OffboardingPanel } from "@/components/erp/onboarding/OffboardingPanel";
import { OnboardingTimeline } from "@/components/erp/onboarding/OnboardingTimeline";
import { StaffFormDialog } from "@/components/erp/staff/StaffFormDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useAssets } from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useDepartments } from "@/hooks/use-departments";
import { useDesignations } from "@/hooks/use-designations";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
import { useSubTabNotificationCounts } from "@/hooks/use-tab-notification-bells";
import {
  useCancelOnboarding,
  useConfirmOnboarding,
  useCreateOnboardingInvite,
  useDeleteOnboarding,
  useEnrollOnboarding,
  useMarkOnboardingAdminReady,
  useMarkOnboardingItReady,
  useOnboardingDetail,
  useOnboardingList,
  useReleaseOnboardingAsset,
  useSubmitHodAdminRequirements,
  useSubmitHodItRequirements,
  useUpdateOnboardingJoiningDate,
} from "@/hooks/use-onboarding";
import { useResignations } from "@/hooks/use-staff-requests";
import { useNextEmployeeId, useUsers } from "@/hooks/use-users";
import type { Asset } from "@/lib/assets";
import { addDateKey, colomboDateKey } from "@/lib/bookings";
import {
  DOCUMENT_KIND_LABELS,
  ONBOARDING_DESIGNATION_PRESETS,
  ONBOARDING_STATUS_LABELS,
  fetchOnboardingDocument,
  onboardingLink,
  type OnboardingCandidate,
  type OnboardingPreparationItem,
  type OnboardingStatus,
} from "@/lib/onboarding";
import { downloadFromUrl, openFileInNewTab } from "@/lib/profile";
import {
  GENDER_LABELS,
  MARITAL_LABELS,
  TITLE_LABELS,
  formatStaffCardName,
  isInactiveStaff,
} from "@/lib/users";
import { cn } from "@/lib/utils";

const STATUS_CLASS: Record<OnboardingStatus, string> = {
  INVITED:
    "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900",
  SUBMITTED:
    "bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-900",
  CONFIRMED:
    "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900",
  ENROLLED:
    "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900",
  CANCELLED:
    "bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-900",
};

const OTHER_DESIGNATION_VALUE = "__OTHER__";
const ONBOARDING_PAGE_SIZE = 15;

type PrepRow = {
  key: string;
  checked: boolean;
  fromHod: boolean;
  assetId: string;
  name: string;
  serialNumber: string;
  quantity: string;
};

type WorkspaceSection = "onboarding" | "history" | "offboarding";

function makePrepRow(name = "", fromHod = false): PrepRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    checked: true,
    fromHod,
    assetId: "",
    name,
    serialNumber: "",
    quantity: "1",
  };
}

function buildRowsFromRequested(
  requested: string[],
  heldAssets: Array<{
    asset: { id: string; assetCode: string; name: string; type: string };
  }> = [],
): PrepRow[] {
  const heldRows: PrepRow[] = heldAssets.map((h) => ({
    key: `held-${h.asset.id}`,
    checked: true,
    fromHod: false,
    assetId: h.asset.id,
    name: `${h.asset.assetCode} · ${h.asset.name}`,
    serialNumber: "",
    quantity: "1",
  }));
  const reqRows = requested.map((item) => makePrepRow(item, true));
  const combined = [...heldRows, ...reqRows];
  return combined.length > 0 ? combined : [makePrepRow("", false)];
}

export function RecruitmentWorkspace() {
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isHr = view === "HR";
  const isDi = view === "DI";
  const isAdmin = view === "ADMIN_LOGISTICS";
  const isHod = view === "HOD" || view === "COO";
  const hasAccess = isHr || isDi || isAdmin || isHod;
  const actorUserId = actor.user?.id ?? null;

  const todayColombo = colomboDateKey();
  const minJoiningDate = addDateKey(todayColombo, 15);

  const urlSection = searchParams.get("section");
  const section: WorkspaceSection =
    urlSection === "offboarding"
      ? "offboarding"
      : urlSection === "history"
        ? "history"
        : "onboarding";
  const setSection = (next: WorkspaceSection) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "onboarding") params.delete("section");
    else params.set("section", next);
    params.delete("id");
    const qs = params.toString();
    router.replace(qs ? `/recruitment?${qs}` : "/recruitment", { scroll: false });
  };

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [status, setStatus] = useState("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const urlSelectedId = searchParams.get("id");
  const selectedId = section === "offboarding" ? null : urlSelectedId;

  useAutoReadNotifications(
    actorUserId,
    selectedId ? { onboardingCandidateId: selectedId } : null,
  );
  const subTabCounts = useSubTabNotificationCounts(actorUserId, view);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<OnboardingCandidate | null>(null);
  const [editingJoiningDate, setEditingJoiningDate] = useState(false);
  const [nextJoiningDate, setNextJoiningDate] = useState("");
  const [loadingDocKey, setLoadingDocKey] = useState<string | null>(null);
  const docFileCacheRef = useRef<Map<string, { fileName: string; fileUrl: string }>>(
    new Map(),
  );

  // HOD requirement popup state
  const [hodReqTarget, setHodReqTarget] = useState<{
    candidate: OnboardingCandidate;
    kind: "it" | "admin";
  } | null>(null);

  // New invite form state
  const [expectedName, setExpectedName] = useState("");
  const [expectedEmail, setExpectedEmail] = useState("");
  const [joiningDate, setJoiningDate] = useState(minJoiningDate);
  const [inviteDepartmentId, setInviteDepartmentId] = useState("");
  const [inviteDesignationChoice, setInviteDesignationChoice] = useState("");
  const [inviteCustomDesignation, setInviteCustomDesignation] = useState("");
  const [notes, setNotes] = useState("");

  const listQuery = useOnboardingList(actorUserId, hasAccess ? view : null, {
    search: debouncedSearch || undefined,
  });
  const detailQuery = useOnboardingDetail(
    selectedId,
    actorUserId,
    hasAccess ? view : null,
  );
  const resignationsQuery = useResignations(
    hasAccess ? actorUserId : null,
    hasAccess ? (actor.user?.role ?? null) : null,
  );
  const needsCatalog = isHr && (inviteOpen || Boolean(selectedId));
  const departmentsQuery = useDepartments({ enabled: needsCatalog });
  const designationsQuery = useDesignations({ enabled: needsCatalog });
  const usersQuery = useUsers(undefined, { enabled: isHr && inviteOpen });

  const allRows = useMemo(() => listQuery.data ?? [], [listQuery.data]);
  const selected =
    detailQuery.data ?? allRows.find((row) => row.id === selectedId) ?? null;

  const nextIdQuery = useNextEmployeeId(
    isHr &&
      Boolean(selectedId) &&
      selected?.status === "SUBMITTED" &&
      !selected?.employeeId,
    "PERMANENT",
  );

  const createInvite = useCreateOnboardingInvite();
  const confirm = useConfirmOnboarding();
  const cancel = useCancelOnboarding();
  const deleteRecord = useDeleteOnboarding();
  const updateJoiningDate = useUpdateOnboardingJoiningDate();
  const submitHodIt = useSubmitHodItRequirements();
  const submitHodAdmin = useSubmitHodAdminRequirements();
  const markItReady = useMarkOnboardingItReady();
  const markAdminReady = useMarkOnboardingAdminReady();
  const enroll = useEnrollOnboarding();
  const releaseAsset = useReleaseOnboardingAsset();

  const itAssetsQuery = useAssets(
    { category: "IT", status: "AVAILABLE" },
    {
      enabled:
        isDi &&
        Boolean(selectedId) &&
        selected?.status === "CONFIRMED" &&
        Boolean(selected?.hodItSubmittedAt) &&
        !selected?.itReadyAt,
    },
  );
  const nonItAssetsQuery = useAssets(
    { category: "NON_IT", status: "AVAILABLE" },
    {
      enabled:
        isAdmin &&
        Boolean(selectedId) &&
        selected?.status === "CONFIRMED" &&
        Boolean(selected?.itReadyAt) &&
        Boolean(selected?.hodAdminSubmittedAt) &&
        !selected?.adminReadyAt,
    },
  );

  const activeDepartments = useMemo(
    () => (departmentsQuery.data ?? []).filter((dept) => dept.isActive !== false),
    [departmentsQuery.data],
  );

  const designationOptions = useMemo(() => {
    const merged = new Set<string>([...ONBOARDING_DESIGNATION_PRESETS]);
    for (const row of designationsQuery.data ?? []) {
      if (row.name?.trim()) merged.add(row.name.trim());
    }
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [designationsQuery.data]);

  const autoSelectedHodForInvite = useMemo(() => {
    if (!inviteDepartmentId) return null;
    const allUsers = usersQuery.data ?? [];
    const deptHod = allUsers.find(
      (u) =>
        u.role === "HOD" &&
        u.departmentId === inviteDepartmentId &&
        !isInactiveStaff(u),
    );
    if (deptHod) return deptHod;
    return (
      allUsers.find((u) => u.role === "COO" && !isInactiveStaff(u)) ?? null
    );
  }, [inviteDepartmentId, usersQuery.data]);

  const activeOnboardingRows = useMemo(
    () => allRows.filter((row) => row.status !== "ENROLLED"),
    [allRows],
  );
  const rowDepartments = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of allRows) {
      if (row.department?.id && row.department.name) {
        map.set(row.department.id, row.department.name);
      }
    }
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allRows]);
  const filteredActiveOnboardingRows = useMemo(
    () =>
      activeOnboardingRows.filter((row) => {
        if (isHr && status !== "ALL" && row.status !== status) return false;
        if (deptFilter !== "ALL" && row.departmentId !== deptFilter) return false;
        return true;
      }),
    [activeOnboardingRows, deptFilter, isHr, status],
  );
  const historyRows = useMemo(
    () => allRows.filter((row) => row.status === "ENROLLED"),
    [allRows],
  );
  const filteredHistoryRows = useMemo(
    () =>
      deptFilter === "ALL"
        ? historyRows
        : historyRows.filter((row) => row.departmentId === deptFilter),
    [deptFilter, historyRows],
  );
  const inPreparationCount = useMemo(
    () =>
      activeOnboardingRows.filter(
        (row) =>
          row.status === "CONFIRMED" &&
          (!row.hodItSubmittedAt ||
            !row.hodAdminSubmittedAt ||
            !row.itReadyAt ||
            !row.adminReadyAt),
      ).length,
    [activeOnboardingRows],
  );

  const urgentOnboardingCount = useMemo(() => {
    return activeOnboardingRows.filter((row) => {
      if (isHod) {
        return (
          row.status === "CONFIRMED" &&
          (!row.hodItSubmittedAt || !row.hodAdminSubmittedAt)
        );
      }
      if (isDi) {
        return (
          row.status === "CONFIRMED" &&
          Boolean(row.hodItSubmittedAt) &&
          !row.itReadyAt
        );
      }
      if (isAdmin) {
        return (
          row.status === "CONFIRMED" &&
          Boolean(row.itReadyAt) &&
          Boolean(row.hodAdminSubmittedAt) &&
          !row.adminReadyAt
        );
      }
      if (isHr) {
        return (
          row.status === "SUBMITTED" ||
          (row.status === "CONFIRMED" &&
            Boolean(row.itReadyAt) &&
            Boolean(row.adminReadyAt) &&
            row.joiningDate === todayColombo)
        );
      }
      return false;
    }).length;
  }, [activeOnboardingRows, isAdmin, isDi, isHod, isHr, todayColombo]);

  const urgentOffboardingCount = useMemo(() => {
    const rows = (resignationsQuery.data ?? []).filter(
      (row) => row.status !== "WITHDRAWN" && row.userId !== actorUserId,
    );
    return rows.filter((row) => {
      if (
        row.status !== "CONFIRMED" &&
        row.status !== "COMPLETED" &&
        row.status !== "RESIGNED"
      ) {
        return false;
      }
      if (isHod) {
        return (
          row.workHandoverStatus === "PENDING" ||
          row.workHandoverStatus === "INITIATED"
        );
      }
      if (isAdmin) return row.adminHandoverStatus !== "COMPLETED";
      if (isDi) return row.itHandoverStatus !== "COMPLETED";
      return false;
    }).length;
  }, [actorUserId, isAdmin, isDi, isHod, resignationsQuery.data]);

  const openCandidate = (row: OnboardingCandidate) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("id", row.id);
    router.replace(`/recruitment?${params.toString()}`, { scroll: false });
    setEditingJoiningDate(false);
    setNextJoiningDate(row.joiningDate);
  };

  const closeCandidate = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("id");
    const qs = params.toString();
    router.replace(qs ? `/recruitment?${qs}` : "/recruitment", { scroll: false });
    setEditingJoiningDate(false);
  };

  const openInviteModal = () => {
    setExpectedName("");
    setExpectedEmail("");
    setJoiningDate(minJoiningDate);
    setInviteDepartmentId("");
    setInviteDesignationChoice("");
    setInviteCustomDesignation("");
    setNotes("");
    setInviteOpen(true);
  };

  const isJoiningDateToday = Boolean(
    selected && selected.joiningDate === todayColombo,
  );
  const joiningDatePassed = Boolean(
    selected && selected.joiningDate < todayColombo,
  );
  const canEnrollNow = Boolean(
    selected &&
      selected.status === "CONFIRMED" &&
      selected.hodItSubmittedAt &&
      selected.hodAdminSubmittedAt &&
      selected.itReadyAt &&
      selected.adminReadyAt &&
      isJoiningDateToday,
  );

  if (!hasAccess) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-8 text-sm text-slate-600 dark:border-border dark:bg-card/90 dark:text-slate-300">
        Onboarding/Offboarding is available to HR, HOD, COO, Digital Infrastructure, and Admin &amp; Logistics.
      </div>
    );
  }

  const copyLink = async (token?: string) => {
    if (!token) return;
    const url = onboardingLink(token);
    const copied = await copyTextToClipboard(url);
    if (copied) {
      toast.success("Onboarding link copied");
    } else {
      toast.error(
        "Could not copy the link automatically — copy it from the link box below",
      );
    }
  };

  const handleOpenDocument = async (
    candidateId: string,
    docId: string,
    fileName: string,
    mode: "view" | "download",
  ) => {
    if (!actorUserId) return;
    const key = `${docId}:${mode}`;
    if (loadingDocKey === key) return;
    setLoadingDocKey(key);
    try {
      let cached = docFileCacheRef.current.get(docId);
      if (!cached) {
        const fetched = await fetchOnboardingDocument(
          candidateId,
          docId,
          view,
          actorUserId,
        );
        cached = { fileName: fetched.fileName, fileUrl: fetched.fileUrl };
        docFileCacheRef.current.set(docId, cached);
      }
      if (mode === "view") {
        openFileInNewTab(cached.fileUrl, cached.fileName || fileName);
      } else {
        downloadFromUrl(cached.fileUrl, cached.fileName || fileName);
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load document",
      );
    } finally {
      setLoadingDocKey((current) => (current === key ? null : current));
    }
  };

  const selectedProfile = selected?.profileData ?? {};
  const visibleRows =
    section === "history" ? filteredHistoryRows : filteredActiveOnboardingRows;
  const pageCount = Math.max(1, Math.ceil(visibleRows.length / ONBOARDING_PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = visibleRows.slice(
    (safePage - 1) * ONBOARDING_PAGE_SIZE,
    safePage * ONBOARDING_PAGE_SIZE,
  );
  const hasOnboardingFilters =
    Boolean(search.trim()) ||
    (isHr && section === "onboarding" && status !== "ALL") ||
    deptFilter !== "ALL";

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={isHod ? "Department Team" : "People"}
        title="Onboarding/Offboarding"
      >
        <div className="flex flex-wrap items-center gap-2">
          {(urgentOnboardingCount > 0 || urgentOffboardingCount > 0) && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold tracking-wide text-rose-700 uppercase dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
              <AlertTriangle className="size-3.5" />
              Urgent · {urgentOnboardingCount + urgentOffboardingCount} pending
            </span>
          )}
          {isHr && (
            <button
              type="button"
              onClick={openInviteModal}
              className="btn-primary inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98]"
            >
              <Plus className="size-4" />
              New onboarding link
            </button>
          )}
        </div>
      </PageHeader>

      {/* Workspace Section Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-white/90 p-1 dark:border-border dark:bg-card/90">
        <button
          type="button"
          onClick={() => setSection("onboarding")}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors",
            section === "onboarding"
              ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
              : "text-slate-600 hover:bg-muted dark:text-slate-300",
          )}
        >
          <UserPlus className="size-3.5" />
          Active Onboarding ({activeOnboardingRows.length})
          <TabNotificationBell
            count={subTabCounts["recruitment:onboarding"] ?? 0}
            variant="inline"
          />
          {urgentOnboardingCount > 0 && (
            <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              URGENT
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSection("history")}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors",
            section === "history"
              ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
              : "text-slate-600 hover:bg-muted dark:text-slate-300",
          )}
        >
          <History className="size-3.5" />
          Onboarding History ({historyRows.length})
        </button>
        <button
          type="button"
          onClick={() => setSection("offboarding")}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors",
            section === "offboarding"
              ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
              : "text-slate-600 hover:bg-muted dark:text-slate-300",
          )}
        >
          <LogOut className="size-3.5" />
          Offboarding
          <TabNotificationBell
            count={subTabCounts["recruitment:offboarding"] ?? 0}
            variant="inline"
          />
          {urgentOffboardingCount > 0 && (
            <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              URGENT
            </span>
          )}
        </button>
      </div>

      {section === "offboarding" ? (
        <OffboardingPanel />
      ) : (
        <>
          {/* Onboarding KPI Summary Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <OnboardingKpi
              label="Active Onboarding"
              value={activeOnboardingRows.length}
              sub="Upcoming joiners in pipeline"
              icon={UserPlus}
              active={section === "onboarding" && status === "ALL"}
              onClick={() => {
                setSection("onboarding");
                setStatus("ALL");
                setPage(1);
              }}
            />
            <OnboardingKpi
              label="Action Required"
              value={urgentOnboardingCount}
              sub="Needs your immediate step"
              icon={AlertTriangle}
              tone="rose"
              onClick={() => {
                setSection("onboarding");
                setPage(1);
              }}
            />
            <OnboardingKpi
              label="In Preparation"
              value={inPreparationCount}
              sub="Pending HOD / IT / Admin"
              icon={Clock3}
              tone="amber"
              active={section === "onboarding" && status === "CONFIRMED"}
              onClick={() => {
                setSection("onboarding");
                if (isHr) setStatus("CONFIRMED");
                setPage(1);
              }}
            />
            <OnboardingKpi
              label="Enrolled History"
              value={historyRows.length}
              sub="Completed staff records"
              icon={History}
              tone="emerald"
              active={section === "history"}
              onClick={() => {
                setSection("history");
                setPage(1);
              }}
            />
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90 sm:p-5">
            <div className="flex flex-col gap-2.5 lg:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search name, employee ID, designation, or email…"
                  className="h-9 pl-9 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {isHr && section === "onboarding" && (
                  <Select
                    value={status}
                    onValueChange={(value) => {
                      setStatus(value);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger className="h-9 w-44 text-xs">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All active statuses</SelectItem>
                      <SelectItem value="INVITED">Invited</SelectItem>
                      <SelectItem value="SUBMITTED">Submitted</SelectItem>
                      <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                      <SelectItem value="CANCELLED">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                {rowDepartments.length > 0 && (
                  <Select
                    value={deptFilter}
                    onValueChange={(value) => {
                      setDeptFilter(value);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger className="h-9 w-full text-xs sm:w-44">
                      <SelectValue placeholder="Department" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All departments</SelectItem>
                      {rowDepartments.map((dept) => (
                        <SelectItem key={dept.id} value={dept.id}>
                          {dept.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {hasOnboardingFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setStatus("ALL");
                      setDeptFilter("ALL");
                      setPage(1);
                    }}
                    className="btn-outline inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
                  >
                    <X className="size-3.5" />
                    Reset
                  </button>
                )}
              </div>
            </div>

            {listQuery.isLoading && (
              <div className="mt-4 space-y-2">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-12 animate-pulse rounded-xl bg-muted"
                  />
                ))}
              </div>
            )}
            {listQuery.isError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                Could not load onboarding records.
              </div>
            )}
            {!listQuery.isLoading &&
              !listQuery.isError &&
              visibleRows.length === 0 && (
                <div className="mt-4 rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center dark:border-slate-700">
                  <UserPlus className="mx-auto size-8 text-slate-400" />
                  <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                    {section === "history"
                      ? "No enrolled onboarding history records yet"
                      : isHr
                        ? "No active onboarding records"
                        : isHod
                          ? "No upcoming new joiners in your department"
                          : isDi
                            ? "No upcoming employees waiting for IT preparation"
                            : "No upcoming employees waiting for Admin assets"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {section === "history"
                      ? "Completed enrollments appear here permanently with their full IT, Admin, and HOD audit history."
                      : isHr
                        ? "Create an onboarding link (joining date 15+ days ahead) and send it to the new joiner."
                        : isHod
                          ? "Once HR confirms a new department joiner, they appear here so you can submit required IT & Admin items."
                          : isDi
                            ? "Confirmed candidates appear here after HOD submits required IT assets & software."
                            : "Confirmed candidates appear here after IT marks Ready and HOD submits required Admin items."}
                  </p>
                </div>
              )}

            {!listQuery.isLoading &&
              !listQuery.isError &&
              visibleRows.length > 0 && (
                <>
                  {/* Desktop High-Density Table */}
                  <div className="mt-4 hidden overflow-hidden rounded-xl border border-slate-200/80 dark:border-border md:block">
                    <div className="overflow-x-auto">
                      <table className="min-w-[920px] w-full text-left">
                        <thead className="border-b border-slate-200/80 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-border dark:bg-muted/40 dark:text-slate-400">
                          <tr>
                            <th className="px-3.5 py-2.5">Candidate</th>
                            <th className="px-3.5 py-2.5">Department &amp; Role</th>
                            <th className="px-3.5 py-2.5">Joining Date</th>
                            <th className="px-3.5 py-2.5">Pipeline Progress</th>
                            <th className="px-3.5 py-2.5">Status</th>
                            <th className="px-3.5 py-2.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs dark:divide-border/70">
                          {pageRows.map((row) => {
                            const hodNeedsIt =
                              isHod &&
                              row.status === "CONFIRMED" &&
                              !row.hodItSubmittedAt;
                            const hodNeedsAdmin =
                              isHod &&
                              row.status === "CONFIRMED" &&
                              !row.hodAdminSubmittedAt;
                            const hodIsLatePending =
                              (hodNeedsIt && row.hodItLate) ||
                              (hodNeedsAdmin && row.hodAdminLate);
                            const needsDiAction =
                              isDi &&
                              row.status === "CONFIRMED" &&
                              Boolean(row.hodItSubmittedAt) &&
                              !row.itReadyAt;
                            const needsAdminAction =
                              isAdmin &&
                              row.status === "CONFIRMED" &&
                              Boolean(row.itReadyAt) &&
                              Boolean(row.hodAdminSubmittedAt) &&
                              !row.adminReadyAt;
                            const readyForEnrollment =
                              row.status === "CONFIRMED" &&
                              Boolean(row.hodItSubmittedAt) &&
                              Boolean(row.hodAdminSubmittedAt) &&
                              Boolean(row.itReadyAt) &&
                              Boolean(row.adminReadyAt);
                            const isCardUrgent =
                              hodNeedsIt ||
                              hodNeedsAdmin ||
                              needsDiAction ||
                              needsAdminAction ||
                              (isHr && row.status === "SUBMITTED") ||
                              (isHr &&
                                readyForEnrollment &&
                                row.joiningDate === todayColombo);

                            const actionLabel = needsDiAction
                              ? "Prepare IT"
                              : needsAdminAction
                                ? "Prepare Admin"
                                : row.status === "SUBMITTED" && isHr
                                  ? "Confirm"
                                  : row.status === "ENROLLED"
                                    ? "History"
                                    : "Review";

                            return (
                              <tr
                                key={row.id}
                                onClick={() => openCandidate(row)}
                                className="cursor-pointer transition-colors hover:bg-muted/50"
                              >
                                <td className="px-3.5 py-2.5 align-middle">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                                      {row.displayName}
                                    </p>
                                    {isCardUrgent && (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                                        Urgent
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                    {row.employeeId && (
                                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                                        ID {row.employeeId}
                                      </span>
                                    )}
                                    {row.scotEmail ? (
                                      <span className="font-mono text-steel dark:text-primary">
                                        {row.scotEmail}
                                      </span>
                                    ) : (
                                      <span>
                                        {row.profileData?.personalEmail ??
                                          row.expectedEmail ??
                                          "—"}
                                      </span>
                                    )}
                                  </div>
                                  {hodIsLatePending && (
                                    <p className="mt-1 inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                                      <AlertTriangle className="size-3 shrink-0" />
                                      Late to submit required items — cannot guarantee, please submit
                                    </p>
                                  )}
                                </td>
                                <td className="px-3.5 py-2.5 align-middle">
                                  <p className="font-medium text-slate-800 dark:text-slate-100">
                                    {row.department?.name ?? "—"}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                    {row.designation ?? "—"}
                                  </p>
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                  <p className="font-semibold text-slate-800 dark:text-slate-100">
                                    {row.joiningDate}
                                  </p>
                                  {isHr &&
                                    readyForEnrollment &&
                                    row.joiningDate === todayColombo && (
                                      <span className="mt-0.5 inline-block rounded-full bg-gold/25 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-gold">
                                        Enroll today
                                      </span>
                                    )}
                                </td>
                                <td className="px-3.5 py-2.5 align-middle">
                                  <div className="flex items-center gap-2">
                                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                      <div
                                        className={cn(
                                          "h-full rounded-full",
                                          row.status === "CANCELLED"
                                            ? "bg-rose-400"
                                            : "bg-emerald-500",
                                        )}
                                        style={{
                                          width: `${row.progressPercent ?? 0}%`,
                                        }}
                                      />
                                    </div>
                                    <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                                      {row.progressPercent ?? 0}%
                                    </span>
                                  </div>
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    <StageChip
                                      label="HOD"
                                      done={Boolean(
                                        row.hodItSubmittedAt &&
                                          row.hodAdminSubmittedAt,
                                      )}
                                      partial={Boolean(
                                        row.hodItSubmittedAt ||
                                          row.hodAdminSubmittedAt,
                                      )}
                                    />
                                    <StageChip
                                      label="IT"
                                      done={Boolean(row.itReadyAt)}
                                    />
                                    <StageChip
                                      label="Admin"
                                      done={Boolean(row.adminReadyAt)}
                                    />
                                  </div>
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                  <span
                                    className={cn(
                                      "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                                      STATUS_CLASS[row.status],
                                    )}
                                  >
                                    {ONBOARDING_STATUS_LABELS[row.status]}
                                  </span>
                                </td>
                                <td
                                  className="whitespace-nowrap px-3.5 py-2.5 text-right align-middle"
                                  onClick={(event) => event.stopPropagation()}
                                >
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    {isHod && row.status === "CONFIRMED" && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={Boolean(row.hodItSubmittedAt)}
                                          onClick={() =>
                                            setHodReqTarget({
                                              candidate: row,
                                              kind: "it",
                                            })
                                          }
                                          className={cn(
                                            "inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold",
                                            row.hodItSubmittedAt
                                              ? "cursor-default border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                                              : "btn-primary cursor-pointer",
                                          )}
                                        >
                                          <Laptop className="size-3.5" />
                                          {row.hodItSubmittedAt
                                            ? `IT (${row.hodItRequestedItems.length})`
                                            : "IT Items"}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={Boolean(
                                            row.hodAdminSubmittedAt,
                                          )}
                                          onClick={() =>
                                            setHodReqTarget({
                                              candidate: row,
                                              kind: "admin",
                                            })
                                          }
                                          className={cn(
                                            "inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold",
                                            row.hodAdminSubmittedAt
                                              ? "cursor-default border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                                              : "btn-primary cursor-pointer",
                                          )}
                                        >
                                          <Package className="size-3.5" />
                                          {row.hodAdminSubmittedAt
                                            ? `Admin (${row.hodAdminRequestedItems.length})`
                                            : "Admin Items"}
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => openCandidate(row)}
                                      className={cn(
                                        "inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold",
                                        needsDiAction ||
                                          needsAdminAction ||
                                          (row.status === "SUBMITTED" && isHr)
                                          ? "btn-primary"
                                          : "btn-outline",
                                      )}
                                    >
                                      <Eye className="size-3.5" />
                                      {actionLabel}
                                    </button>
                                    {isHr && row.status !== "ENROLLED" && (
                                      <button
                                        type="button"
                                        onClick={() => setDeleteTarget(row)}
                                        title="Delete full onboarding record"
                                        aria-label={`Delete ${row.displayName}`}
                                        className="grid size-8 cursor-pointer place-items-center rounded-lg border border-rose-200 text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                                      >
                                        <Trash2 className="size-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Mobile Compact Cards */}
                  <div className="mt-4 space-y-2.5 md:hidden">
                    {pageRows.map((row) => {
                      const hodNeedsIt =
                        isHod &&
                        row.status === "CONFIRMED" &&
                        !row.hodItSubmittedAt;
                      const hodNeedsAdmin =
                        isHod &&
                        row.status === "CONFIRMED" &&
                        !row.hodAdminSubmittedAt;
                      const hodIsLatePending =
                        (hodNeedsIt && row.hodItLate) ||
                        (hodNeedsAdmin && row.hodAdminLate);
                      return (
                        <motion.div
                          key={row.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          onClick={() => openCandidate(row)}
                          className="cursor-pointer space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-border dark:bg-muted/30"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {row.displayName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Joining {row.joiningDate} ·{" "}
                                {row.department?.name ?? "—"} ·{" "}
                                {row.progressPercent ?? 0}%
                              </p>
                            </div>
                            <span
                              className={cn(
                                "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                                STATUS_CLASS[row.status],
                              )}
                            >
                              {ONBOARDING_STATUS_LABELS[row.status]}
                            </span>
                          </div>
                          {hodIsLatePending && (
                            <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-200">
                              You are late to submit required items. Your required items cannot be guaranteed — however, please submit.
                            </p>
                          )}
                          <div
                            className="flex flex-wrap gap-1.5"
                            onClick={(event) => event.stopPropagation()}
                          >
                            {isHod && row.status === "CONFIRMED" && (
                              <>
                                <button
                                  type="button"
                                  disabled={Boolean(row.hodItSubmittedAt)}
                                  onClick={() =>
                                    setHodReqTarget({
                                      candidate: row,
                                      kind: "it",
                                    })
                                  }
                                  className="btn-primary h-8 rounded-lg px-2.5 text-xs font-semibold disabled:opacity-50"
                                >
                                  {row.hodItSubmittedAt
                                    ? `IT (${row.hodItRequestedItems.length})`
                                    : "Required IT"}
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(row.hodAdminSubmittedAt)}
                                  onClick={() =>
                                    setHodReqTarget({
                                      candidate: row,
                                      kind: "admin",
                                    })
                                  }
                                  className="btn-primary h-8 rounded-lg px-2.5 text-xs font-semibold disabled:opacity-50"
                                >
                                  {row.hodAdminSubmittedAt
                                    ? `Admin (${row.hodAdminRequestedItems.length})`
                                    : "Required Admin"}
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => openCandidate(row)}
                              className="btn-outline h-8 rounded-lg px-2.5 text-xs font-medium"
                            >
                              Review
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>

                  {/* Pagination */}
                  {pageCount > 1 && (
                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-border">
                      <span>
                        Page {safePage} of {pageCount} ({visibleRows.length}{" "}
                        records)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs disabled:opacity-40"
                        >
                          <ChevronLeft className="size-3.5" />
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={safePage >= pageCount}
                          onClick={() =>
                            setPage((p) => Math.min(pageCount, p + 1))
                          }
                          className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs disabled:opacity-40"
                        >
                          Next
                          <ChevronRight className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
          </div>
        </>
      )}

      {/* Candidate Detail / Review / Fulfillment Dialog */}
      <Dialog
        open={Boolean(selectedId)}
        onOpenChange={(open) => !open && closeCandidate()}
      >
        <DialogContent
          className="max-h-[90vh] overflow-y-auto sm:max-w-3xl"
          onCloseAutoFocus={() => router.replace("/recruitment")}
        >
          <DialogHeader>
            <DialogTitle>{selected?.displayName ?? "Candidate"}</DialogTitle>
            <DialogDescription>
              Joining date {selected?.joiningDate ?? "—"}
              {selected?.department?.name ? ` · ${selected.department.name}` : ""}
              {selected?.designation ? ` · ${selected.designation}` : ""}
              {selected?.employeeId ? ` · Employee ID ${selected.employeeId}` : ""}
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isLoading && (
            <div className="h-40 animate-pulse rounded-xl bg-muted" />
          )}
          {selected && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium",
                      STATUS_CLASS[selected.status],
                    )}
                  >
                    {ONBOARDING_STATUS_LABELS[selected.status]}
                  </span>
                  {selected.employeeId && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-muted/60 px-3 py-1 font-mono text-xs font-semibold text-slate-700 dark:border-border dark:text-slate-200">
                      <IdCard className="size-3.5" />
                      ID {selected.employeeId}
                    </span>
                  )}
                  {selected.scotEmail && (
                    <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-mono text-xs font-medium text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
                      <Mail className="size-3.5 shrink-0" />
                      <span className="truncate">{selected.scotEmail}</span>
                    </span>
                  )}
                </div>

                {isHr &&
                  selected.status !== "ENROLLED" &&
                  selected.status !== "CANCELLED" && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {editingJoiningDate ? (
                        <>
                          <Input
                            type="date"
                            value={nextJoiningDate}
                            onChange={(e) => setNextJoiningDate(e.target.value)}
                            className="h-8 w-36 text-xs"
                          />
                          <WriteButton
                            type="button"
                            pending={updateJoiningDate.isPending}
                            disabled={!nextJoiningDate}
                            onClick={async () => {
                              if (!actorUserId || !nextJoiningDate) return;
                              try {
                                await updateJoiningDate.mutateAsync({
                                  id: selected.id,
                                  joiningDate: nextJoiningDate,
                                  actorRole: "HR",
                                  actorUserId,
                                });
                                setEditingJoiningDate(false);
                              } catch {
                                // toast handled
                              }
                            }}
                            className="btn-primary inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs"
                          >
                            <Check className="size-3.5" />
                            Save
                          </WriteButton>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingJoiningDate(false);
                              setNextJoiningDate(selected.joiningDate);
                            }}
                            className="btn-outline h-8 cursor-pointer rounded-lg px-2 text-xs"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setNextJoiningDate(selected.joiningDate);
                            setEditingJoiningDate(true);
                          }}
                          className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs"
                        >
                          <CalendarDays className="size-3.5" />
                          Change joining date
                        </button>
                      )}
                    </div>
                  )}
              </div>

              <OnboardingTimeline row={selected} />

              {/* Copy link for INVITED */}
              {isHr && selected.token && selected.status === "INVITED" && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    readOnly
                    value={onboardingLink(selected.token)}
                    onFocus={(event) => event.currentTarget.select()}
                    aria-label="Onboarding link"
                    className="h-9 flex-1 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void copyLink(selected.token)}
                    className="btn-outline inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-sm"
                  >
                    <Copy className="size-3.5" />
                    Copy onboarding link
                  </button>
                </div>
              )}

              {/* HR Confirm + Assign Employee ID (for SUBMITTED) */}
              {isHr && selected.status === "SUBMITTED" && actorUserId && (
                <HrConfirmSection
                  key={`${selected.id}:${selected.employeeId ?? ""}`}
                  candidate={selected}
                  suggestedEmployeeId={nextIdQuery.data?.employeeId ?? ""}
                  departments={activeDepartments}
                  designationOptions={designationOptions}
                  pending={confirm.isPending}
                  onConfirm={async (payload) => {
                    try {
                      await confirm.mutateAsync({
                        id: selected.id,
                        employeeId: payload.employeeId,
                        departmentId: payload.departmentId,
                        designation: payload.designation,
                        actorRole: "HR",
                        actorUserId,
                      });
                    } catch {
                      // toast handled
                    }
                  }}
                />
              )}

              {/* HOD Requirements Summary + Action Buttons */}
              {selected.status !== "INVITED" && selected.status !== "CANCELLED" && (
                <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 dark:border-border dark:bg-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ClipboardList className="size-4 text-steel dark:text-primary" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Step 1 · HOD Required IT &amp; Admin Items
                      </h3>
                    </div>
                    {selected.hodItSubmittedAt && selected.hodAdminSubmittedAt ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="size-3.5" />
                        HOD Requirements Submitted
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Pending HOD ({selected.hodUser ? formatStaffCardName(selected.hodUser) : "Supervisor"})
                      </span>
                    )}
                  </div>

                  {isHod &&
                    selected.status === "CONFIRMED" &&
                    ((!selected.hodItSubmittedAt && selected.hodItLate) ||
                      (!selected.hodAdminSubmittedAt && selected.hodAdminLate)) && (
                      <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                        <span>
                          You are late to submit required items. Your required items for
                          that employee cannot be guaranteed — however, please submit.
                        </span>
                      </div>
                    )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200/80 bg-muted/25 p-3 dark:border-border">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          Required IT Assets &amp; Software
                        </p>
                        {selected.hodItLate && selected.hodItSubmittedAt && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Submitted late
                          </span>
                        )}
                      </div>
                      {selected.hodItSubmittedAt ? (
                        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                          {selected.hodItRequestedItems.map((item, idx) => (
                            <li key={idx} className="flex items-center gap-1.5">
                              <Check className="size-3.5 text-emerald-600" />
                              {item}
                            </li>
                          ))}
                        </ul>
                      ) : isHod && selected.status === "CONFIRMED" ? (
                        <button
                          type="button"
                          onClick={() =>
                            setHodReqTarget({ candidate: selected, kind: "it" })
                          }
                          className="btn-primary inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
                        >
                          <Laptop className="size-3.5" />
                          Select Required IT Assets
                        </button>
                      ) : (
                        <p className="text-xs text-slate-500">
                          Not submitted by HOD yet.
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-muted/25 p-3 dark:border-border">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          Required Admin Items
                        </p>
                        {selected.hodAdminLate && selected.hodAdminSubmittedAt && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Submitted late
                          </span>
                        )}
                      </div>
                      {selected.hodAdminSubmittedAt ? (
                        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                          {selected.hodAdminRequestedItems.map((item, idx) => (
                            <li key={idx} className="flex items-center gap-1.5">
                              <Check className="size-3.5 text-emerald-600" />
                              {item}
                            </li>
                          ))}
                        </ul>
                      ) : isHod && selected.status === "CONFIRMED" ? (
                        <button
                          type="button"
                          onClick={() =>
                            setHodReqTarget({
                              candidate: selected,
                              kind: "admin",
                            })
                          }
                          className="btn-primary inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
                        >
                          <Package className="size-3.5" />
                          Select Required Admin Items
                        </button>
                      ) : (
                        <p className="text-xs text-slate-500">
                          Not submitted by HOD yet.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: IT Preparation (DI — it@scot.lk) */}
              {selected.status !== "INVITED" && selected.status !== "CANCELLED" && (
                <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 dark:border-border dark:bg-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Laptop className="size-4 text-steel dark:text-primary" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Step 2 · IT Assets &amp; Official SCOT Email
                      </h3>
                    </div>
                    {selected.itReadyAt ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="size-3.5" />
                        IT Ready
                      </span>
                    ) : !selected.hodItSubmittedAt ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <Lock className="size-3" />
                        Unlocks after HOD IT request
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Pending Digital Infrastructure
                      </span>
                    )}
                  </div>

                  {selected.itReadyAt ? (
                    <PreparedStageSummary
                      email={selected.scotEmail}
                      readyBy={
                        selected.itReadyBy
                          ? formatStaffCardName(selected.itReadyBy)
                          : "Digital Infrastructure"
                      }
                      readyAt={selected.itReadyAt}
                      items={selected.itPreparationItems ?? []}
                    />
                  ) : isDi &&
                    selected.status === "CONFIRMED" &&
                    selected.hodItSubmittedAt &&
                    actorUserId ? (
                    <DiPreparationSection
                      key={`${selected.id}:it:${selected.hodItSubmittedAt}:${(selected.assetHolds ?? []).filter((h) => !h.releasedAt && !h.convertedAt && h.asset.category === "IT").length}`}
                      initialEmail={selected.scotEmail ?? ""}
                      hodRequestedItems={selected.hodItRequestedItems ?? []}
                      heldAssets={(selected.assetHolds ?? []).filter(
                        (h) => !h.releasedAt && !h.convertedAt && h.asset.category === "IT",
                      )}
                      catalogAssets={itAssetsQuery.data ?? []}
                      pending={markItReady.isPending}
                      onSubmit={async (payload) => {
                        try {
                          await markItReady.mutateAsync({
                            id: selected.id,
                            scotEmail: payload.scotEmail,
                            items: payload.items,
                            actorRole: "DI",
                            actorUserId,
                          });
                        } catch {
                          // toast handled
                        }
                      }}
                    />
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {!selected.hodItSubmittedAt
                        ? "Waiting for the department HOD to submit required IT assets & software first."
                        : "Digital Infrastructure (it@scot.lk) will prepare the requested IT items and assign the official @scot.lk email."}
                    </p>
                  )}
                </div>
              )}

              {/* STEP 3: Admin Preparation (Admin & Logistics) */}
              {selected.status !== "INVITED" && selected.status !== "CANCELLED" && (
                <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 dark:border-border dark:bg-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Package className="size-4 text-steel dark:text-primary" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Step 3 · Admin &amp; Logistics Assets
                      </h3>
                    </div>
                    {selected.adminReadyAt ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="size-3.5" />
                        Admin Ready
                      </span>
                    ) : !selected.itReadyAt || !selected.hodAdminSubmittedAt ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <Lock className="size-3" />
                        Unlocks after IT Ready &amp; HOD Admin request
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Pending Admin &amp; Logistics
                      </span>
                    )}
                  </div>

                  {selected.adminReadyAt ? (
                    <PreparedStageSummary
                      readyBy={
                        selected.adminReadyBy
                          ? formatStaffCardName(selected.adminReadyBy)
                          : "Admin & Logistics"
                      }
                      readyAt={selected.adminReadyAt}
                      items={selected.adminPreparationItems ?? []}
                    />
                  ) : isAdmin &&
                    selected.status === "CONFIRMED" &&
                    selected.itReadyAt &&
                    selected.hodAdminSubmittedAt &&
                    actorUserId ? (
                    <AdminPreparationSection
                      key={`${selected.id}:admin:${selected.hodAdminSubmittedAt}:${(selected.assetHolds ?? []).filter((h) => !h.releasedAt && !h.convertedAt && h.asset.category === "NON_IT").length}`}
                      hodRequestedItems={selected.hodAdminRequestedItems ?? []}
                      heldAssets={(selected.assetHolds ?? []).filter(
                        (h) => !h.releasedAt && !h.convertedAt && h.asset.category === "NON_IT",
                      )}
                      catalogAssets={nonItAssetsQuery.data ?? []}
                      pending={markAdminReady.isPending}
                      onSubmit={async (items) => {
                        try {
                          await markAdminReady.mutateAsync({
                            id: selected.id,
                            items,
                            actorRole: "ADMIN_LOGISTICS",
                            actorUserId,
                          });
                        } catch {
                          // toast handled
                        }
                      }}
                    />
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {!selected.itReadyAt
                        ? "Waiting for Digital Infrastructure (it@scot.lk) to mark IT Ready first."
                        : !selected.hodAdminSubmittedAt
                          ? "Waiting for the department HOD to submit required Admin items."
                          : "Admin & Logistics will prepare the requested Admin items and mark Admin Ready."}
                    </p>
                  )}
                </div>
              )}

              {/* Candidate Summary / Profile Details */}
              {(selected.fullName ||
                selected.dateOfBirth ||
                selected.department?.name ||
                Object.values(selectedProfile).some(Boolean)) && (
                <div className="space-y-3 rounded-xl border border-slate-200/80 bg-muted/30 p-4 dark:border-border">
                  <div className="flex items-center gap-2">
                    <UserRound className="size-4 text-steel dark:text-primary" />
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      {isHod ? "New Employee Summary" : "Submitted Profile Details"}
                    </p>
                  </div>
                  <div className="grid gap-2.5 text-xs sm:grid-cols-2">
                    <DetailField
                      label="Title & Legal Name"
                      value={[
                        selectedProfile.title
                          ? TITLE_LABELS[selectedProfile.title]
                          : null,
                        selected.fullName,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    />
                    <DetailField label="Employee ID" value={selected.employeeId} />
                    <DetailField
                      label="Department"
                      value={selected.department?.name}
                    />
                    <DetailField label="Designation" value={selected.designation} />
                    <DetailField
                      label="Department HOD / Supervisor"
                      value={
                        selected.hodUser
                          ? formatStaffCardName(selected.hodUser)
                          : null
                      }
                    />
                    <DetailField label="Joining date" value={selected.joiningDate} />
                    <DetailField
                      label="Mobile phone"
                      value={selectedProfile.phone}
                    />
                    <DetailField
                      label="Personal email"
                      value={
                        selectedProfile.personalEmail ?? selected.expectedEmail
                      }
                    />
                    {!isHod && (
                      <>
                        <DetailField
                          label="Date of birth"
                          value={selected.dateOfBirth}
                        />
                        <DetailField
                          label="Gender"
                          value={
                            selectedProfile.gender
                              ? GENDER_LABELS[selectedProfile.gender]
                              : null
                          }
                        />
                        <DetailField
                          label="Marital status"
                          value={
                            selectedProfile.maritalStatus
                              ? MARITAL_LABELS[selectedProfile.maritalStatus]
                              : null
                          }
                        />
                        <DetailField label="NIC" value={selectedProfile.nic} />
                        <DetailField
                          label="Passport"
                          value={selectedProfile.passportNumber}
                        />
                        <DetailField
                          label="Secondary mobile"
                          value={selectedProfile.personalMobile2}
                        />
                        <DetailField
                          label="Landline"
                          value={selectedProfile.landline}
                        />
                        <DetailField
                          label="Residential address"
                          value={selectedProfile.address}
                          wide
                        />
                        <DetailField
                          label="Permanent address"
                          value={
                            selectedProfile.permanentAddress &&
                            selectedProfile.permanentAddress !==
                              selectedProfile.address
                              ? selectedProfile.permanentAddress
                              : null
                          }
                          wide
                        />
                        <DetailField
                          label="Temporary address"
                          value={selectedProfile.temporaryAddress}
                          wide
                        />
                      </>
                    )}
                  </div>

                  {!isHod &&
                    (selectedProfile.emergencyContactName ||
                      selectedProfile.emergencyContactPhone) && (
                      <div className="border-t border-slate-200/70 pt-3 dark:border-border">
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                          <HeartHandshake className="size-3.5 text-steel dark:text-primary" />
                          Emergency Contact
                        </div>
                        <div className="grid gap-2.5 text-xs sm:grid-cols-2">
                          <DetailField
                            label="Name"
                            value={selectedProfile.emergencyContactName}
                          />
                          <DetailField
                            label="Relationship"
                            value={selectedProfile.emergencyContactRelationship}
                          />
                          <DetailField
                            label="Phone"
                            value={selectedProfile.emergencyContactPhone}
                          />
                          <DetailField
                            label="Address"
                            value={selectedProfile.emergencyContactAddress}
                          />
                        </div>
                      </div>
                    )}

                  {!isHod &&
                    (selectedProfile.bankName ||
                      selectedProfile.bankAccountNumber ||
                      selectedProfile.medicalConditions ||
                      selectedProfile.allergies ||
                      selectedProfile.doctorName) && (
                      <div className="border-t border-slate-200/70 pt-3 dark:border-border">
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                          <Landmark className="size-3.5 text-steel dark:text-primary" />
                          Bank &amp; Medical Details
                        </div>
                        <div className="grid gap-2.5 text-xs sm:grid-cols-2">
                          <DetailField
                            label="Bank"
                            value={selectedProfile.bankName}
                          />
                          <DetailField
                            label="Branch"
                            value={selectedProfile.bankBranch}
                          />
                          <DetailField
                            label="Account number"
                            value={selectedProfile.bankAccountNumber}
                          />
                          <DetailField
                            label="Medical conditions"
                            value={selectedProfile.medicalConditions}
                          />
                          <DetailField
                            label="Allergies"
                            value={selectedProfile.allergies}
                          />
                          <DetailField
                            label="Doctor"
                            value={[
                              selectedProfile.doctorName,
                              selectedProfile.doctorPhone,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          />
                        </div>
                      </div>
                    )}
                </div>
              )}

              {/* Documents (HR & DI) */}
              {(isHr || isDi) && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Documents ({selected.documents.length})
                  </p>
                  {selected.documents.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No documents uploaded yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {selected.documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex flex-col gap-2 rounded-xl border border-slate-200/80 px-3 py-2 sm:flex-row sm:items-center sm:justify-between dark:border-border"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {DOCUMENT_KIND_LABELS[doc.kind]}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {doc.fileName}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              disabled={loadingDocKey === `${doc.id}:view`}
                              onClick={() =>
                                void handleOpenDocument(
                                  selected.id,
                                  doc.id,
                                  doc.fileName,
                                  "view",
                                )
                              }
                              className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs disabled:opacity-60"
                            >
                              {loadingDocKey === `${doc.id}:view` ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Eye className="size-3.5" />
                              )}
                              View
                            </button>
                            <button
                              type="button"
                              disabled={loadingDocKey === `${doc.id}:download`}
                              onClick={() =>
                                void handleOpenDocument(
                                  selected.id,
                                  doc.id,
                                  doc.fileName,
                                  "download",
                                )
                              }
                              className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs disabled:opacity-60"
                            >
                              {loadingDocKey === `${doc.id}:download` ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Download className="size-3.5" />
                              )}
                              Download
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Reserved Inventory Holds */}
              {selected.assetHolds.filter((hold) => !hold.releasedAt).length >
                0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Reserved Inventory Assets
                  </p>
                  <ul className="space-y-2">
                    {selected.assetHolds
                      .filter((hold) => !hold.releasedAt)
                      .map((hold) => (
                        <li
                          key={hold.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 dark:border-border"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {hold.asset.assetCode} · {hold.asset.name}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {hold.asset.category === "IT" ? "IT" : "Admin"} ·
                              Held by {formatStaffCardName(hold.assignedBy)}
                            </p>
                          </div>
                          {!hold.convertedAt &&
                            (isDi || isHr) &&
                            selected.status !== "ENROLLED" && (
                              <WriteButton
                                type="button"
                                pending={releaseAsset.isPending}
                                onClick={async () => {
                                  if (!actorUserId) return;
                                  try {
                                    await releaseAsset.mutateAsync({
                                      id: selected.id,
                                      holdId: hold.id,
                                      actorRole: view,
                                      actorUserId,
                                    });
                                  } catch {
                                    // toast handled
                                  }
                                }}
                                className="btn-outline h-8 rounded-lg px-2 text-xs"
                              >
                                Release
                              </WriteButton>
                            )}
                        </li>
                      ))}
                  </ul>
                </div>
              )}

              {/* Enrolled History Banner */}
              {selected.status === "ENROLLED" && selected.enrolledUser && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <p className="font-semibold">
                    Enrolled into SCOT Campus Staff Registry
                  </p>
                  <p className="mt-1">
                    {formatStaffCardName(selected.enrolledUser)} · Staff ID{" "}
                    <span className="font-mono font-semibold">
                      {selected.enrolledUser.employeeId ?? selected.employeeId ?? "—"}
                    </span>{" "}
                    ·{" "}
                    <span className="font-mono">{selected.enrolledUser.email}</span>
                    {selected.enrolledAt
                      ? ` · Enrolled ${new Date(selected.enrolledAt).toLocaleString()}`
                      : ""}
                  </p>
                </div>
              )}

              {/* HR Enrollment Gate Banner */}
              {isHr && selected.status === "CONFIRMED" && !canEnrollNow && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/35 dark:text-amber-200">
                  <Lock className="size-4 shrink-0" />
                  <span>
                    {!selected.hodItSubmittedAt || !selected.hodAdminSubmittedAt
                      ? "Waiting for the department HOD to submit required IT & Admin items."
                      : !selected.itReadyAt
                        ? "Waiting for Digital Infrastructure (it@scot.lk) to assign the @scot.lk email and mark IT assets ready."
                        : !selected.adminReadyAt
                          ? "IT is ready. Waiting for Admin & Logistics to mark Admin assets ready."
                          : joiningDatePassed
                            ? `All assets are ready, but joining date (${selected.joiningDate}) has passed. Update the joining date to today (${todayColombo}) to enroll, or delete this record.`
                            : `All IT & Admin assets are ready! Enrollment unlocks on the joining date (${selected.joiningDate}).`}
                  </span>
                </div>
              )}
            </div>
          )}

          {isHr && selected && selected.status !== "ENROLLED" && (
            <DialogFooter className="gap-2 sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(selected)}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 px-3.5 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-900/70 dark:text-rose-300 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="size-4" />
                  Delete record
                </button>
                {selected.status !== "CANCELLED" && (
                  <button
                    type="button"
                    onClick={() => setCancelOpen(true)}
                    className="btn-outline h-10 cursor-pointer rounded-lg px-3.5 text-sm text-slate-600 dark:text-slate-300"
                  >
                    Cancel invite
                  </button>
                )}
              </div>

              {selected.status === "CONFIRMED" && (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    disabled={!canEnrollNow}
                    title={
                      canEnrollNow
                        ? "Enroll employee into SCOT Campus UMS"
                        : !selected.hodItSubmittedAt ||
                            !selected.hodAdminSubmittedAt
                          ? "Waiting for HOD requirements"
                          : !selected.itReadyAt
                            ? "Waiting for IT preparation"
                            : !selected.adminReadyAt
                              ? "Waiting for Admin preparation"
                              : `Available only on joining date (${selected.joiningDate})`
                    }
                    onClick={() => setEnrollOpen(true)}
                    className="btn-primary inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {canEnrollNow ? (
                      <Link2 className="size-4" />
                    ) : (
                      <Lock className="size-4" />
                    )}
                    Enroll
                  </button>
                </div>
              )}
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* HOD Requirements Popup */}
      <HodRequirementsDialog
        open={Boolean(hodReqTarget)}
        onOpenChange={(open) => !open && setHodReqTarget(null)}
        kind={hodReqTarget?.kind ?? "it"}
        candidate={hodReqTarget?.candidate ?? null}
        pending={submitHodIt.isPending || submitHodAdmin.isPending}
        onSubmit={async (items) => {
          if (!hodReqTarget || !actorUserId) return;
          const role = view === "COO" ? "COO" : "HOD";
          if (hodReqTarget.kind === "it") {
            await submitHodIt.mutateAsync({
              id: hodReqTarget.candidate.id,
              items,
              actorRole: role,
              actorUserId,
            });
          } else {
            await submitHodAdmin.mutateAsync({
              id: hodReqTarget.candidate.id,
              items,
              actorRole: role,
              actorUserId,
            });
          }
          setHodReqTarget(null);
        }}
      />

      {/* HR New Onboarding Link Dialog (15+ days joining date, Department & Designation dropdowns) */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New onboarding link</DialogTitle>
            <DialogDescription>
              Create a private joining link. Joining date must be at least 15 days from today so HR, HOD, IT, and Admin have time to prepare.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5">
            <div>
              <Label htmlFor="expectedName">Expected name</Label>
              <Input
                id="expectedName"
                value={expectedName}
                onChange={(e) => setExpectedName(e.target.value)}
                placeholder="e.g. Kasun Perera"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="expectedEmail">Personal email</Label>
              <Input
                id="expectedEmail"
                type="email"
                value={expectedEmail}
                onChange={(e) => setExpectedEmail(e.target.value)}
                placeholder="candidate@gmail.com"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="inviteDepartment">Department *</Label>
              <Select
                value={inviteDepartmentId}
                onValueChange={setInviteDepartmentId}
              >
                <SelectTrigger id="inviteDepartment" className="mt-1.5">
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  {activeDepartments.map((dept) => (
                    <SelectItem key={dept.id} value={dept.id}>
                      {dept.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {inviteDepartmentId && (
                <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                  <Building2 className="size-3" />
                  Auto-selected HOD/Supervisor:{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {autoSelectedHodForInvite
                      ? `${formatStaffCardName(autoSelectedHodForInvite)} (${autoSelectedHodForInvite.role})`
                      : "Will be resolved automatically"}
                  </span>
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="inviteDesignation">Designation *</Label>
              <Select
                value={inviteDesignationChoice}
                onValueChange={setInviteDesignationChoice}
              >
                <SelectTrigger id="inviteDesignation" className="mt-1.5">
                  <SelectValue placeholder="Select designation" />
                </SelectTrigger>
                <SelectContent>
                  {designationOptions.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                  <SelectItem value={OTHER_DESIGNATION_VALUE}>
                    Other (type manually)
                  </SelectItem>
                </SelectContent>
              </Select>
              {inviteDesignationChoice === OTHER_DESIGNATION_VALUE && (
                <Input
                  value={inviteCustomDesignation}
                  onChange={(e) => setInviteCustomDesignation(e.target.value)}
                  placeholder="Enter custom designation"
                  className="mt-2"
                />
              )}
            </div>
            <div>
              <Label htmlFor="joiningDate">
                Joining date * (minimum {minJoiningDate})
              </Label>
              <Input
                id="joiningDate"
                type="date"
                min={minJoiningDate}
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="mt-1.5"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Joining date must be at least 15 days from today ({minJoiningDate} or later).
              </p>
            </div>
            <div>
              <Label htmlFor="notes">Note</Label>
              <Input
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional internal note"
                className="mt-1.5"
              />
            </div>
          </div>
          <DialogFooter>
            <WriteButton
              type="button"
              pending={createInvite.isPending}
              onClick={async () => {
                if (!actorUserId) return;
                if (!inviteDepartmentId) {
                  toast.error("Please select a department");
                  return;
                }
                const resolvedDesignation =
                  inviteDesignationChoice === OTHER_DESIGNATION_VALUE
                    ? inviteCustomDesignation.trim()
                    : inviteDesignationChoice.trim();
                if (!resolvedDesignation) {
                  toast.error("Please select or enter a designation");
                  return;
                }
                if (!joiningDate || joiningDate < minJoiningDate) {
                  toast.error(
                    `Joining date must be at least 15 days from today (${minJoiningDate} or later)`,
                  );
                  return;
                }
                try {
                  const created = await createInvite.mutateAsync({
                    expectedName: expectedName.trim() || undefined,
                    expectedEmail: expectedEmail.trim() || undefined,
                    joiningDate,
                    departmentId: inviteDepartmentId,
                    designation: resolvedDesignation,
                    notes: notes.trim() || undefined,
                    actorRole: "HR",
                    actorUserId,
                  });
                  setInviteOpen(false);
                  openCandidate(created);
                  if (created.token) await copyLink(created.token);
                } catch {
                  // toast handled
                }
              }}
              className="btn-primary h-10 w-full rounded-lg px-4 text-sm sm:w-auto"
            >
              Create and copy link
            </WriteButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Enroll Staff Form Dialog (fully prefilled!) */}
      {selected && (
        <StaffFormDialog
          open={enrollOpen}
          onOpenChange={setEnrollOpen}
          actorView="HR"
          saving={enroll.isPending}
          createTitle="Enroll employee"
          createDescription="Employee ID, Department, Designation, official SCOT email, personal details, emergency contact, bank details, and joining documents are prefilled automatically."
          submitLabel="Enroll"
          prefill={{
            employeeId: selected.employeeId ?? "",
            departmentId: selected.departmentId ?? "",
            designation: selected.designation ?? "",
            email: selected.scotEmail ?? "",
            title: selectedProfile.title,
            firstName: selected.firstName ?? "",
            lastName: selected.lastName ?? "",
            fullName: selected.fullName ?? selected.displayName,
            dateOfBirth: selected.dateOfBirth ?? "",
            joinedAt: selected.joiningDate,
            gender: selectedProfile.gender,
            maritalStatus: selectedProfile.maritalStatus,
            nic: selectedProfile.nic ?? "",
            phone: selectedProfile.phone ?? "",
            personalEmail:
              selectedProfile.personalEmail ?? selected.expectedEmail ?? "",
            address: selectedProfile.address ?? "",
            emergencyContactName: selectedProfile.emergencyContactName ?? "",
            emergencyContactRelationship:
              selectedProfile.emergencyContactRelationship ?? "",
            emergencyContactPhone: selectedProfile.emergencyContactPhone ?? "",
            emergencyContactAddress:
              selectedProfile.emergencyContactAddress ?? "",
            passportNumber: selectedProfile.passportNumber ?? "",
            permanentAddress:
              selectedProfile.permanentAddress ?? selectedProfile.address ?? "",
            temporaryAddress: selectedProfile.temporaryAddress ?? "",
            landline: selectedProfile.landline ?? "",
            personalMobile2: selectedProfile.personalMobile2 ?? "",
            bankName: selectedProfile.bankName ?? "",
            bankAccountNumber: selectedProfile.bankAccountNumber ?? "",
            bankBranch: selectedProfile.bankBranch ?? "",
            medicalConditions: selectedProfile.medicalConditions ?? "",
            allergies: selectedProfile.allergies ?? "",
            doctorName: selectedProfile.doctorName ?? "",
            doctorPhone: selectedProfile.doctorPhone ?? "",
          }}
          onCreate={async (payload) => {
            if (!actorUserId) throw new Error("HR account is not ready");
            try {
              await enroll.mutateAsync({
                id: selected.id,
                payload: { ...payload, actorUserId, actorRole: "HR" },
              });
              setEnrollOpen(false);
            } catch (error) {
              throw error;
            }
          }}
          onUpdate={async () => undefined}
        />
      )}

      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this invitation?</AlertDialogTitle>
            <AlertDialogDescription>
              The public form will close and any held IT or Admin assets will return to stock.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep invitation</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!selected || !actorUserId || cancel.isPending) return;
                void (async () => {
                  try {
                    await cancel.mutateAsync({
                      id: selected.id,
                      actorRole: "HR",
                      actorUserId,
                    });
                    setCancelOpen(false);
                    closeCandidate();
                  } catch {
                    // toast handled
                  }
                })();
              }}
            >
              Cancel invitation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Permanently delete onboarding record?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove{" "}
              <span className="font-semibold text-foreground">
                {deleteTarget?.displayName}
              </span>
              , all uploaded documents, and any related onboarding alerts. Any held IT or Admin
              assets will be automatically released back to available stock.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep record</AlertDialogCancel>
            <AlertDialogAction
              className="bg-rose-600 text-white hover:bg-rose-700"
              onClick={() => {
                if (!deleteTarget || !actorUserId || deleteRecord.isPending) return;
                const targetId = deleteTarget.id;
                void (async () => {
                  try {
                    await deleteRecord.mutateAsync({
                      id: targetId,
                      actorRole: "HR",
                      actorUserId,
                    });
                    setDeleteTarget(null);
                    if (selectedId === targetId) closeCandidate();
                  } catch {
                    // toast handled
                  }
                })();
              }}
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function HrConfirmSection({
  candidate,
  suggestedEmployeeId,
  departments,
  designationOptions,
  pending,
  onConfirm,
}: {
  candidate: OnboardingCandidate;
  suggestedEmployeeId: string;
  departments: Array<{ id: string; name: string }>;
  designationOptions: string[];
  pending: boolean;
  onConfirm: (payload: {
    employeeId: string;
    departmentId?: string;
    designation?: string;
  }) => Promise<void>;
}) {
  const [typedEmployeeId, setTypedEmployeeId] = useState<string | null>(
    candidate.employeeId ?? null,
  );
  const [departmentId, setDepartmentId] = useState(
    candidate.departmentId ?? "",
  );
  const [designationChoice, setDesignationChoice] = useState(
    candidate.designation ?? "",
  );
  const [customDesignation, setCustomDesignation] = useState("");

  const employeeIdValue = typedEmployeeId ?? suggestedEmployeeId;
  const needsDepartment = !candidate.departmentId;
  const needsDesignation = !candidate.designation;

  const handleConfirm = async () => {
    const cleanedId = employeeIdValue.trim().toUpperCase();
    if (!/^(\d+|T\d+)$/.test(cleanedId)) {
      toast.error(
        "Enter a valid Employee ID (digits like 185 or temporary T12)",
      );
      return;
    }
    const resolvedDept = candidate.departmentId || departmentId;
    if (!resolvedDept) {
      toast.error("Select a department before confirming");
      return;
    }
    const resolvedDesignation =
      candidate.designation ||
      (designationChoice === OTHER_DESIGNATION_VALUE
        ? customDesignation.trim()
        : designationChoice.trim());
    if (!resolvedDesignation) {
      toast.error("Select or enter a designation before confirming");
      return;
    }
    await onConfirm({
      employeeId: cleanedId,
      departmentId: resolvedDept,
      designation: resolvedDesignation,
    });
  };

  return (
    <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900/70 dark:bg-blue-950/25">
      <div className="flex items-center gap-2">
        <IdCard className="size-4 text-steel dark:text-primary" />
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Assign Employee ID &amp; Send to Department HOD
        </h3>
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-300">
        Confirming this submission locks the Employee ID and automatically notifies{" "}
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {candidate.hodUser
            ? formatStaffCardName(candidate.hodUser)
            : "the department HOD / COO"}
        </span>{" "}
        to submit required IT &amp; Admin assets today.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="confirmEmployeeId">Employee ID *</Label>
          <Input
            id="confirmEmployeeId"
            value={employeeIdValue}
            onChange={(e) => setTypedEmployeeId(e.target.value.toUpperCase())}
            placeholder="e.g. 185 or T12"
            className="mt-1.5 bg-white font-mono text-sm dark:bg-card"
          />
        </div>
        {!needsDepartment && !needsDesignation ? (
          <div className="flex flex-col justify-end text-xs text-slate-500">
            <span>
              Department:{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                {candidate.department?.name ?? "—"}
              </strong>
            </span>
            <span>
              Designation:{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                {candidate.designation ?? "—"}
              </strong>
            </span>
          </div>
        ) : null}
        {needsDepartment && (
          <div>
            <Label htmlFor="confirmDepartment">Department *</Label>
            <Select value={departmentId} onValueChange={setDepartmentId}>
              <SelectTrigger id="confirmDepartment" className="mt-1.5 bg-white dark:bg-card">
                <SelectValue placeholder="Select department" />
              </SelectTrigger>
              <SelectContent>
                {departments.map((dept) => (
                  <SelectItem key={dept.id} value={dept.id}>
                    {dept.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {needsDesignation && (
          <div className="sm:col-span-2">
            <Label htmlFor="confirmDesignation">Designation *</Label>
            <Select
              value={designationChoice}
              onValueChange={setDesignationChoice}
            >
              <SelectTrigger id="confirmDesignation" className="mt-1.5 bg-white dark:bg-card">
                <SelectValue placeholder="Select designation" />
              </SelectTrigger>
              <SelectContent>
                {designationOptions.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
                <SelectItem value={OTHER_DESIGNATION_VALUE}>
                  Other (type manually)
                </SelectItem>
              </SelectContent>
            </Select>
            {designationChoice === OTHER_DESIGNATION_VALUE && (
              <Input
                value={customDesignation}
                onChange={(e) => setCustomDesignation(e.target.value)}
                placeholder="Enter custom designation"
                className="mt-2 bg-white dark:bg-card"
              />
            )}
          </div>
        )}
      </div>
      <div className="flex justify-end pt-1">
        <WriteButton
          type="button"
          pending={pending}
          onClick={handleConfirm}
          className="btn-primary h-10 rounded-lg px-4 text-sm font-semibold"
        >
          Confirm &amp; Send to HOD
        </WriteButton>
      </div>
    </div>
  );
}

function DiPreparationSection({
  initialEmail,
  hodRequestedItems,
  heldAssets = [],
  catalogAssets,
  pending,
  onSubmit,
}: {
  initialEmail: string;
  hodRequestedItems: string[];
  heldAssets?: OnboardingCandidate["assetHolds"];
  catalogAssets: Asset[];
  pending: boolean;
  onSubmit: (payload: {
    scotEmail: string;
    items: Array<{
      assetId?: string;
      name: string;
      serialNumber?: string;
      quantity: number;
    }>;
  }) => Promise<void>;
}) {
  const [scotEmail, setScotEmail] = useState(initialEmail);
  const [rows, setRows] = useState<PrepRow[]>(() =>
    buildRowsFromRequested(hodRequestedItems, heldAssets),
  );

  const handleSubmit = async () => {
    const cleanedEmail = scotEmail.trim().toLowerCase();
    if (!cleanedEmail || !/^[^\s@]+@scot\.lk$/i.test(cleanedEmail)) {
      toast.error("Enter a valid official @scot.lk email address");
      return;
    }
    const items = rows
      .filter((row) => row.checked && row.name.trim())
      .map((row) => ({
        ...(row.assetId ? { assetId: row.assetId } : {}),
        name: row.name.trim(),
        ...(row.serialNumber.trim()
          ? { serialNumber: row.serialNumber.trim() }
          : {}),
        quantity: Math.max(1, Number.parseInt(row.quantity, 10) || 1),
      }));
    if (items.length === 0) {
      toast.error("Tick at least one IT asset row before clicking Mark IT Ready");
      return;
    }
    await onSubmit({ scotEmail: cleanedEmail, items });
  };

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor="scotEmailInput">Official SCOT Email (@scot.lk) *</Label>
        <Input
          id="scotEmailInput"
          type="email"
          value={scotEmail}
          onChange={(e) => setScotEmail(e.target.value)}
          placeholder="firstname.lastname@scot.lk"
          className="mt-1.5 font-mono text-sm"
        />
        <p className="mt-1 text-[11px] text-slate-500">
          The new employee will sign in to SCOT Campus UMS using this @scot.lk email.
        </p>
      </div>

      {heldAssets.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {heldAssets.length} IT asset{heldAssets.length === 1 ? "" : "s"} already reserved from IT Assets Register (pre-selected below).
        </div>
      )}

      <AssetRowsBuilder
        label="HOD-requested IT items (tick ready items, add serial/qty or extra rows)"
        rows={rows}
        setRows={setRows}
        catalogAssets={catalogAssets}
        namePlaceholder="e.g. 4P cores Laptop, Monitor, Wireless Mouse"
      />

      <div className="flex justify-end">
        <WriteButton
          type="button"
          pending={pending}
          onClick={handleSubmit}
          className="btn-primary inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold"
        >
          <CheckCircle2 className="size-4" />
          Mark IT Ready
        </WriteButton>
      </div>
    </div>
  );
}

function AdminPreparationSection({
  hodRequestedItems,
  heldAssets = [],
  catalogAssets,
  pending,
  onSubmit,
}: {
  hodRequestedItems: string[];
  heldAssets?: OnboardingCandidate["assetHolds"];
  catalogAssets: Asset[];
  pending: boolean;
  onSubmit: (
    items: Array<{
      assetId?: string;
      name: string;
      serialNumber?: string;
      quantity: number;
    }>,
  ) => Promise<void>;
}) {
  const [rows, setRows] = useState<PrepRow[]>(() =>
    buildRowsFromRequested(hodRequestedItems, heldAssets),
  );

  const handleSubmit = async () => {
    const items = rows
      .filter((row) => row.checked && row.name.trim())
      .map((row) => ({
        ...(row.assetId ? { assetId: row.assetId } : {}),
        name: row.name.trim(),
        ...(row.serialNumber.trim()
          ? { serialNumber: row.serialNumber.trim() }
          : {}),
        quantity: Math.max(1, Number.parseInt(row.quantity, 10) || 1),
      }));
    if (items.length === 0) {
      toast.error(
        "Tick at least one Admin asset row before clicking Mark Admin Ready",
      );
      return;
    }
    await onSubmit(items);
  };

  return (
    <div className="space-y-4">
      {heldAssets.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {heldAssets.length} Non-IT asset{heldAssets.length === 1 ? "" : "s"} already reserved from Admin Assets Register (pre-selected below).
        </div>
      )}

      <AssetRowsBuilder
        label="HOD-requested Admin items (tick ready items, add serial/qty or extra rows)"
        rows={rows}
        setRows={setRows}
        catalogAssets={catalogAssets}
        namePlaceholder="e.g. Dialog SIM, Table, Chair, Stationary items"
      />

      <div className="flex justify-end">
        <WriteButton
          type="button"
          pending={pending}
          onClick={handleSubmit}
          className="btn-primary inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold"
        >
          <CheckCircle2 className="size-4" />
          Mark Admin Ready
        </WriteButton>
      </div>
    </div>
  );
}

function AssetRowsBuilder({
  label,
  rows,
  setRows,
  catalogAssets,
  namePlaceholder,
}: {
  label: string;
  rows: PrepRow[];
  setRows: React.Dispatch<React.SetStateAction<PrepRow[]>>;
  catalogAssets: Asset[];
  namePlaceholder: string;
}) {
  const allChecked = rows.length > 0 && rows.every((r) => r.checked);

  const updateRow = (key: string, patch: Partial<PrepRow>) => {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  const removeRow = (key: string) => {
    setRows((current) =>
      current.length <= 1
        ? [makePrepRow()]
        : current.filter((row) => row.key !== key),
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          {label} *
        </Label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setRows((current) =>
                current.map((r) => ({ ...r, checked: !allChecked })),
              )
            }
            className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
          >
            <Check className="size-3.5" />
            {allChecked ? "Uncheck all" : "Select all"}
          </button>
          <button
            type="button"
            onClick={() => setRows((current) => [...current, makePrepRow()])}
            className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
          >
            <Plus className="size-3.5" />
            Add row
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {rows.map((row, idx) => {
          const pickedByOtherRows = new Set(
            rows
              .filter((other) => other.key !== row.key && other.assetId)
              .map((other) => other.assetId),
          );
          return (
            <div
              key={row.key}
              className={cn(
                "grid gap-2 rounded-xl border p-3 transition-colors sm:grid-cols-12",
                row.checked
                  ? "border-emerald-200 bg-emerald-50/35 dark:border-emerald-900/60 dark:bg-emerald-950/15"
                  : "border-slate-200/80 bg-muted/20 opacity-70 dark:border-border",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-12">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <input
                    type="checkbox"
                    checked={row.checked}
                    onChange={(e) =>
                      updateRow(row.key, { checked: e.target.checked })
                    }
                    className="size-4 rounded border-slate-300 accent-emerald-600"
                  />
                  <span>
                    {row.fromHod
                      ? `HOD Requested #${idx + 1}`
                      : `Additional Item #${idx + 1}`}
                  </span>
                </label>

                {catalogAssets.length > 0 && (
                  <div className="min-w-0 flex-1 sm:max-w-xs">
                    <Select
                      value={row.assetId || "__custom__"}
                      onValueChange={(value) => {
                        if (value === "__custom__") {
                          updateRow(row.key, { assetId: "" });
                          return;
                        }
                        const found = catalogAssets.find(
                          (item) => item.id === value,
                        );
                        if (found) {
                          updateRow(row.key, {
                            checked: true,
                            assetId: found.id,
                            name: `${found.assetCode} · ${found.name}`,
                            serialNumber: found.serialNumber || "",
                            quantity: "1",
                          });
                        }
                      }}
                    >
                      <SelectTrigger className="h-8 bg-white text-xs dark:bg-card">
                        <SelectValue placeholder="Link inventory asset (optional)" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__custom__">
                          Manual / custom item
                        </SelectItem>
                        {catalogAssets.map((asset) => (
                          <SelectItem
                            key={asset.id}
                            value={asset.id}
                            disabled={pickedByOtherRows.has(asset.id)}
                          >
                            {asset.assetCode} · {asset.name}
                            {asset.serialNumber
                              ? ` (SN: ${asset.serialNumber})`
                              : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="sm:col-span-6">
                <Input
                  value={row.name}
                  onChange={(e) => updateRow(row.key, { name: e.target.value })}
                  placeholder={`Item #${idx + 1} (${namePlaceholder})`}
                  className="h-9 bg-white text-xs dark:bg-card"
                />
              </div>
              <div className="sm:col-span-3">
                <Input
                  value={row.serialNumber}
                  onChange={(e) =>
                    updateRow(row.key, { serialNumber: e.target.value })
                  }
                  placeholder="Serial / Tag No."
                  className="h-9 bg-white font-mono text-xs dark:bg-card"
                />
              </div>
              <div className="flex items-center gap-1.5 sm:col-span-3">
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={row.quantity}
                  onChange={(e) =>
                    updateRow(row.key, { quantity: e.target.value })
                  }
                  aria-label="Quantity"
                  placeholder="Qty"
                  className="h-9 bg-white text-xs dark:bg-card"
                />
                <button
                  type="button"
                  onClick={() => removeRow(row.key)}
                  aria-label="Remove row"
                  className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PreparedStageSummary({
  email,
  readyBy,
  readyAt,
  items,
}: {
  email?: string | null;
  readyBy: string;
  readyAt: string;
  items: OnboardingPreparationItem[];
}) {
  return (
    <div className="space-y-2.5 text-xs">
      <p className="text-slate-500 dark:text-slate-400">
        Marked ready by{" "}
        <span className="font-medium text-slate-700 dark:text-slate-200">
          {readyBy}
        </span>{" "}
        on {new Date(readyAt).toLocaleString()}
      </p>
      {email && (
        <div className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-mono text-xs font-semibold text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
          <Mail className="size-3.5 shrink-0" />
          <span className="truncate">{email}</span>
        </div>
      )}
      {items.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-2">Asset</th>
                <th className="px-3 py-2">Serial / Tag No.</th>
                <th className="px-3 py-2 text-right">Qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-border">
              {items.map((item, idx) => (
                <tr key={idx}>
                  <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-100">
                    {item.name}
                  </td>
                  <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-300">
                    {item.serialNumber || "—"}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                    {item.quantity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function OnboardingKpi({
  label,
  value,
  sub,
  icon: Icon,
  tone = "navy",
  active,
  onClick,
}: {
  label: string;
  value: number;
  sub: string;
  icon: typeof UserPlus;
  tone?: "navy" | "rose" | "amber" | "emerald";
  active?: boolean;
  onClick?: () => void;
}) {
  const iconTone =
    tone === "rose"
      ? "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
      : tone === "amber"
        ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
        : tone === "emerald"
          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
          : "bg-navy/8 text-navy dark:bg-gold/15 dark:text-gold";
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex cursor-pointer items-center justify-between gap-3 rounded-2xl border bg-white/90 p-3.5 text-left shadow-sm transition-all hover:shadow-md dark:bg-card/90",
        active
          ? "border-navy ring-1 ring-navy/25 dark:border-gold dark:ring-gold/30"
          : "border-slate-200/80 dark:border-border",
      )}
    >
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <p className="mt-1 font-sans text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
          {value}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
          {sub}
        </p>
      </div>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", iconTone)}>
        <Icon className="size-5" />
      </span>
    </button>
  );
}

function StageChip({
  label,
  done,
  partial,
}: {
  label: string;
  done: boolean;
  partial?: boolean;
}) {
  return (
    <span
      className={cn(
        "rounded border px-1.5 py-0.5 text-[10px] font-medium",
        done
          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          : partial
            ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
            : "border-slate-200 bg-slate-50 text-slate-500 dark:border-border dark:bg-muted dark:text-slate-400",
      )}
    >
      {label}
    </span>
  );
}

function DetailField({
  label,
  value,
  wide,
}: {
  label: string;
  value?: string | null;
  wide?: boolean;
}) {
  if (!value?.trim()) return null;
  return (
    <div className={cn("min-w-0", wide && "sm:col-span-2")}>
      <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-0.5 break-words [overflow-wrap:anywhere] text-xs font-medium text-slate-900 dark:text-slate-100">
        {value}
      </p>
    </div>
  );
}
