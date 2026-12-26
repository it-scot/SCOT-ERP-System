"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { Building2, CalendarClock, DoorOpen, FileText, Ticket, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { SearchableAssetSelect } from "@/components/erp/assets/SearchableAssetSelect";
import { SearchableDepartmentSelect } from "@/components/erp/assets/SearchableDepartmentSelect";
import { SearchableRoomSelect } from "@/components/erp/assets/SearchableRoomSelect";
import {
  ONBOARDING_VALUE_PREFIX,
  SearchableStaffSelect,
  type OnboardingPickerOption,
} from "@/components/erp/assets/SearchableStaffSelect";
import { SearchableTicketSelect } from "@/components/erp/assets/SearchableTicketSelect";
import { assetKeys, useAssignAsset } from "@/hooks/use-assets";
import { useBuildings, useClassrooms } from "@/hooks/use-bookings";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDepartments } from "@/hooks/use-departments";
import { onboardingKeys, useOnboardingList } from "@/hooks/use-onboarding";
import { useSettings } from "@/hooks/use-settings";
import { useTickets } from "@/hooks/use-tickets";
import { useUsers } from "@/hooks/use-users";
import { downloadAssetDocumentPdf } from "@/lib/asset-document-pdf";
import {
  ASSET_CONDITION_LABELS,
  ASSET_CONDITIONS,
  assetScopeRole,
  defaultHandoverCondition,
  type Asset,
  type AssetCategory,
  type AssetCondition,
  type RepairRecord,
} from "@/lib/assets";
import { assignOnboardingAsset } from "@/lib/onboarding";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

const conditionSelectClass =
  "h-8 min-w-[7.5rem] rounded-lg border border-input bg-card px-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring dark:bg-card";

type AssignTarget = "employee" | "department" | "room";

const buildingCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function AssignAssetDialog({
  open,
  actorUserId,
  assets,
  repairs,
  presetAssetId,
  presetRepairId,
  presetUserId,
  presetTemporary,
  scope,
  onClose,
}: {
  open: boolean;
  actorUserId: string;
  assets: Asset[];
  repairs: RepairRecord[];
  presetAssetId?: string | null;
  presetRepairId?: string | null;
  presetUserId?: string | null;
  presetTemporary?: boolean;
  scope: AssetCategory;
  onClose: () => void;
}) {
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const actorRole = assetScopeRole(scope);
  const queryClient = useQueryClient();
  const actor = useDashboardActor();
  const assign = useAssignAsset();
  const usersQuery = useUsers();
  const departmentsQuery = useDepartments();
  const buildingsQuery = useBuildings();
  const classroomsQuery = useClassrooms();
  const settingsQuery = useSettings();
  const onboardingQuery = useOnboardingList(
    open ? actorUserId : null,
    open ? actorRole : null,
  );
  const ticketsQuery = useTickets(
    open && scope === "IT" && actorUserId
      ? { actorUserId, actorRole }
      : null,
  );

  const [assetIds, setAssetIds] = useState<string[]>([]);
  const [conditions, setConditions] = useState<Record<string, AssetCondition>>({});
  const [target, setTarget] = useState<AssignTarget>("employee");
  const [userId, setUserId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [buildingFilter, setBuildingFilter] = useState("ALL");
  const [classroomId, setClassroomId] = useState("");
  const [isTemporary, setIsTemporary] = useState(false);
  const [repairRecordId, setRepairRecordId] = useState("");
  const [linkedTicketId, setLinkedTicketId] = useState("");
  const [generateOnboardingPdf, setGenerateOnboardingPdf] = useState(true);
  const [notes, setNotes] = useState("");
  const [holdingOnboarding, setHoldingOnboarding] = useState(false);

  const available = useMemo(
    () => assets.filter((asset) => asset.status === "AVAILABLE"),
    [assets],
  );
  const selectedAssets = useMemo(
    () => available.filter((asset) => assetIds.includes(asset.id)),
    [available, assetIds],
  );
  const openRepairs = useMemo(
    () => repairs.filter((repair) => repair.status === "PENDING" || repair.status === "IN_PROGRESS"),
    [repairs],
  );
  const staff = usersQuery.data ?? [];
  const isLoanFlow = Boolean(presetTemporary || presetRepairId);

  const activeClassrooms = useMemo(
    () => (classroomsQuery.data ?? []).filter((room) => room.isActive),
    [classroomsQuery.data],
  );

  const buildingOptions = useMemo(() => {
    const names = new Set<string>();
    for (const b of buildingsQuery.data ?? []) {
      if (b.name.trim()) names.add(b.name.trim());
    }
    for (const room of activeClassrooms) {
      if (room.location.trim()) names.add(room.location.trim());
    }
    return Array.from(names).sort((a, b) => buildingCollator.compare(a, b));
  }, [activeClassrooms, buildingsQuery.data]);

  const openOnboardingList = useMemo(
    () =>
      (onboardingQuery.data ?? []).filter(
        (c) => c.status === "SUBMITTED" || c.status === "CONFIRMED",
      ),
    [onboardingQuery.data],
  );

  const onboardingPickerOptions = useMemo<OnboardingPickerOption[]>(
    () =>
      openOnboardingList.map((cand) => ({
        id: cand.id,
        displayName: cand.displayName,
        joiningDate: cand.joiningDate,
        departmentName: cand.department?.name ?? null,
        designation: cand.designation,
        employeeId: cand.employeeId,
        scotEmail: cand.scotEmail,
        requestedCount:
          scope === "IT"
            ? cand.hodItRequestedItems?.length ?? 0
            : cand.hodAdminRequestedItems?.length ?? 0,
      })),
    [openOnboardingList, scope],
  );

  const isOnboardingTarget =
    target === "employee" && userId.startsWith(ONBOARDING_VALUE_PREFIX);
  const selectedCandidate = useMemo(
    () =>
      isOnboardingTarget
        ? openOnboardingList.find(
            (c) => c.id === userId.slice(ONBOARDING_VALUE_PREFIX.length),
          ) ?? null
        : null,
    [isOnboardingTarget, openOnboardingList, userId],
  );

  const ticketOptions = useMemo(
    () =>
      (ticketsQuery.data ?? []).map((t) => ({
        id: t.id,
        ticketNo: t.ticketNo,
        title: t.title,
        status: t.status,
      })),
    [ticketsQuery.data],
  );

  useEffect(() => {
    if (!open) return;
    const preset =
      presetAssetId && available.some((asset) => asset.id === presetAssetId)
        ? [presetAssetId]
        : [];
    setAssetIds(preset);
    setConditions(() => {
      const next: Record<string, AssetCondition> = {};
      for (const id of preset) {
        const asset = available.find((row) => row.id === id);
        if (asset) next[id] = defaultHandoverCondition(asset);
      }
      return next;
    });
    setTarget("employee");
    setUserId(presetUserId ?? "");
    setDepartmentId("");
    setBuildingFilter("ALL");
    setClassroomId("");
    setIsTemporary(Boolean(presetTemporary || presetRepairId));
    setRepairRecordId(presetRepairId ?? "");
    setLinkedTicketId("");
    setGenerateOnboardingPdf(true);
    setNotes(
      presetTemporary || presetRepairId
        ? "Temporary replacement while the original asset is repaired."
        : "",
    );
  }, [available, open, presetAssetId, presetRepairId, presetTemporary, presetUserId]);

  useEffect(() => {
    if (!open) return;
    setConditions((current) => {
      const next: Record<string, AssetCondition> = {};
      for (const asset of selectedAssets) {
        next[asset.id] = current[asset.id] ?? defaultHandoverCondition(asset);
      }
      return next;
    });
  }, [open, selectedAssets]);

  useEffect(() => {
    if (target === "department" || target === "room" || isOnboardingTarget) {
      setIsTemporary(false);
      setRepairRecordId("");
    }
    if (target === "department" || isOnboardingTarget) {
      setLinkedTicketId("");
    }
  }, [target, isOnboardingTarget]);

  const submit = async () => {
    if (!assetIds.length) {
      toast.error(`Select at least one available ${noun} asset`);
      return;
    }
    if (target === "department") {
      if (!departmentId) {
        toast.error("Select a department");
        return;
      }
    } else if (target === "room") {
      if (!classroomId) {
        toast.error("Select a room");
        return;
      }
    } else if (!userId) {
      toast.error("Select a staff member or onboarding joiner");
      return;
    }

    if (selectedCandidate) {
      setHoldingOnboarding(true);
      try {
        for (const asset of selectedAssets) {
          await assignOnboardingAsset(selectedCandidate.id, {
            assetId: asset.id,
            condition: conditions[asset.id] ?? defaultHandoverCondition(asset),
            notes: notes.trim() || undefined,
            actorRole,
            actorUserId,
          });
        }
        void queryClient.invalidateQueries({ queryKey: assetKeys.all });
        void queryClient.invalidateQueries({ queryKey: onboardingKeys.all });

        if (generateOnboardingPdf) {
          const todayStamp = new Date().toISOString().slice(0, 10).replaceAll("-", "");
          const docNo = `ONB-${scope === "IT" ? "IT" : "ADM"}-${selectedCandidate.employeeId || "NEW"}-${todayStamp}`;
          try {
            await downloadAssetDocumentPdf({
              kind: "ONBOARDING_HANDOVER",
              documentNo: docNo,
              logoUrl: settingsQuery.data?.campusLogoUrl,
              employee: {
                fullName: selectedCandidate.fullName || selectedCandidate.displayName,
                firstName: selectedCandidate.firstName,
                lastName: selectedCandidate.lastName,
                employeeId: selectedCandidate.employeeId,
                email: selectedCandidate.scotEmail || selectedCandidate.expectedEmail,
                departmentName: selectedCandidate.department?.name,
              },
              joiningDate: selectedCandidate.joiningDate.slice(0, 10),
              issuedByName: actor.user
                ? formatStaffCardName(actor.user)
                : scope === "IT"
                  ? "Digital Infrastructure"
                  : "Admin & Logistics",
              assets: selectedAssets.map((asset) => {
                const activeSeal = asset.scotSeals?.find((s) => s.isActive);
                return {
                  assetCode: asset.assetCode,
                  name: asset.name,
                  type: asset.type,
                  brand: asset.brand,
                  model: asset.model,
                  serialNumber: asset.serialNumber,
                  sealNo: activeSeal?.sealNumber ?? null,
                  condition: conditions[asset.id] ?? defaultHandoverCondition(asset),
                };
              }),
              notes: notes.trim() || undefined,
              categoryLabel: noun,
            });
          } catch {
            // non-blocking PDF error
          }
        }

        toast.success(
          `${selectedAssets.length} ${noun} asset${selectedAssets.length === 1 ? "" : "s"} held for onboarding joiner ${selectedCandidate.displayName}`,
        );
        onClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not reserve onboarding asset");
      } finally {
        setHoldingOnboarding(false);
      }
      return;
    }

    try {
      await assign.mutateAsync({
        assetIds,
        ...(target === "department"
          ? { departmentId }
          : target === "room"
            ? { classroomId }
            : { userId }),
        isTemporary: target === "employee" ? isTemporary : false,
        repairRecordId: target === "employee" ? repairRecordId || undefined : undefined,
        linkedTicketId:
          target === "department" || scope !== "IT"
            ? undefined
            : linkedTicketId || undefined,
        conditionsByAssetId: Object.fromEntries(
          selectedAssets.map((asset) => [
            asset.id,
            conditions[asset.id] ?? defaultHandoverCondition(asset),
          ]),
        ),
        notes: notes.trim() || undefined,
        actorUserId,
        actorRole,
      });
      onClose();
    } catch {
      // toast handled by mutation
    }
  };

  const hodRequestedForCandidate = selectedCandidate
    ? scope === "IT"
      ? selectedCandidate.hodItRequestedItems ?? []
      : selectedCandidate.hodAdminRequestedItems ?? []
    : [];

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              role="dialog"
              aria-labelledby="assign-asset-title"
              initial={{ scale: 0.98, y: 28, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.98, y: 16, opacity: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-lg sm:rounded-2xl"
            >
              <MobileSheetHandle />
              <div className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-6 sm:py-4">
                <div className="min-w-0 flex-1">
                  <h2 id="assign-asset-title" className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    {isLoanFlow ? "Loan temporary replacement" : `Assign ${noun} assets`}
                  </h2>
                  <p className="font-sans text-xs text-slate-500">
                    {isLoanFlow
                      ? "Issue a spare to the same staff member while their asset is under repair. This loan is marked Temporary."
                      : `Select available ${noun} assets from ${scope === "IT" ? "Stock - DI" : "Stock - Admin"} for an employee, onboarding joiner, department, or room.`}
                  </p>
                </div>
                <button type="button" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted" aria-label="Close">
                  <X className="size-4" />
                </button>
              </div>
              <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                <fieldset className="space-y-2">
                  <legend className="text-xs font-medium">Assign to</legend>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        { id: "employee", label: "Employee / Onboarding" },
                        { id: "department", label: "Department" },
                        { id: "room", label: "Specific Room" },
                      ] as const
                    ).map((option) => (
                      <label
                        key={option.id}
                        className={cn(
                          "flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors sm:text-sm",
                          target === option.id
                            ? "border-steel/40 bg-blue-50/80 text-slate-900 dark:border-primary/40 dark:bg-primary/10 dark:text-slate-100"
                            : "border-slate-200/80 bg-card text-slate-600 hover:bg-muted/50 dark:border-border dark:text-slate-300",
                        )}
                      >
                        <input
                          type="radio"
                          name="assign-target"
                          value={option.id}
                          checked={target === option.id}
                          onChange={() => setTarget(option.id)}
                          className="size-4 shrink-0 accent-[var(--steel,#224c94)]"
                        />
                        <span className="truncate">{option.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                {target === "department" ? (
                  <div className="block space-y-1.5">
                    <span className="text-xs font-medium">Department</span>
                    <SearchableDepartmentSelect
                      departments={departmentsQuery.data ?? []}
                      value={departmentId}
                      onChange={setDepartmentId}
                      loading={departmentsQuery.isLoading}
                      allowAll={false}
                      placeholder="Search department…"
                      className="h-10 min-w-0 w-full text-sm"
                    />
                  </div>
                ) : target === "room" ? (
                  <div className="space-y-3">
                    {buildingOptions.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="flex items-center gap-1.5 text-xs font-medium">
                          <Building2 className="size-3.5 text-steel" />
                          Building filter
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setBuildingFilter("ALL");
                            }}
                            className={cn(
                              "h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer",
                              buildingFilter === "ALL"
                                ? "border-steel/50 bg-blue-50 text-steel dark:border-primary/50 dark:bg-primary/15 dark:text-primary"
                                : "border-slate-200 bg-card text-slate-600 hover:bg-muted/50 dark:border-border dark:text-slate-300",
                            )}
                          >
                            All Buildings ({activeClassrooms.length})
                          </button>
                          {buildingOptions.map((building) => {
                            const count = activeClassrooms.filter(
                              (room) =>
                                room.location.trim().toLowerCase() ===
                                building.toLowerCase(),
                            ).length;
                            return (
                              <button
                                key={building}
                                type="button"
                                onClick={() => {
                                  setBuildingFilter(building);
                                  if (classroomId) {
                                    const current = activeClassrooms.find(
                                      (r) => r.id === classroomId,
                                    );
                                    if (
                                      current &&
                                      current.location.trim().toLowerCase() !==
                                        building.toLowerCase()
                                    ) {
                                      setClassroomId("");
                                    }
                                  }
                                }}
                                className={cn(
                                  "h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer",
                                  buildingFilter === building
                                    ? "border-steel/50 bg-blue-50 text-steel dark:border-primary/50 dark:bg-primary/15 dark:text-primary"
                                    : "border-slate-200 bg-card text-slate-600 hover:bg-muted/50 dark:border-border dark:text-slate-300",
                                )}
                              >
                                {building} ({count})
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <div className="block space-y-1.5">
                      <span className="flex items-center gap-1.5 text-xs font-medium">
                        <DoorOpen className="size-3.5 text-steel" />
                        Specific Room
                      </span>
                      <SearchableRoomSelect
                        classrooms={activeClassrooms}
                        buildingFilter={buildingFilter}
                        value={classroomId}
                        onChange={setClassroomId}
                        loading={classroomsQuery.isLoading}
                        placeholder="Select a room (Building 1 / Building 2)…"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="block space-y-1.5">
                    <span className="text-xs font-medium">
                      Employee or Onboarding Joiner
                    </span>
                    <SearchableStaffSelect
                      staff={staff}
                      onboardingCandidates={isLoanFlow ? undefined : onboardingPickerOptions}
                      value={userId}
                      onChange={setUserId}
                      loading={usersQuery.isLoading}
                      placeholder="Search staff or onboarding joiner…"
                    />
                  </div>
                )}

                {selectedCandidate && (
                  <div className="space-y-2 rounded-xl border border-amber-300/80 bg-amber-50/80 p-3 dark:border-amber-800 dark:bg-amber-950/35">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-amber-900 dark:text-amber-200">
                        <CalendarClock className="size-3.5" />
                        Onboarding Joiner · Joins {selectedCandidate.joiningDate.slice(0, 10)}
                      </span>
                      {selectedCandidate.department?.name && (
                        <span className="rounded-full bg-amber-200/70 px-2 py-0.5 text-[10px] font-medium text-amber-900 dark:bg-amber-900/70 dark:text-amber-100">
                          {selectedCandidate.department.name}
                        </span>
                      )}
                    </div>
                    {hodRequestedForCandidate.length > 0 && (
                      <div>
                        <p className="text-[11px] font-medium text-amber-900/80 dark:text-amber-200/80">
                          HOD requested {noun} items:
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {hodRequestedForCandidate.map((item) => (
                            <span
                              key={item}
                              className="rounded-md bg-white/80 px-2 py-0.5 text-[11px] font-medium text-amber-950 ring-1 ring-amber-300/80 dark:bg-card/80 dark:text-amber-100 dark:ring-amber-800"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs font-medium text-amber-950 dark:text-amber-100">
                      <input
                        type="checkbox"
                        checked={generateOnboardingPdf}
                        onChange={(e) => setGenerateOnboardingPdf(e.target.checked)}
                        className="size-3.5 rounded border-amber-400"
                      />
                      <FileText className="size-3.5" />
                      Download Onboarding Asset Handover PDF automatically
                    </label>
                    <p className="text-[11px] text-amber-900/75 dark:text-amber-200/75">
                      Assets will be held and shown automatically in Onboarding → {scope === "IT" ? "IT Ready" : "Admin Ready"}, then converted to active assignments on enrollment.
                    </p>
                  </div>
                )}

                {target !== "department" && !isOnboardingTarget && (
                  <>
                    {scope === "IT" && (
                      <div className="block space-y-1.5">
                        <span className="flex items-center gap-1.5 text-xs font-medium">
                          <Ticket className="size-3.5 text-steel" />
                          Linked Helpdesk issue ticket (optional)
                        </span>
                        <SearchableTicketSelect
                          tickets={ticketOptions}
                          value={linkedTicketId}
                          onChange={setLinkedTicketId}
                          loading={ticketsQuery.isLoading}
                        />
                        <p className="text-[11px] text-slate-500">
                          Link an IT Helpdesk ticket when assigning or replacing hardware for a reported issue.
                        </p>
                      </div>
                    )}
                    {target === "employee" && (
                      <>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={isTemporary}
                            onChange={(event) => setIsTemporary(event.target.checked)}
                            className="size-4 rounded border-input"
                          />
                          Temporary assignment (repair replacement)
                        </label>
                        {isTemporary && (
                          <label className="block space-y-1.5">
                            <span className="text-xs font-medium">Linked repair (optional)</span>
                            <select value={repairRecordId} onChange={(event) => setRepairRecordId(event.target.value)} className={field}>
                              <option value="">None</option>
                              {openRepairs.map((repair) => (
                                <option key={repair.id} value={repair.id}>
                                  {repair.asset?.assetCode ?? "Asset"} · {repair.faultDescription.slice(0, 48)}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </>
                    )}
                  </>
                )}

                <div className="block space-y-1.5">
                  <span className="text-xs font-medium">Assets</span>
                  <SearchableAssetSelect
                    multiple
                    assets={assets}
                    value={assetIds}
                    onChange={setAssetIds}
                    placeholder={`Search available ${noun} assets…`}
                    emptyText={`No available ${noun} assets found.`}
                  />
                </div>

                {selectedAssets.length > 0 && (
                  <div className="space-y-2 rounded-xl border border-slate-200/80 p-3 dark:border-border">
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Condition at assign
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Never assigned before defaults to Excellent; previously assigned defaults to Good.
                    </p>
                    <div className="max-h-40 space-y-2 overflow-y-auto">
                      {selectedAssets.map((asset) => (
                        <div
                          key={asset.id}
                          className="flex flex-col gap-2 rounded-lg bg-muted/30 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-[11px] text-slate-500">{asset.assetCode}</p>
                            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                              {asset.name}
                            </p>
                          </div>
                          <select
                            value={conditions[asset.id] ?? defaultHandoverCondition(asset)}
                            onChange={(event) =>
                              setConditions((current) => ({
                                ...current,
                                [asset.id]: event.target.value as AssetCondition,
                              }))
                            }
                            className={conditionSelectClass}
                            aria-label={`Condition for ${asset.assetCode}`}
                          >
                            {ASSET_CONDITIONS.map((value) => (
                              <option key={value} value={value}>
                                {ASSET_CONDITION_LABELS[value]}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Notes</span>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
              </div>
              <div className="flex shrink-0 flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700 sm:flex-row sm:justify-end sm:gap-2 sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
                <button type="button" onClick={onClose} className="btn-outline h-9 rounded-lg px-4 text-sm cursor-pointer">
                  Cancel
                </button>
                <WriteButton
                  type="button"
                  pending={assign.isPending || holdingOnboarding}
                  onClick={() => submit()}
                  className="btn-primary h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                >
                  {assign.isPending || holdingOnboarding
                    ? selectedCandidate
                      ? "Holding…"
                      : "Assigning…"
                    : selectedCandidate
                      ? assetIds.length > 1
                        ? `Hold ${assetIds.length} for Onboarding`
                        : "Hold for Onboarding"
                      : assetIds.length > 1
                        ? `Assign ${assetIds.length} assets`
                        : "Assign"}
                </WriteButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
