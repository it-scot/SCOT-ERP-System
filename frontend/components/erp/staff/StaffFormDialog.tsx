"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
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
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useCreateDesignation, useDesignations } from "@/hooks/use-designations";
import { useDepartments } from "@/hooks/use-departments";
import { useRoleLimits } from "@/hooks/use-role-limits";
import { useNextEmployeeId } from "@/hooks/use-users";
import { isValidStaffId } from "@/lib/files";
import type { DashboardView } from "@/lib/dashboard-view";
import { isSystemAdminEmail, isSystemAdminRole } from "@/lib/system-admins";
import {
  GENDER_LABELS,
  MARITAL_LABELS,
  ROLE_LABELS,
  STAFF_TYPE_LABELS,
  STATUS_LABELS,
  TITLE_LABELS,
  type ChildPayload,
  type CreateStaffPayload,
  type EmploymentStatus,
  type Gender,
  type MaritalStatus,
  type Role,
  type SecondaryRolePayload,
  type StaffType,
  type StaffWritePayload,
  type Title,
  type UserDetail,
} from "@/lib/users";

/** Staff-assignable roles only (HR / DI / Admin are system admins). */
const STAFF_FORM_ROLES: Role[] = ["CEO", "COO", "CFO", "CAO", "HOD", "EMPLOYEE"];

type ChildFormRow = {
  name: string;
  dateOfBirth: string;
  gender: Gender | "";
};

type SecondaryRoleFormRow = {
  role: string;
  effectiveDate: string;
  endDate: string;
};

const emptyChild = (): ChildFormRow => ({
  name: "",
  dateOfBirth: "",
  gender: "",
});

const emptySecondaryRole = (): SecondaryRoleFormRow => ({
  role: "",
  effectiveDate: "",
  endDate: "",
});

const emptyForm = {
  employeeId: "",
  title: "" as Title | "",
  fullName: "",
  firstName: "",
  lastName: "",
  email: "",
  personalEmail: "",
  phone: "",
  departmentId: "",
  role: "EMPLOYEE" as Role,
  staffType: "NON_ACADEMIC" as StaffType,
  status: "PERMANENT" as EmploymentStatus,
  joinedAt: "",
  dateOfBirth: "",
  gender: "" as Gender | "",
  maritalStatus: "" as MaritalStatus | "",
  nic: "",
  address: "",
  emergencyContactName: "",
  emergencyContactRelationship: "",
  emergencyContactPhone: "",
  epfName: "",
  designation: "",
  resignedAt: "",
  passportNumber: "",
  permanentAddress: "",
  temporaryAddress: "",
  landline: "",
  personalMobile2: "",
  medicalConditions: "",
  allergies: "",
  doctorName: "",
  doctorPhone: "",
  bankName: "",
  bankAccountNumber: "",
  bankBranch: "",
  spouseName: "",
  spouseNic: "",
  spouseDateOfBirth: "",
  spouseWorkplace: "",
  spouseDesignation: "",
  spouseWorkplaceAddress: "",
  spouseMobile: "",
  spouseRelationship: "",
  children: [emptyChild()] as ChildFormRow[],
  secondaryRoles: [emptySecondaryRole()] as SecondaryRoleFormRow[],
};

function toDateInput(value?: string | null) {
  return value ? value.slice(0, 10) : "";
}

