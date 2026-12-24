"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Baby,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Heart,
  Plus,
  Tags,
  Trash2,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { BankNameSelect } from "@/components/erp/staff/BankNameSelect";
import { buttonVariants } from "@/components/ui/button";
import {
  AlertDialog,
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
import { Textarea } from "@/components/ui/textarea";
import { SearchableStaffSelect } from "@/components/erp/assets/SearchableStaffSelect";
import { useCreateDesignation, useDesignations } from "@/hooks/use-designations";
import { useDepartments } from "@/hooks/use-departments";
import { useRoleLimits } from "@/hooks/use-role-limits";
import { useShifts } from "@/hooks/use-shifts";
import { useNextEmployeeId, useUsers } from "@/hooks/use-users";
import { ApiError } from "@/lib/api";
import { isValidStaffId, normalizeStaffIdInput } from "@/lib/files";
import type { DashboardView } from "@/lib/dashboard-view";
import { shiftLabel } from "@/lib/shifts";
import { isSystemAdminEmail, isSystemAdminRole } from "@/lib/system-admins";
import { cn } from "@/lib/utils";
import {
  checkEmployeeIdAvailable,
  GENDER_LABELS,
  MARITAL_LABELS,
  PHONE_PLACEHOLDER,
  ROLE_LABELS,
  STAFF_FORM_MARITAL_OPTIONS,
  STAFF_FORM_STATUS_OPTIONS,
  STAFF_TYPE_LABELS,
  STATUS_LABELS,
  TITLE_LABELS,
  allowsEitherStaffIdFormat,
  staffIdMatchesStatus,
  staffIdStatusMismatchMessage,
  usesTemporaryStaffId,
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

/** Input filter: temporary → T#, numeric → digits, either → both (exited statuses). */
function sanitizeStaffIdInput(raw: string, mode: "temporary" | "numeric" | "either") {
  const upper = raw.toUpperCase();
  if (mode === "temporary") {
    const digits = upper.replace(/[^0-9]/g, "");
    if (!upper.includes("T") && digits.length === 0) return "";
    return digits ? `T${digits}` : upper.startsWith("T") ? "T" : "";
  }
  if (mode === "either") {
    if (upper.startsWith("T")) {
      const digits = upper.slice(1).replace(/[^0-9]/g, "");
      return digits ? `T${digits}` : "T";
    }
    return upper.replace(/[^0-9]/g, "");
  }
  return upper.replace(/[^0-9]/g, "");
}

/** Staff-assignable roles only (HR / DI / Admin are system admins). */
const STAFF_FORM_ROLES: Role[] = [
  "CEO",
  "COO",
  "CFO",
  "CAO",
  "HOD",
  "DEPUTY_HOD",
  "EMPLOYEE",
];

const WIZARD_STEPS: Array<{
  id: "basic" | "personal" | "spouse" | "children" | "roles";
  label: string;
  Icon: LucideIcon;
  optional: boolean;
}> = [
  { id: "basic", label: "Basic", Icon: UserRound, optional: false },
  { id: "personal", label: "Personal", Icon: ClipboardList, optional: true },
  { id: "spouse", label: "Spouse", Icon: Heart, optional: true },
  { id: "children", label: "Children", Icon: Baby, optional: true },
  { id: "roles", label: "Secondary Roles", Icon: Tags, optional: true },
];

type WizardStepId = (typeof WIZARD_STEPS)[number]["id"];

const STEP_INDEX: Record<WizardStepId, number> = {
  basic: 0,
  personal: 1,
  spouse: 2,
  children: 3,
  roles: 4,
};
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
  supervisorId: "",
  role: "EMPLOYEE" as Role,
  staffType: "NON_ACADEMIC" as StaffType,
  status: "PERMANENT" as EmploymentStatus,
  shiftId: "",
  joinedAt: "",
  probationEndDate: "",
  dateOfBirth: "",
  gender: "" as Gender | "",
  maritalStatus: "" as MaritalStatus | "",
  nic: "",
  address: "",
  emergencyContactName: "",
  emergencyContactRelationship: "",
  emergencyContactPhone: "",
  emergencyContactAddress: "",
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
  spouseTitle: "" as Title | "",
  spouseName: "",
  spouseNic: "",
  spouseDateOfBirth: "",
  spouseWorkplace: "",
  spouseDesignation: "",
  spouseAddress: "",
  spouseWorkplaceAddress: "",
  spouseMobile: "",
  spouseMobile2: "",
  spouseLandline: "",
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
  createTitle,
  createDescription,
  submitLabel,
  prefill,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actorView: DashboardView;
  editing?: UserDetail | null;
  saving: boolean;
  onCreate: (payload: CreateStaffPayload) => Promise<unknown>;
  onUpdate: (payload: StaffWritePayload) => Promise<unknown>;
  createTitle?: string;
  createDescription?: string;
  submitLabel?: string;
  prefill?: {
    employeeId?: string;
    departmentId?: string;
    designation?: string;
    email?: string;
    title?: Title;
    firstName?: string;
    lastName?: string;
    fullName?: string;
    dateOfBirth?: string;
    joinedAt?: string;
    gender?: Gender;
    maritalStatus?: MaritalStatus;
    nic?: string;
    phone?: string;
    personalEmail?: string;
    address?: string;
    emergencyContactName?: string;
    emergencyContactRelationship?: string;
    emergencyContactPhone?: string;
    emergencyContactAddress?: string;
    passportNumber?: string;
    permanentAddress?: string;
    temporaryAddress?: string;
    landline?: string;
    personalMobile2?: string;
    bankName?: string;
    bankAccountNumber?: string;
    bankBranch?: string;
    medicalConditions?: string;
    allergies?: string;
    doctorName?: string;
    doctorPhone?: string;
  };
}) {
  const { data: departments = [] } = useDepartments();
  const { data: designations = [] } = useDesignations();
  const createDesignation = useCreateDesignation();
  const { data: roleLimits = [] } = useRoleLimits();
  // Load staff once when the dialog opens (cached — client-side filter, not per keystroke).
  const staffOptionsQuery = useUsers(undefined, { enabled: open });
  const isCreate = open && !editing;
  const [form, setForm] = useState(emptyForm);
  const nextIdQuery = useNextEmployeeId(isCreate, form.status);
  const suggestedEmployeeId = nextIdQuery.data?.employeeId ?? "";
  const temporaryStaffId = usesTemporaryStaffId(form.status);
  const eitherStaffId = allowsEitherStaffIdFormat(form.status);
  const staffIdInputMode = temporaryStaffId
    ? "temporary"
    : eitherStaffId
      ? "either"
      : "numeric";
  const shiftsQuery = useShifts({
    activeOnly: true,
    enabled: open,
  });
  const availableShifts = shiftsQuery.data ?? [];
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
  const [step, setStep] = useState(0);
  const [confirmStaffIdOpen, setConfirmStaffIdOpen] = useState(false);
  const [staffIdChangeAcknowledged, setStaffIdChangeAcknowledged] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<StaffWritePayload | null>(null);
  const [addingDesignation, setAddingDesignation] = useState(false);
  const [newDesignation, setNewDesignation] = useState("");
  const [staffIdError, setStaffIdError] = useState<string | null>(null);
  const [checkingStaffId, setCheckingStaffId] = useState(false);
  const lastAutoStaffId = useRef("");
  const staffIdConfirmIntent = useRef<"next" | "save">("next");
  const currentStep = WIZARD_STEPS[step] ?? WIZARD_STEPS[0];
  const isLastStep = step === WIZARD_STEPS.length - 1;
  const progress = step / (WIZARD_STEPS.length - 1);

  const designationOptions = (() => {
    const names = designations.map((d) => d.name);
    if (form.designation && !names.includes(form.designation)) {
      return [...names, form.designation].sort((a, b) => a.localeCompare(b));
    }
    return names;
  })();

  useEffect(() => {
    if (!open) {
      lastAutoStaffId.current = "";
      setConfirmStaffIdOpen(false);
      setStaffIdChangeAcknowledged(false);
      setPendingPayload(null);
      setStaffIdError(null);
      setCheckingStaffId(false);
      setAddingDesignation(false);
      setNewDesignation("");
      return;
    }
    setStep(0);
    setStaffIdChangeAcknowledged(false);
    setStaffIdError(null);
    setAddingDesignation(false);
    setNewDesignation("");
    if (!editing) {
      setForm({
        ...emptyForm,
        employeeId: prefill?.employeeId ?? "",
        departmentId: prefill?.departmentId ?? "",
        designation: prefill?.designation ?? "",
        email: prefill?.email ?? "",
        title: prefill?.title ?? "",
        firstName: prefill?.firstName ?? "",
        lastName: prefill?.lastName ?? "",
        fullName: prefill?.fullName ?? "",
        dateOfBirth: prefill?.dateOfBirth ?? "",
        joinedAt: prefill?.joinedAt ?? "",
        gender: prefill?.gender ?? "",
        maritalStatus: prefill?.maritalStatus ?? "",
        nic: prefill?.nic ?? "",
        phone: prefill?.phone ?? "",
        personalEmail: prefill?.personalEmail ?? "",
        address: prefill?.address ?? "",
        emergencyContactName: prefill?.emergencyContactName ?? "",
        emergencyContactRelationship: prefill?.emergencyContactRelationship ?? "",
        emergencyContactPhone: prefill?.emergencyContactPhone ?? "",
        emergencyContactAddress: prefill?.emergencyContactAddress ?? "",
        passportNumber: prefill?.passportNumber ?? "",
        permanentAddress: prefill?.permanentAddress ?? "",
        temporaryAddress: prefill?.temporaryAddress ?? "",
        landline: prefill?.landline ?? "",
        personalMobile2: prefill?.personalMobile2 ?? "",
        bankName: prefill?.bankName ?? "",
        bankAccountNumber: prefill?.bankAccountNumber ?? "",
        bankBranch: prefill?.bankBranch ?? "",
        medicalConditions: prefill?.medicalConditions ?? "",
        allergies: prefill?.allergies ?? "",
        doctorName: prefill?.doctorName ?? "",
        doctorPhone: prefill?.doctorPhone ?? "",
      });
      lastAutoStaffId.current = "";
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
      personalEmail:
        editing.personalEmail ?? editing.personalInfo?.personalEmail ?? "",
      phone: editing.phone ?? "",
      departmentId: editing.departmentId ?? "",
      supervisorId: editing.supervisorId ?? "",
      role: editing.role,
      staffType: editing.staffType,
      status: editing.status,
      shiftId: editing.shiftId ?? "",
      joinedAt: toDateInput(editing.joinedAt),
      probationEndDate: toDateInput(editing.probationEndDate),
      dateOfBirth: toDateInput(editing.dateOfBirth),
      gender: editing.gender ?? "",
      maritalStatus: editing.maritalStatus ?? "",
      nic: editing.nic ?? "",
      address: editing.address ?? "",
      emergencyContactName: editing.emergencyContactName ?? "",
      emergencyContactRelationship: editing.emergencyContactRelationship ?? "",
      emergencyContactPhone: editing.emergencyContactPhone ?? "",
      emergencyContactAddress: editing.emergencyContactAddress ?? "",
      epfName: editing.epfName ?? "",
      designation: editing.designation ?? "",
      resignedAt: toDateInput(editing.resignedAt),
      passportNumber: editing.personalInfo?.passportNumber ?? "",
      permanentAddress: editing.personalInfo?.permanentAddress ?? "",
      temporaryAddress: editing.personalInfo?.temporaryAddress ?? "",
      landline: editing.personalInfo?.landline ?? "",
      personalMobile2:
        editing.personalInfo?.personalMobile2 ??
        editing.personalInfo?.personalMobile1 ??
        "",
      medicalConditions: editing.personalInfo?.medicalConditions ?? "",
      allergies: editing.personalInfo?.allergies ?? "",
      doctorName: editing.personalInfo?.doctorName ?? "",
      doctorPhone: editing.personalInfo?.doctorPhone ?? "",
      bankName: editing.personalInfo?.bankName ?? "",
      bankAccountNumber: editing.personalInfo?.bankAccountNumber ?? "",
      bankBranch: editing.personalInfo?.bankBranch ?? "",
      spouseTitle: editing.spouse?.title ?? "",
      spouseName: editing.spouse?.name ?? "",
      spouseNic: editing.spouse?.nic ?? "",
      spouseDateOfBirth: toDateInput(editing.spouse?.dateOfBirth),
      spouseWorkplace: editing.spouse?.workplace ?? "",
      spouseDesignation: editing.spouse?.designation ?? "",
      spouseAddress: editing.spouse?.address ?? "",
      spouseWorkplaceAddress: editing.spouse?.workplaceAddress ?? "",
      spouseMobile: editing.spouse?.mobile ?? "",
      spouseMobile2: editing.spouse?.mobile2 ?? "",
      spouseLandline: editing.spouse?.landline ?? "",
      spouseRelationship: editing.spouse?.relationship ?? "",
      children,
      secondaryRoles,
    });
  }, [editing, open]);

  // Prefill / refresh next Staff ID on create when status (or suggestion) changes.
  // Edit (or explicit onboarding prefill) never auto-rewrites the loaded Staff ID.
  useEffect(() => {
    if (!open || editing || prefill?.employeeId || !suggestedEmployeeId) return;
    setForm((current) => {
      const currentId = current.employeeId.trim();
      const stillOnAuto =
        !currentId ||
        currentId === lastAutoStaffId.current ||
        currentId === suggestedEmployeeId;
      if (!stillOnAuto) return current;
      lastAutoStaffId.current = suggestedEmployeeId;
      return { ...current, employeeId: suggestedEmployeeId };
    });
  }, [open, editing, prefill?.employeeId, suggestedEmployeeId, form.status]);

  const set = (key: keyof typeof emptyForm, value: string) => {
    if (key === "status" && !editing) {
      // Force suggestion refresh for the new ID format.
      lastAutoStaffId.current = "";
      setStaffIdError(null);
      setForm((current) => ({
        ...current,
        status: value as EmploymentStatus,
        employeeId: "",
      }));
      return;
    }
    if (key === "employeeId") {
      setStaffIdChangeAcknowledged(false);
      setStaffIdError(null);
    }
    setForm((current) => ({ ...current, [key]: value }));
  };

  /** Returns an error message when the Staff ID is taken; null when free / skippable. */
  const assertStaffIdAvailable = async (): Promise<string | null> => {
    const staffId = normalizeStaffIdInput(form.employeeId);
    const originalStaffId = (editing?.employeeId ?? "").trim().toUpperCase();
    // Create with blank ID → server assigns; edit with unchanged ID → already owned by this user.
    if (!staffId) return null;
    if (editing && staffId === originalStaffId) return null;

    try {
      const result = await checkEmployeeIdAvailable(staffId, editing?.id);
      if (result.available) return null;
      return result.message ?? "A user with this employee ID already exists";
    } catch (error) {
      if (error instanceof ApiError) return error.message;
      return "Could not verify Staff ID. Please try again.";
    }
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
    normalizeStaffIdInput(form.employeeId) !==
      (editing?.employeeId ?? "").trim().toUpperCase();

  const goToStep = (next: number) => {
    setStep(Math.max(0, Math.min(WIZARD_STEPS.length - 1, next)));
  };

  /** Validates required Basic fields. Returns false and toasts on failure. */
  const validateBasicStep = () => {
    if (!form.title) {
      toast.error("Title is required");
      goToStep(STEP_INDEX.basic);
      return false;
    }
    if (!form.fullName.trim()) {
      toast.error("Full name is required");
      goToStep(STEP_INDEX.basic);
      return false;
    }
    if (!form.email.trim()) {
      toast.error("Official email is required");
      goToStep(STEP_INDEX.basic);
      return false;
    }
    if (isSystemAdminEmail(form.email)) {
      toast.error("That email is a reserved administrator login and cannot be used for staff");
      goToStep(STEP_INDEX.basic);
      return false;
    }
    if (isSystemAdminRole(form.role)) {
      toast.error("Administrator roles cannot be assigned to staff");
      goToStep(STEP_INDEX.basic);
      return false;
    }
    if (!form.gender) {
      toast.error("Gender is required");
      goToStep(STEP_INDEX.basic);
      return false;
    }
    if (!form.designation.trim()) {
      toast.error("Designation is required");
      goToStep(STEP_INDEX.basic);
      return false;
    }
    if (!form.shiftId.trim()) {
      toast.error("Working shift is required");
      goToStep(STEP_INDEX.basic);
      return false;
    }
    if (!form.joinedAt.trim()) {
      toast.error("Date joined is required");
      goToStep(STEP_INDEX.basic);
      return false;
    }
    const staffId = normalizeStaffIdInput(form.employeeId);
    const originalStaffId = (editing?.employeeId ?? "").trim().toUpperCase();
    if (editing) {
      if (!staffId) {
        toast.error("Staff ID is required");
        goToStep(STEP_INDEX.basic);
        return false;
      }
      // Existing ID may be kept after a status change; only new IDs must match status format.
      if (staffId !== originalStaffId && !staffIdMatchesStatus(staffId, form.status)) {
        toast.error(staffIdStatusMismatchMessage(form.status));
        goToStep(STEP_INDEX.basic);
        return false;
      }
      if (staffId === originalStaffId && !isValidStaffId(staffId)) {
        toast.error("Staff ID must be digits (56) or temporary T# (T1)");
        goToStep(STEP_INDEX.basic);
        return false;
      }
    } else if (staffId && !staffIdMatchesStatus(staffId, form.status)) {
      toast.error(staffIdStatusMismatchMessage(form.status));
      goToStep(STEP_INDEX.basic);
      return false;
    }
    if (roleAtCapacity(form.role)) {
      const limit = limitByRole.get(form.role);
      toast.error(
        limit && limit.maxCount !== null
          ? `${ROLE_LABELS[form.role]} role limit reached (max ${limit.maxCount} active)`
          : "This role has reached its limit",
      );
      goToStep(STEP_INDEX.basic);
      return false;
    }
    return true;
  };

  const handleNext = async () => {
    if (step === STEP_INDEX.basic) {
      if (!validateBasicStep()) return;
      setCheckingStaffId(true);
      try {
        const takenMessage = await assertStaffIdAvailable();
        if (takenMessage) {
          setStaffIdError(takenMessage);
          toast.error(takenMessage);
          return;
        }
        setStaffIdError(null);
      } finally {
        setCheckingStaffId(false);
      }
      if (staffIdChangedOnEdit && !staffIdChangeAcknowledged) {
        staffIdConfirmIntent.current = "next";
        setPendingPayload(null);
        setConfirmStaffIdOpen(true);
        return;
      }
    }
    goToStep(step + 1);
  };

  const handleBack = () => {
    goToStep(step - 1);
  };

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
    if (!validateBasicStep()) return;

    for (const [index, child] of form.children.entries()) {
      if (!child.name.trim() && (child.dateOfBirth || child.gender)) {
        toast.error(`Child ${index + 1}: name is required when other fields are set`);
        goToStep(STEP_INDEX.children);
        return;
      }
    }

    for (const [index, row] of form.secondaryRoles.entries()) {
      if (!row.role.trim() && (row.effectiveDate || row.endDate)) {
        toast.error(`Secondary role ${index + 1}: role is required when dates are set`);
        goToStep(STEP_INDEX.roles);
        return;
      }
      if (row.effectiveDate && row.endDate && row.endDate < row.effectiveDate) {
        toast.error(`Secondary role ${index + 1}: end date must be on or after effective date`);
        goToStep(STEP_INDEX.roles);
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
      employeeId: normalizeStaffIdInput(form.employeeId) || undefined,
      title: form.title as Title,
      personalEmail: opt(form.personalEmail),
      phone: opt(form.phone),
      departmentId: form.departmentId || undefined,
      supervisorId: form.supervisorId.trim() || null,
      role: form.role,
      staffType: form.staffType,
      status: form.status,
      shiftId: form.shiftId.trim(),
      joinedAt: form.joinedAt.trim(),
      probationEndDate: opt(form.probationEndDate),
      dateOfBirth: opt(form.dateOfBirth),
      gender: form.gender as Gender,
      maritalStatus: form.maritalStatus || undefined,
      nic: opt(form.nic),
      address: opt(form.address),
      emergencyContactName: opt(form.emergencyContactName),
      emergencyContactRelationship: opt(form.emergencyContactRelationship),
      emergencyContactPhone: opt(form.emergencyContactPhone),
      emergencyContactAddress: opt(form.emergencyContactAddress),
      epfName: opt(form.epfName),
      designation: form.designation.trim(),
      resignedAt: opt(form.resignedAt),
      personalInfo: {
        passportNumber: opt(form.passportNumber),
        permanentAddress: opt(form.permanentAddress),
        temporaryAddress: opt(form.temporaryAddress),
        landline: opt(form.landline),
        personalMobile2: opt(form.personalMobile2),
        personalEmail: opt(form.personalEmail),
        medicalConditions: opt(form.medicalConditions),
        allergies: opt(form.allergies),
        doctorName: opt(form.doctorName),
        doctorPhone: opt(form.doctorPhone),
        bankName: opt(form.bankName),
        bankAccountNumber: opt(form.bankAccountNumber),
        bankBranch: opt(form.bankBranch),
      },
      spouse: {
        title: (form.spouseTitle as Title) || undefined,
        name: opt(form.spouseName),
        nic: opt(form.spouseNic),
        dateOfBirth: opt(form.spouseDateOfBirth),
        workplace: opt(form.spouseWorkplace),
        designation: opt(form.spouseDesignation),
        address: opt(form.spouseAddress),
        workplaceAddress: opt(form.spouseWorkplaceAddress),
        mobile: opt(form.spouseMobile),
        mobile2: opt(form.spouseMobile2),
        landline: opt(form.spouseLandline),
        relationship: opt(form.spouseRelationship),
      },
      children,
      secondaryRoles,
      actorRole: actorView,
    };

    if (staffIdChangedOnEdit && !staffIdChangeAcknowledged) {
      staffIdConfirmIntent.current = "save";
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
          <DialogTitle>{editing ? "Edit staff" : createTitle ?? "Add staff"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Choose Employment Status first, then Staff ID. Changing Staff ID asks for confirmation on Next. Role headcount limits apply (see Settings)."
              : createDescription ??
                "Choose Employment Status first — Staff ID uses numbers or T# from that status. Prefills the next ID (editable); blank still auto-assigns on save. Role headcount limits apply (see Settings)."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Wizard progress */}
          <div className="shrink-0 border-b border-slate-200/80 px-4 py-3 dark:border-slate-700 sm:px-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
                Step {step + 1} of {WIZARD_STEPS.length}
                <span className="ml-1.5 text-slate-400 dark:text-slate-500">
                  · {currentStep.label}
                  {currentStep.optional ? " (optional)" : ""}
                </span>
              </p>
              {currentStep.optional && (
                <p className="font-sans text-[11px] text-slate-400 dark:text-slate-500">
                  You can skip this step
                </p>
              )}
            </div>
            <div className="relative px-1 pt-0.5">
              <div className="pointer-events-none absolute left-[10%] right-[10%] top-4 z-0 h-1.5 -translate-y-1/2 rounded-full bg-slate-200 dark:bg-slate-700" />
              <motion.div
                className="pointer-events-none absolute left-[10%] top-4 z-0 h-1.5 -translate-y-1/2 origin-left rounded-full bg-emerald-500 dark:bg-emerald-400"
                initial={false}
                animate={{ scaleX: progress }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                style={{ width: "80%" }}
              />
              <ol className="relative z-10 grid grid-cols-5 gap-1">
                {WIZARD_STEPS.map((wizardStep, index) => {
                  const complete = index < step;
                  const current = index === step;
                  const future = index > step;
                  const StepIcon = wizardStep.Icon;
                  return (
                    <li key={wizardStep.id} className="flex flex-col items-center text-center">
                      <button
                        type="button"
                        disabled={index > step}
                        onClick={() => {
                          if (index < step) goToStep(index);
                        }}
                        className={cn(
                          "relative z-10 inline-flex rounded-full bg-slate-50 p-0.5 dark:bg-slate-900",
                          index < step && "cursor-pointer",
                          index > step && "cursor-not-allowed",
                        )}
                        aria-current={current ? "step" : undefined}
                        aria-label={`${wizardStep.label}${wizardStep.optional ? " (optional)" : ""}`}
                      >
                        <motion.span
                          initial={false}
                          animate={{ scale: current ? 1.08 : 1 }}
                          transition={{ type: "spring", stiffness: 420, damping: 24 }}
                          className={cn(
                            "grid size-8 place-items-center rounded-full border-2 shadow-sm sm:size-9",
                            complete &&
                              "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-300",
                            current &&
                              "border-amber-400 bg-amber-50 text-amber-800 ring-4 ring-amber-200/60 dark:border-amber-500 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900/50",
                            future &&
                              "border-slate-200 bg-white text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-500",
                          )}
                        >
                          <StepIcon className="size-3.5 sm:size-4" aria-hidden />
                        </motion.span>
                      </button>
                      <span
                        className={cn(
                          "mt-1.5 hidden max-w-[4.5rem] font-sans text-[10px] font-medium leading-tight sm:block",
                          complete && "text-emerald-700 dark:text-emerald-300",
                          current && "text-amber-800 dark:text-amber-200",
                          future && "text-slate-400 dark:text-slate-500",
                        )}
                      >
                        {wizardStep.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 custom-scrollbar">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={currentStep.id}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
              >
            {currentStep.id === "basic" && (
            <div className="grid items-start gap-3 sm:grid-cols-2">
              <div className="contents">
                <Field label="Employment Status" required>
                  <Select value={form.status} onValueChange={(value) => set("status", value)}>
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(STAFF_FORM_STATUS_OPTIONS.includes(form.status)
                        ? STAFF_FORM_STATUS_OPTIONS
                        : [form.status, ...STAFF_FORM_STATUS_OPTIONS]
                      ).map((option) => (
                        <SelectItem key={option} value={option}>
                          {STATUS_LABELS[option]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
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
                    inputMode="text"
                    autoCapitalize="characters"
                    className={cn(
                      "h-9",
                      staffIdError &&
                        "border-rose-400 focus-visible:ring-rose-400 dark:border-rose-500",
                    )}
                    value={form.employeeId}
                    onChange={(event) =>
                      set(
                        "employeeId",
                        sanitizeStaffIdInput(event.target.value, staffIdInputMode),
                      )
                    }
                    placeholder={
                      editing
                        ? temporaryStaffId
                          ? "T1"
                          : eitherStaffId
                            ? "167 or T1"
                            : "167"
                        : suggestedEmployeeId ||
                          (temporaryStaffId ? "T1" : eitherStaffId ? "167 or T1" : "Auto if blank")
                    }
                    aria-invalid={Boolean(staffIdError)}
                  />
                  {staffIdError && (
                    <p className="mt-1 font-sans text-xs text-rose-600 dark:text-rose-400">
                      {staffIdError}
                    </p>
                  )}
                </Field>
                <p className="font-sans text-[11px] text-slate-500 sm:col-span-2 dark:text-slate-400">
                  {editing
                    ? "Changing Staff ID requires confirmation when you click Next on this step."
                    : temporaryStaffId
                      ? `Employment status sets a temporary ID. Suggested next is ${suggestedEmployeeId || "…"}. Clear the field to let the server assign on save.`
                      : eitherStaffId
                        ? `Resigned / Terminated / Dismissed may use a numeric ID or temporary T#. Suggested next is ${suggestedEmployeeId || "…"}. Clear the field to let the server assign on save.`
                        : `Employment status sets a numeric ID. Suggested next is ${suggestedEmployeeId || "…"}. Clear the field to let the server assign on save.`}
                </p>
              </div>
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
              <Field label="NIC">
                <Input
                  value={form.nic}
                  onChange={(event) => set("nic", event.target.value)}
                  placeholder="e.g. 199012345678"
                />
              </Field>
              <Field label="Official email" required>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(event) => set("email", event.target.value)}
                  placeholder="name@scot.lk"
                />
              </Field>
              <Field label="Official Phone">
                <Input
                  value={form.phone}
                  onChange={(event) => set("phone", event.target.value)}
                  placeholder={PHONE_PLACEHOLDER}
                />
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
                      <WriteButton
                        type="button"
                        pending={createDesignation.isPending}
                        disabled={!newDesignation.trim()}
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
                      </WriteButton>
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
                  placeholder="Name as on EPF records"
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
              <Field label="Supervisor">
                <SearchableStaffSelect
                  staff={staffOptionsQuery.data ?? []}
                  value={form.supervisorId}
                  onChange={(userId) => set("supervisorId", userId)}
                  loading={staffOptionsQuery.isLoading}
                  disabled={!open}
                  allowClear
                  clearLabel="None — auto-link to department HOD"
                  excludeUserIds={editing?.id ? [editing.id] : undefined}
                  placeholder="Optional — search name, email, or staff ID"
                  emptyText="No staff found."
                />
                <p className="mt-1 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                  Leave empty to auto-link to the department HOD (COO for HODs).
                </p>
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
              <Field label="Working shift" required>
                <Select
                  value={form.shiftId || "none"}
                  onValueChange={(value) =>
                    set("shiftId", value === "none" ? "" : value)
                  }
                >
                  <SelectTrigger className="h-9">
                    <SelectValue
                      placeholder={
                        shiftsQuery.isLoading ? "Loading shifts…" : "Select working shift"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" disabled>
                      Select working shift
                    </SelectItem>
                    {availableShifts.map((shift) => (
                      <SelectItem key={shift.id} value={shift.id}>
                        {shiftLabel(shift)}
                      </SelectItem>
                    ))}
                    {editing?.shiftId &&
                      editing.shift &&
                      !availableShifts.some((shift) => shift.id === editing.shiftId) && (
                        <SelectItem value={editing.shiftId}>
                          {shiftLabel(editing.shift)} (current)
                        </SelectItem>
                      )}
                  </SelectContent>
                </Select>
                {shiftsQuery.isError && (
                  <p className="mt-1 font-sans text-xs text-rose-600 dark:text-rose-400">
                    Could not load shifts. Check Settings → Working Shifts.
                  </p>
                )}
                {!shiftsQuery.isLoading &&
                  !shiftsQuery.isError &&
                  availableShifts.length === 0 && (
                    <p className="mt-1 font-sans text-xs text-amber-700 dark:text-amber-400">
                      No active working shifts configured. HR can add them under Settings.
                    </p>
                  )}
              </Field>
              <Field label="Date joined" required>
                <DatePicker
                  value={form.joinedAt}
                  onChange={(value) => set("joinedAt", value)}
                  className="h-9 rounded-md"
                />
              </Field>
              <Field label="Probation Completion date">
                <DatePicker
                  value={form.probationEndDate}
                  onChange={(value) => set("probationEndDate", value)}
                  className="h-9 rounded-md"
                />
              </Field>
              <Field label="Resigned/Terminated/Dismissed date">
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
                    {(form.maritalStatus &&
                    !STAFF_FORM_MARITAL_OPTIONS.includes(form.maritalStatus)
                      ? [form.maritalStatus, ...STAFF_FORM_MARITAL_OPTIONS]
                      : STAFF_FORM_MARITAL_OPTIONS
                    ).map((option) => (
                      <SelectItem key={option} value={option}>
                        {MARITAL_LABELS[option]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <FormSection title="Emergency contact">
                <Field label="Emergency contact">
                  <Input
                    value={form.emergencyContactName}
                    onChange={(event) => set("emergencyContactName", event.target.value)}
                    placeholder="e.g. Nimal Perera"
                  />
                </Field>
                <Field label="Relationship">
                  <Input
                    value={form.emergencyContactRelationship}
                    onChange={(event) =>
                      set("emergencyContactRelationship", event.target.value)
                    }
                    placeholder="e.g. Spouse, Parent"
                  />
                </Field>
                <Field label="Emergency phone">
                  <Input
                    value={form.emergencyContactPhone}
                    onChange={(event) => set("emergencyContactPhone", event.target.value)}
                    placeholder={PHONE_PLACEHOLDER}
                  />
                </Field>
                <Field label="Emergency contact address">
                  <Input
                    value={form.emergencyContactAddress}
                    onChange={(event) => set("emergencyContactAddress", event.target.value)}
                    placeholder="Emergency contact address"
                  />
                </Field>
              </FormSection>
              <div className="sm:col-span-2">
                <Label className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Address
                </Label>
                <Textarea
                  className="mt-1.5 min-h-20"
                  value={form.address}
                  onChange={(event) => set("address", event.target.value)}
                  placeholder="e.g. 123 Galle Road, Colombo 03"
                />
              </div>
            </div>
            )}

            {currentStep.id === "personal" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Personal Email">
                <Input
                  type="email"
                  value={form.personalEmail}
                  onChange={(event) => set("personalEmail", event.target.value)}
                  placeholder="name@gmail.com"
                />
              </Field>
              <Field label="Passport number (if applicable)">
                <Input
                  value={form.passportNumber}
                  onChange={(event) => set("passportNumber", event.target.value)}
                  placeholder="e.g. N1234567"
                />
              </Field>
              <Field label="Landline (Permeant Residence)">
                <Input
                  value={form.landline}
                  onChange={(event) => set("landline", event.target.value)}
                  placeholder={PHONE_PLACEHOLDER}
                />
              </Field>
              <Field label="Personal Mobile">
                <Input
                  value={form.personalMobile2}
                  onChange={(event) => set("personalMobile2", event.target.value)}
                  placeholder={PHONE_PLACEHOLDER}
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
                  placeholder="e.g. 45 Temple Road, Kandy"
                />
              </div>
              <div className="sm:col-span-2">
                <Label className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Temporary address (if different from above)
                </Label>
                <Textarea
                  className="mt-1.5 min-h-16"
                  value={form.temporaryAddress}
                  onChange={(event) => set("temporaryAddress", event.target.value)}
                  placeholder="e.g. Staff quarters, Colombo campus"
                />
              </div>
              <FormSection title="Medical">
                <div className="sm:col-span-2">
                  <Label className="font-sans text-xs text-slate-500 dark:text-slate-400">
                    Medical conditions
                  </Label>
                  <Textarea
                    className="mt-1.5 min-h-16"
                    value={form.medicalConditions}
                    onChange={(event) => set("medicalConditions", event.target.value)}
                    placeholder="e.g. Asthma, diabetes — or leave blank"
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
                    placeholder="e.g. Penicillin, peanuts"
                  />
                </div>
                <Field label="Doctor name">
                  <Input
                    value={form.doctorName}
                    onChange={(event) => set("doctorName", event.target.value)}
                    placeholder="e.g. Dr. Silva"
                  />
                </Field>
                <Field label="Doctor phone">
                  <Input
                    value={form.doctorPhone}
                    onChange={(event) => set("doctorPhone", event.target.value)}
                    placeholder={PHONE_PLACEHOLDER}
                  />
                </Field>
              </FormSection>
              <FormSection title="Bank">
                <Field label="Bank name">
                  <BankNameSelect
                    value={form.bankName}
                    onChange={(value) => set("bankName", value)}
                    placeholder="Search Sri Lankan bank…"
                  />
                </Field>
                <Field label="Bank account number">
                  <Input
                    value={form.bankAccountNumber}
                    onChange={(event) => set("bankAccountNumber", event.target.value)}
                    placeholder="e.g. 8001234567"
                  />
                </Field>
                <Field label="Bank branch">
                  <Input
                    value={form.bankBranch}
                    onChange={(event) => set("bankBranch", event.target.value)}
                    placeholder="e.g. Colombo Main"
                  />
                </Field>
              </FormSection>
            </div>
            )}

            {currentStep.id === "spouse" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Title">
                <Select
                  value={form.spouseTitle || "none"}
                  onValueChange={(value) =>
                    set("spouseTitle", value === "none" ? "" : value)
                  }
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Select title" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Not provided</SelectItem>
                    {(Object.keys(TITLE_LABELS) as Title[])
                      .filter((option) =>
                        ["MR", "MRS", "MS", "MISS", "DR", "REV"].includes(option),
                      )
                      .map((option) => (
                        <SelectItem key={option} value={option}>
                          {TITLE_LABELS[option]}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Name">
                <Input
                  value={form.spouseName}
                  onChange={(event) => set("spouseName", event.target.value)}
                  placeholder="e.g. Chamari Fernando"
                />
              </Field>
              <Field label="NIC">
                <Input
                  value={form.spouseNic}
                  onChange={(event) => set("spouseNic", event.target.value)}
                  placeholder="e.g. 199012345678"
                />
              </Field>
              <Field label="Date of birth">
                <DatePicker
                  value={form.spouseDateOfBirth}
                  onChange={(value) => set("spouseDateOfBirth", value)}
                  className="h-9 rounded-md"
                />
              </Field>
              <Field label="Mobile 1">
                <Input
                  value={form.spouseMobile}
                  onChange={(event) => set("spouseMobile", event.target.value)}
                  placeholder={PHONE_PLACEHOLDER}
                />
              </Field>
              <Field label="Mobile 2">
                <Input
                  value={form.spouseMobile2}
                  onChange={(event) => set("spouseMobile2", event.target.value)}
                  placeholder={PHONE_PLACEHOLDER}
                />
              </Field>
              <Field label="Landline">
                <Input
                  value={form.spouseLandline}
                  onChange={(event) => set("spouseLandline", event.target.value)}
                  placeholder={PHONE_PLACEHOLDER}
                />
              </Field>
              <Field label="Workplace (If employed)">
                <Input
                  value={form.spouseWorkplace}
                  onChange={(event) => set("spouseWorkplace", event.target.value)}
                  placeholder="e.g. ABC Company"
                />
              </Field>
              <Field label="Designation (If employed)">
                <Input
                  value={form.spouseDesignation}
                  onChange={(event) => set("spouseDesignation", event.target.value)}
                  placeholder="e.g. Accountant"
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
                  Spouse Address
                </Label>
                <Textarea
                  className="mt-1.5 min-h-16"
                  value={form.spouseAddress}
                  onChange={(event) => set("spouseAddress", event.target.value)}
                  placeholder="Residential address"
                />
              </div>
              <div className="sm:col-span-2">
                <Label className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Workplace address (If employed)
                </Label>
                <Textarea
                  className="mt-1.5 min-h-16"
                  value={form.spouseWorkplaceAddress}
                  onChange={(event) => set("spouseWorkplaceAddress", event.target.value)}
                  placeholder="Office / workplace address"
                />
              </div>
            </div>
            )}

            {currentStep.id === "children" && (
            <div className="space-y-3">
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
            </div>
            )}

            {currentStep.id === "roles" && (
            <div className="space-y-3">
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
            </div>
            )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <DialogFooter className="flex-col-reverse sm:flex-row sm:justify-between">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="btn-outline inline-flex h-9 items-center justify-center rounded-lg px-3 text-sm font-medium cursor-pointer"
          >
            Cancel
          </button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            <button
              type="button"
              disabled={step === 0}
              onClick={handleBack}
              className="btn-outline inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium disabled:opacity-40 cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
            >
              <ChevronLeft className="size-4" />
              Back
            </button>
            {isLastStep ? (
              <WriteButton
                type="button"
                pending={saving}
                onClick={() => submit()}
                className="btn-primary inline-flex h-9 items-center justify-center rounded-lg px-3 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                {saving ? "Saving…" : editing ? "Save changes" : submitLabel ?? "Create staff"}
              </WriteButton>
            ) : (
              <WriteButton
                type="button"
                pending={checkingStaffId}
                onClick={() => handleNext()}
                className="btn-primary inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                {checkingStaffId ? "Checking…" : "Next"}
                {!checkingStaffId && <ChevronRight className="size-4" />}
              </WriteButton>
            )}
          </div>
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
          <WriteButton
            type="button"
            pending={saving}
            className={cn(buttonVariants(), "cursor-pointer")}
            onClick={(event) => {
              event.preventDefault();
              setStaffIdChangeAcknowledged(true);
              setConfirmStaffIdOpen(false);
              if (staffIdConfirmIntent.current === "save") {
                if (!pendingPayload) return;
                return persist(pendingPayload);
              }
              setPendingPayload(null);
              goToStep(STEP_INDEX.basic + 1);
            }}
          >
            {saving ? "Saving…" : "Yes, change Staff ID"}
          </WriteButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="sm:col-span-2 space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 dark:border-border dark:bg-muted/20">
      <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
        {title}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </div>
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