function opt(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export function StaffFormDialog({
  open,
  onOpenChange,
  actorView,
  editing,
  saving,
  onCreate,
  onUpdate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actorView: DashboardView;
  editing?: UserDetail | null;
  saving: boolean;
  onCreate: (payload: CreateStaffPayload) => Promise<unknown>;
  onUpdate: (payload: StaffWritePayload) => Promise<unknown>;
}) {
  const { data: departments = [] } = useDepartments();
  const { data: designations = [] } = useDesignations();
  const createDesignation = useCreateDesignation();
  const { data: roleLimits = [] } = useRoleLimits();
  const isCreate = open && !editing;
  const nextIdQuery = useNextEmployeeId(isCreate);
  const suggestedEmployeeId = nextIdQuery.data?.employeeId ?? "";
  const [form, setForm] = useState(emptyForm);
  const limitByRole = new Map(roleLimits.map((row) => [row.role, row] as const));
  const selectedRoleLimit = limitByRole.get(form.role);
  const selectedRoleLimitNote =
    selectedRoleLimit && !selectedRoleLimit.unlimited && selectedRoleLimit.maxCount !== null
      ? `Max ${selectedRoleLimit.maxCount} allowed`
      : null;

  const roleAtCapacity = (role: Role) => {
    const limit = limitByRole.get(role);
    if (!limit || limit.unlimited || limit.maxCount === null) return false;
    const editingSameRole = editing?.role === role;
    const effectiveCount = editingSameRole
      ? Math.max(0, limit.activeCount - 1)
      : limit.activeCount;
    return effectiveCount >= limit.maxCount;
  };
  const [tab, setTab] = useState("basic");
  const [confirmStaffIdOpen, setConfirmStaffIdOpen] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<StaffWritePayload | null>(null);
  const [addingDesignation, setAddingDesignation] = useState(false);
  const [newDesignation, setNewDesignation] = useState("");
  const appliedSuggestedId = useRef(false);

  const designationOptions = (() => {
    const names = designations.map((d) => d.name);
    if (form.designation && !names.includes(form.designation)) {
      return [...names, form.designation].sort((a, b) => a.localeCompare(b));
    }
    return names;
  })();

  useEffect(() => {
    if (!open) {
      appliedSuggestedId.current = false;
      setConfirmStaffIdOpen(false);
      setPendingPayload(null);
      setAddingDesignation(false);
      setNewDesignation("");
      return;
    }
    setTab("basic");
    setAddingDesignation(false);
    setNewDesignation("");
    if (!editing) {
      setForm(emptyForm);
      appliedSuggestedId.current = false;
      return;
    }
    const children =
      editing.children?.length > 0
        ? [...editing.children]
            .sort((a, b) => a.order - b.order)
            .map((child) => ({
              name: child.name,
              dateOfBirth: toDateInput(child.dateOfBirth),
              gender: (child.gender ?? "") as Gender | "",
            }))
        : [emptyChild()];
    const secondaryRoles =
      editing.secondaryRoles?.length > 0
        ? editing.secondaryRoles.map((role) => ({
            role: role.role,
            effectiveDate: toDateInput(role.effectiveDate),
            endDate: toDateInput(role.endDate),
          }))
        : [emptySecondaryRole()];

    setForm({
      employeeId: editing.employeeId ?? "",
      title: editing.title ?? "",
      fullName: editing.fullName,
      firstName: editing.firstName ?? "",
      lastName: editing.lastName ?? "",
      email: editing.email,
      personalEmail: editing.personalEmail ?? "",
      phone: editing.phone ?? "",
      departmentId: editing.departmentId ?? "",
      role: editing.role,
      staffType: editing.staffType,
      status: editing.status,
      joinedAt: toDateInput(editing.joinedAt),
      dateOfBirth: toDateInput(editing.dateOfBirth),
      gender: editing.gender ?? "",
      maritalStatus: editing.maritalStatus ?? "",
      nic: editing.nic ?? "",
      address: editing.address ?? "",
      emergencyContactName: editing.emergencyContactName ?? "",
      emergencyContactRelationship: editing.emergencyContactRelationship ?? "",
      emergencyContactPhone: editing.emergencyContactPhone ?? "",
      epfName: editing.epfName ?? "",
      designation: editing.designation ?? "",
      resignedAt: toDateInput(editing.resignedAt),
      passportNumber: editing.personalInfo?.passportNumber ?? "",
      permanentAddress: editing.personalInfo?.permanentAddress ?? "",
      temporaryAddress: editing.personalInfo?.temporaryAddress ?? "",
      landline: editing.personalInfo?.landline ?? "",
      personalMobile2: editing.personalInfo?.personalMobile2 ?? "",
      medicalConditions: editing.personalInfo?.medicalConditions ?? "",
      allergies: editing.personalInfo?.allergies ?? "",
      doctorName: editing.personalInfo?.doctorName ?? "",
      doctorPhone: editing.personalInfo?.doctorPhone ?? "",
      bankName: editing.personalInfo?.bankName ?? "",
      bankAccountNumber: editing.personalInfo?.bankAccountNumber ?? "",
      bankBranch: editing.personalInfo?.bankBranch ?? "",
      spouseName: editing.spouse?.name ?? "",
      spouseNic: editing.spouse?.nic ?? "",
      spouseDateOfBirth: toDateInput(editing.spouse?.dateOfBirth),
      spouseWorkplace: editing.spouse?.workplace ?? "",
      spouseDesignation: editing.spouse?.designation ?? "",
      spouseWorkplaceAddress: editing.spouse?.workplaceAddress ?? "",
      spouseMobile: editing.spouse?.mobile ?? "",
      spouseRelationship: editing.spouse?.relationship ?? "",
      children,
      secondaryRoles,
    });
  }, [editing, open]);

  // Prefill next Staff ID once on create; user may then edit or clear for server auto-assign.
  useEffect(() => {
    if (!open || editing || !suggestedEmployeeId || appliedSuggestedId.current) return;
    appliedSuggestedId.current = true;
    setForm((current) => ({ ...current, employeeId: suggestedEmployeeId }));
  }, [open, editing, suggestedEmployeeId]);

  const set = (key: keyof typeof emptyForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const setChild = (index: number, key: keyof ChildFormRow, value: string) => {
    setForm((current) => ({
      ...current,
      children: current.children.map((row, i) =>
        i === index ? { ...row, [key]: value } : row,
      ),
    }));
  };

  const setSecondaryRole = (
    index: number,
    key: keyof SecondaryRoleFormRow,
    value: string,
  ) => {
    setForm((current) => ({
      ...current,
      secondaryRoles: current.secondaryRoles.map((row, i) =>
        i === index ? { ...row, [key]: value } : row,
      ),
    }));
  };

  const staffIdChangedOnEdit =
    Boolean(editing) &&
    form.employeeId.trim() !== (editing?.employeeId ?? "").trim();

  const persist = async (payload: StaffWritePayload) => {
    try {
      if (editing) {
        await onUpdate(payload);
      } else {
        await onCreate(payload as CreateStaffPayload);
      }
      setPendingPayload(null);
      setConfirmStaffIdOpen(false);
      onOpenChange(false);
    } catch {
      // Mutation onError already shows a toast (e.g. duplicate Staff ID).
      // Keep the form open so the user can correct the value.
      setConfirmStaffIdOpen(false);
      setPendingPayload(null);
    }
  };

  const submit = async () => {
    if (!form.title) {
      toast.error("Title is required");
      setTab("basic");
      return;
    }
    if (!form.fullName.trim()) {
      toast.error("Full name is required");
      setTab("basic");
      return;
    }
    if (!form.email.trim()) {
      toast.error("Official email is required");
      setTab("basic");
      return;
    }
    if (isSystemAdminEmail(form.email)) {
      toast.error("That email is a reserved administrator login and cannot be used for staff");
      setTab("basic");
      return;
    }
    if (isSystemAdminRole(form.role)) {
      toast.error("Administrator roles cannot be assigned to staff");
      setTab("basic");
      return;
    }
    if (!form.gender) {
      toast.error("Gender is required");
      setTab("basic");
      return;
    }
    if (!form.designation.trim()) {
      toast.error("Designation is required");
      setTab("basic");
      return;
    }
    if (form.employeeId.trim() && !isValidStaffId(form.employeeId)) {
      toast.error("Staff ID must be numbers only");
      setTab("basic");
      return;
    }
    if (editing && (!form.employeeId.trim() || !isValidStaffId(form.employeeId))) {
      toast.error("Staff ID is required and must be numbers only");
      setTab("basic");
      return;
    }
    if (roleAtCapacity(form.role)) {
      const limit = limitByRole.get(form.role);
      toast.error(
        limit && limit.maxCount !== null
          ? `${ROLE_LABELS[form.role]} role limit reached (max ${limit.maxCount} active)`
          : "This role has reached its limit",
      );
      setTab("basic");
      return;
    }

    for (const [index, child] of form.children.entries()) {
      if (!child.name.trim() && (child.dateOfBirth || child.gender)) {
        toast.error(`Child ${index + 1}: name is required when other fields are set`);
        setTab("children");
        return;
      }
    }

    for (const [index, row] of form.secondaryRoles.entries()) {
      if (!row.role.trim() && (row.effectiveDate || row.endDate)) {
        toast.error(`Secondary role ${index + 1}: role is required when dates are set`);
        setTab("roles");
        return;
      }
      if (row.effectiveDate && row.endDate && row.endDate < row.effectiveDate) {
        toast.error(`Secondary role ${index + 1}: end date must be on or after effective date`);
        setTab("roles");
        return;
      }
    }

    const children: ChildPayload[] = form.children
      .filter((child) => child.name.trim())
      .slice(0, 5)
      .map((child, index) => ({
        name: child.name.trim(),
        dateOfBirth: opt(child.dateOfBirth),
        gender: child.gender || undefined,
        order: index + 1,
      }));

    const secondaryRoles: SecondaryRolePayload[] = form.secondaryRoles
      .filter((row) => row.role.trim())
      .slice(0, 3)
      .map((row) => ({
        role: row.role.trim(),
        effectiveDate: opt(row.effectiveDate),
        endDate: opt(row.endDate),
      }));

    const payload: StaffWritePayload = {
      email: form.email.trim().toLowerCase(),
      fullName: form.fullName.trim(),
      firstName: opt(form.firstName),
      lastName: opt(form.lastName),
      employeeId: form.employeeId.trim() || undefined,
      title: form.title as Title,
      personalEmail: opt(form.personalEmail),
      phone: opt(form.phone),
      departmentId: form.departmentId || undefined,
      role: form.role,
      staffType: form.staffType,
      status: form.status,
      joinedAt: opt(form.joinedAt),
      dateOfBirth: opt(form.dateOfBirth),
      gender: form.gender,
      maritalStatus: form.maritalStatus || undefined,
      nic: opt(form.nic),
      address: opt(form.address),
      emergencyContactName: opt(form.emergencyContactName),
      emergencyContactRelationship: opt(form.emergencyContactRelationship),
      emergencyContactPhone: opt(form.emergencyContactPhone),
      epfName: opt(form.epfName),
      designation: form.designation.trim(),
      resignedAt: opt(form.resignedAt),
      personalInfo: {
        passportNumber: opt(form.passportNumber),
        permanentAddress: opt(form.permanentAddress),
        temporaryAddress: opt(form.temporaryAddress),
        landline: opt(form.landline),
        personalMobile2: opt(form.personalMobile2),
        medicalConditions: opt(form.medicalConditions),
        allergies: opt(form.allergies),
        doctorName: opt(form.doctorName),
        doctorPhone: opt(form.doctorPhone),
        bankName: opt(form.bankName),
        bankAccountNumber: opt(form.bankAccountNumber),
        bankBranch: opt(form.bankBranch),
      },
      spouse: {
        name: opt(form.spouseName),
        nic: opt(form.spouseNic),
        dateOfBirth: opt(form.spouseDateOfBirth),
        workplace: opt(form.spouseWorkplace),
        designation: opt(form.spouseDesignation),
        workplaceAddress: opt(form.spouseWorkplaceAddress),
        mobile: opt(form.spouseMobile),
        relationship: opt(form.spouseRelationship),
      },
      children,
      secondaryRoles,
      actorRole: actorView,
    };

    if (staffIdChangedOnEdit) {
      setPendingPayload(payload);
      setConfirmStaffIdOpen(true);
      return;
    }

    await persist(payload);
  };

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="shrink-0 border-b border-slate-200/80 px-6 py-4 dark:border-slate-700">
          <DialogTitle>{editing ? "Edit staff" : "Add staff"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Staff ID is editable; changing it asks for confirmation because it may affect historical records. Role headcount limits apply (see Settings)."
              : "Staff ID is numbers only. It is prefilled with the next available number (editable). Leaving it blank still auto-assigns on save. Role headcount limits apply (see Settings)."}
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={setTab}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="shrink-0 overflow-x-auto border-b border-slate-200/80 px-4 pt-3 dark:border-slate-700 custom-scrollbar">
            <TabsList className="h-auto w-max min-w-full justify-start gap-1 bg-slate-100/80 p-1 dark:bg-slate-800/80">
              <TabsTrigger value="basic" className="text-xs sm:text-sm">
                Basic
              </TabsTrigger>
              <TabsTrigger value="personal" className="text-xs sm:text-sm">
                Personal
              </TabsTrigger>
              <TabsTrigger value="spouse" className="text-xs sm:text-sm">
                Spouse
              </TabsTrigger>
              <TabsTrigger value="children" className="text-xs sm:text-sm">
                Children
              </TabsTrigger>
              <TabsTrigger value="roles" className="text-xs sm:text-sm">
                Secondary Roles
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 custom-scrollbar">
            <TabsContent value="basic" className="mt-0 grid items-start gap-3 sm:grid-cols-2">
              <div className="contents">
                <Field
                  label={
                    editing
                      ? "Staff ID"
                      : nextIdQuery.isLoading
                        ? "Staff ID (loading next…)"
                        : "Staff ID (next available)"
                  }
                  required={Boolean(editing)}
                >
                  <Input
                    inputMode="numeric"
                    className="h-9"
                    value={form.employeeId}
                    onChange={(event) =>
                      set("employeeId", event.target.value.replace(/[^\d]/g, ""))
                    }
                    placeholder={editing ? "167" : suggestedEmployeeId || "Auto if blank"}
                  />
                </Field>
                <Field label="Title" required>
                  <Select
                    value={form.title || undefined}
                    onValueChange={(value) => set("title", value)}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Select title" />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(TITLE_LABELS) as Title[]).map((option) => (
                        <SelectItem key={option} value={option}>
                          {TITLE_LABELS[option]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                {(editing || suggestedEmployeeId) && (
                  <p className="font-sans text-[11px] text-slate-500 sm:col-span-2 dark:text-slate-400">
                    {editing
                      ? "Changing Staff ID requires confirmation on save."
                      : `Suggested next ID is ${suggestedEmployeeId} (current max + 1). Clear the field to let the server assign on save.`}
                  </p>
                )}
              </div>
              <Field label="Full name" required>
                <Input
                  value={form.fullName}
                  onChange={(event) => set("fullName", event.target.value)}
                  placeholder="e.g. Kasun Chamara Lakmal Rathnayake"
                  required
                />
              </Field>
              <Field label="First name (optional)">
                <Input
                  value={form.firstName}
                  onChange={(event) => set("firstName", event.target.value)}
                  placeholder="Auto from full name if blank"
                />
              </Field>
              <Field label="Last name (optional)">
                <Input
                  value={form.lastName}
                  onChange={(event) => set("lastName", event.target.value)}
                  placeholder="Auto from full name if blank"
                />
              </Field>
              <Field label="Official email" required>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(event) => set("email", event.target.value)}
                />
              </Field>
              <Field label="Personal email">
                <Input
                  type="email"
                  value={form.personalEmail}
                  onChange={(event) => set("personalEmail", event.target.value)}
                />
              </Field>
              <Field label="Phone">
                <Input value={form.phone} onChange={(event) => set("phone", event.target.value)} />
              </Field>
              <div className="space-y-2 sm:col-span-2">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <Field label="Designation" required>
                      <Select
                        value={form.designation || undefined}
                        onValueChange={(value) => set("designation", value)}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select designation" />
                        </SelectTrigger>
                        <SelectContent>
                          {designationOptions.map((name) => (
                            <SelectItem key={name} value={name}>
                              {name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingDesignation((openAdd) => !openAdd);
                      setNewDesignation("");
                    }}
                    className="btn-outline mb-0.5 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    Add designation
                  </button>
                </div>
                {addingDesignation && (
                  <div className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 sm:flex-row sm:items-center dark:border-border dark:bg-muted/30">
                    <Input
                      className="h-9 flex-1"
                      value={newDesignation}
                      onChange={(event) => setNewDesignation(event.target.value)}
                      placeholder="New designation name"
                      maxLength={150}
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={createDesignation.isPending || !newDesignation.trim()}
                        onClick={async () => {
                          const name = newDesignation.trim().replace(/\s+/g, " ");
                          if (!name) return;
                          try {
                            const created = await createDesignation.mutateAsync({
                              name,
                              actorRole: actorView as Role,
                            });
                            set("designation", created.name);
                            setAddingDesignation(false);
                            setNewDesignation("");
                          } catch {
                            // Toast from mutation onError
                          }
                        }}
                        className="btn-primary inline-flex h-9 items-center rounded-lg px-3 text-xs font-medium disabled:opacity-50 cursor-pointer"
                      >
                        {createDesignation.isPending ? "Saving…" : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAddingDesignation(false);
                          setNewDesignation("");
                        }}
                        className="btn-outline inline-flex h-9 items-center rounded-lg px-3 text-xs font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <Field label="EPF Name (optional)">
                <Input
                  value={form.epfName}
                  onChange={(event) => set("epfName", event.target.value)}
                />
              </Field>
              <Field label="Department" required>
                <Select
                  value={form.departmentId || "none"}
                  onValueChange={(value) =>
                    set("departmentId", value === "none" ? "" : value)
                  }
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Department" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {departments.map((department) => (
                      <SelectItem key={department.id} value={department.id}>
                        {department.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Role" required>
                <Select value={form.role} onValueChange={(value) => set("role", value)}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STAFF_FORM_ROLES.map((option) => {
                      const disabled = roleAtCapacity(option);
                      return (
                        <SelectItem key={option} value={option} disabled={disabled}>
                          {ROLE_LABELS[option]}
                          {disabled ? " (limit reached)" : ""}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                {selectedRoleLimitNote && (
                  <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
                    {selectedRoleLimitNote}
                  </p>
                )}
              </Field>
              <Field label="Staff type" required>
                <Select
                  value={form.staffType}
                  onValueChange={(value) => set("staffType", value)}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(STAFF_TYPE_LABELS) as StaffType[]).map((option) => (
                      <SelectItem key={option} value={option}>
                        {STAFF_TYPE_LABELS[option]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Status" required>
                <Select value={form.status} onValueChange={(value) => set("status", value)}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(STATUS_LABELS) as EmploymentStatus[]).map((option) => (
                      <SelectItem key={option} value={option}>
                        {STATUS_LABELS[option]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Date joined">
                <DatePicker
                  value={form.joinedAt}
                  onChange={(value) => set("joinedAt", value)}
                  className="h-9 rounded-md"
                />
              </Field>
              <Field label="Resigned date (optional)">
                <DatePicker
                  value={form.resignedAt}
                  onChange={(value) => set("resignedAt", value)}
                  className="h-9 rounded-md"
                />
              </Field>
              <Field label="Date of birth">
                <DatePicker
                  value={form.dateOfBirth}
                  onChange={(value) => set("dateOfBirth", value)}
                  className="h-9 rounded-md"
                />
              </Field>
              <Field label="Gender" required>
                <Select
                  value={form.gender || "none"}
                  onValueChange={(value) =>
                    set("gender", value === "none" ? "" : value)
                  }
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" disabled>
                      Select gender
                    </SelectItem>
                    {(Object.keys(GENDER_LABELS) as Gender[]).map((option) => (
                      <SelectItem key={option} value={option}>
                        {GENDER_LABELS[option]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Marital status">
                <Select
                  value={form.maritalStatus || "none"}
                  onValueChange={(value) =>
                    set("maritalStatus", value === "none" ? "" : value)
                  }
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Marital status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Not provided</SelectItem>
                    {(Object.keys(MARITAL_LABELS) as MaritalStatus[]).map((option) => (
                      <SelectItem key={option} value={option}>
                        {MARITAL_LABELS[option]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="NIC">
                <Input value={form.nic} onChange={(event) => set("nic", event.target.value)} />
              </Field>
              <Field label="Emergency contact">
                <Input
                  value={form.emergencyContactName}
                  onChange={(event) => set("emergencyContactName", event.target.value)}
                />
              </Field>
              <Field label="Relationship">
                <Input
                  value={form.emergencyContactRelationship}
                  onChange={(event) =>
                    set("emergencyContactRelationship", event.target.value)
                  }
                />
              </Field>
              <Field label="Emergency phone">
                <Input
                  value={form.emergencyContactPhone}
                  onChange={(event) => set("emergencyContactPhone", event.target.value)}
                />
              </Field>
              <div className="sm:col-span-2">
                <Label className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Address
                </Label>
                <Textarea
                  className="mt-1.5 min-h-20"
                  value={form.address}
                  onChange={(event) => set("address", event.target.value)}
                />
              </div>
            </TabsContent>

            <TabsContent value="personal" className="mt-0 grid gap-3 sm:grid-cols-2">
              <Field label="Passport number">
                <Input
                  value={form.passportNumber}
                  onChange={(event) => set("passportNumber", event.target.value)}
                />
              </Field>
              <Field label="Landline">
                <Input
                  value={form.landline}
                  onChange={(event) => set("landline", event.target.value)}
                />
              </Field>
              <Field label="Personal mobile 2">
                <Input
                  value={form.personalMobile2}
                  onChange={(event) => set("personalMobile2", event.target.value)}
                />
              </Field>
              <div className="sm:col-span-2">
                <Label className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Permanent address
                </Label>
                <Textarea
                  className="mt-1.5 min-h-16"
                  value={form.permanentAddress}
                  onChange={(event) => set("permanentAddress", event.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Label className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Temporary address
                </Label>
                <Textarea
                  className="mt-1.5 min-h-16"
                  value={form.temporaryAddress}
                  onChange={(event) => set("temporaryAddress", event.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Label className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Medical conditions
                </Label>
                <Textarea
                  className="mt-1.5 min-h-16"
                  value={form.medicalConditions}
                  onChange={(event) => set("medicalConditions", event.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Label className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Allergies
                </Label>
                <Textarea
                  className="mt-1.5 min-h-16"
                  value={form.allergies}
                  onChange={(event) => set("allergies", event.target.value)}
                />
              </div>
              <Field label="Doctor name">
                <Input
                  value={form.doctorName}
                  onChange={(event) => set("doctorName", event.target.value)}
                />
              </Field>
              <Field label="Doctor phone">
                <Input
                  value={form.doctorPhone}
                  onChange={(event) => set("doctorPhone", event.target.value)}
                />
              </Field>
              <Field label="Bank name">
                <Input
                  value={form.bankName}
                  onChange={(event) => set("bankName", event.target.value)}
                />
              </Field>
              <Field label="Bank account number">
                <Input
                  value={form.bankAccountNumber}
                  onChange={(event) => set("bankAccountNumber", event.target.value)}
                />
              </Field>
              <Field label="Bank branch">
                <Input
                  value={form.bankBranch}
                  onChange={(event) => set("bankBranch", event.target.value)}
                />
              </Field>
            </TabsContent>

            <TabsContent value="spouse" className="mt-0 grid gap-3 sm:grid-cols-2">
              <Field label="Name">
                <Input
                  value={form.spouseName}
                  onChange={(event) => set("spouseName", event.target.value)}
                />
              </Field>
              <Field label="NIC">
                <Input
                  value={form.spouseNic}
                  onChange={(event) => set("spouseNic", event.target.value)}
                />
              </Field>
              <Field label="Date of birth">
                <DatePicker
                  value={form.spouseDateOfBirth}
                  onChange={(value) => set("spouseDateOfBirth", value)}
                  className="h-9 rounded-md"
                />
              </Field>
              <Field label="Mobile">
                <Input
                  value={form.spouseMobile}
                  onChange={(event) => set("spouseMobile", event.target.value)}
                />
              </Field>
              <Field label="Workplace">
                <Input
                  value={form.spouseWorkplace}
                  onChange={(event) => set("spouseWorkplace", event.target.value)}
                />
              </Field>
              <Field label="Designation">
                <Input
                  value={form.spouseDesignation}
                  onChange={(event) => set("spouseDesignation", event.target.value)}
                />
              </Field>
              <Field label="Relationship">
                <Input
                  value={form.spouseRelationship}
                  onChange={(event) => set("spouseRelationship", event.target.value)}
                  placeholder="e.g. Spouse"
                />
              </Field>
              <div className="sm:col-span-2">
                <Label className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Workplace address
                </Label>
                <Textarea
                  className="mt-1.5 min-h-16"
                  value={form.spouseWorkplaceAddress}
                  onChange={(event) => set("spouseWorkplaceAddress", event.target.value)}
                />
              </div>
            </TabsContent>

            <TabsContent value="children" className="mt-0 space-y-3">
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                Up to 5 children. Leave a row blank to skip.
              </p>
              {form.children.map((child, index) => (
                <div
                  key={index}
                  className="rounded-xl border border-slate-200/80 bg-white/60 p-3 dark:border-slate-700 dark:bg-slate-900/40"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="font-sans text-xs font-medium text-slate-700 dark:text-slate-300">
                      Child {index + 1}
                    </p>
                    {form.children.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            children: current.children.filter((_, i) => i !== index),
                          }))
                        }
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        aria-label={`Remove child ${index + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Name">
                      <Input
                        value={child.name}
                        onChange={(event) => setChild(index, "name", event.target.value)}
                      />
                    </Field>
                    <Field label="Date of birth">
                      <DatePicker
                        value={child.dateOfBirth}
                        onChange={(value) =>
                          setChild(index, "dateOfBirth", value)
                        }
                        className="h-9 rounded-md"
                      />
                    </Field>
                    <Field label="Gender">
                      <Select
                        value={child.gender || "none"}
                        onValueChange={(value) =>
                          setChild(index, "gender", value === "none" ? "" : value)
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Gender" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Not provided</SelectItem>
                          {(Object.keys(GENDER_LABELS) as Gender[]).map((option) => (
                            <SelectItem key={option} value={option}>
                              {GENDER_LABELS[option]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>
                </div>
              ))}
              {form.children.length < 5 && (
                <button
                  type="button"
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      children: [...current.children, emptyChild()],
                    }))
                  }
                  className="btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Add child
                </button>
              )}
            </TabsContent>

            <TabsContent value="roles" className="mt-0 space-y-3">
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                Up to 3 secondary roles with optional effective dates.
              </p>
              {form.secondaryRoles.map((row, index) => (
                <div
                  key={index}
                  className="rounded-xl border border-slate-200/80 bg-white/60 p-3 dark:border-slate-700 dark:bg-slate-900/40"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="font-sans text-xs font-medium text-slate-700 dark:text-slate-300">
                      Role {index + 1}
                    </p>
                    {form.secondaryRoles.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            secondaryRoles: current.secondaryRoles.filter(
                              (_, i) => i !== index,
                            ),
                          }))
                        }
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        aria-label={`Remove secondary role ${index + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Role">
                      <Input
                        value={row.role}
                        onChange={(event) =>
                          setSecondaryRole(index, "role", event.target.value)
                        }
                        placeholder="e.g. Mentor"
                      />
                    </Field>
                    <Field label="Effective date">
                      <DatePicker
                        value={row.effectiveDate}
                        onChange={(value) =>
                          setSecondaryRole(index, "effectiveDate", value)
                        }
                        className="h-9 rounded-md"
                      />
                    </Field>
                    <Field label="End date">
                      <DatePicker
                        value={row.endDate}
                        onChange={(value) =>
                          setSecondaryRole(index, "endDate", value)
                        }
                        className="h-9 rounded-md"
                      />
                    </Field>
                  </div>
                </div>
              ))}
              {form.secondaryRoles.length < 3 && (
                <button
                  type="button"
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      secondaryRoles: [...current.secondaryRoles, emptySecondaryRole()],
                    }))
                  }
                  className="btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Add secondary role
                </button>
              )}
            </TabsContent>
          </div>
        </Tabs>

        <DialogFooter className="shrink-0 border-t border-slate-200/80 px-6 py-4 dark:border-slate-700">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="btn-outline h-9 rounded-lg px-3 text-sm font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submit()}
            className="btn-primary h-9 rounded-lg px-3 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Saving…" : editing ? "Save changes" : "Create staff"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <AlertDialog
      open={confirmStaffIdOpen}
      onOpenChange={(next) => {
        setConfirmStaffIdOpen(next);
        if (!next) setPendingPayload(null);
      }}
    >
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Change Staff ID?</AlertDialogTitle>
          <AlertDialogDescription>
            Changing the Staff ID may affect historical records, documents, and reports. Are you
            sure you want to continue?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="cursor-pointer" disabled={saving}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={saving || !pendingPayload}
            className="cursor-pointer"
            onClick={(event) => {
              event.preventDefault();
              if (!pendingPayload) return;
              void persist(pendingPayload);
            }}
          >
            {saving ? "Saving…" : "Yes, change Staff ID"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}

function Field({
  label,
  children,
  required = false,
}: {
  label: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <div className="grid gap-1.5 self-start">
      <Label className="font-sans text-xs text-slate-500 dark:text-slate-400">
        {label}
        {required ? (
          <span className="ml-0.5 text-rose-600 dark:text-rose-400" aria-hidden="true">
            *
          </span>
        ) : null}
      </Label>
      <div className="grid gap-1">{children}</div>
    </div>
  );
}
