"use client";

import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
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
import { Textarea } from "@/components/ui/textarea";
import { useDepartments } from "@/hooks/use-departments";
import { useUsers } from "@/hooks/use-users";
import { isValidStaffId } from "@/lib/files";
import type { DashboardView } from "@/lib/dashboard-view";
import {
  MARITAL_LABELS,
  ROLE_LABELS,
  STAFF_TYPE_LABELS,
  STATUS_LABELS,
  TITLE_LABELS,
  type CreateStaffPayload,
  type EmploymentStatus,
  type MaritalStatus,
  type Role,
  type StaffType,
  type StaffWritePayload,
  type Title,
  type UserDetail,
} from "@/lib/users";

const emptyForm = {
  employeeId: "",
  title: "" as Title | "",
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
  maritalStatus: "" as MaritalStatus | "",
  nic: "",
  address: "",
  emergencyContactName: "",
  emergencyContactRelationship: "",
  emergencyContactPhone: "",
};

function toDateInput(value?: string | null) {
  return value ? value.slice(0, 10) : "";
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
  const { data: cooUsers = [] } = useUsers({ role: "COO" });
  const cooTaken = cooUsers.some(
    (user) =>
      user.status !== "RESIGNED" &&
      user.status !== "TERMINATED" &&
      user.id !== editing?.id,
  );
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    if (!open) return;
    if (!editing) {
      setForm(emptyForm);
      return;
    }
    setForm({
      employeeId: editing.employeeId ?? "",
      title: editing.title ?? "",
      firstName: editing.firstName,
      lastName: editing.lastName,
      email: editing.email,
      personalEmail: editing.personalEmail ?? "",
      phone: editing.phone ?? "",
      departmentId: editing.departmentId ?? "",
      role: editing.role,
      staffType: editing.staffType,
      status: editing.status,
      joinedAt: toDateInput(editing.joinedAt),
      dateOfBirth: toDateInput(editing.dateOfBirth),
      maritalStatus: editing.maritalStatus ?? "",
      nic: editing.nic ?? "",
      address: editing.address ?? "",
      emergencyContactName: editing.emergencyContactName ?? "",
      emergencyContactRelationship: editing.emergencyContactRelationship ?? "",
      emergencyContactPhone: editing.emergencyContactPhone ?? "",
    });
  }, [editing, open]);

  const set = (key: keyof typeof emptyForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const submit = async () => {
    if (!form.firstName.trim() || !form.lastName.trim()) {
      toast.error("First and last name are required");
      return;
    }
    if (!form.email.trim()) {
      toast.error("Official email is required");
      return;
    }
    if (form.employeeId.trim() && !isValidStaffId(form.employeeId)) {
      toast.error("Staff ID must be numbers only");
      return;
    }
    if (editing && (!form.employeeId.trim() || !isValidStaffId(form.employeeId))) {
      toast.error("Staff ID must be numbers only");
      return;
    }
    if (form.role === "COO" && cooTaken) {
      toast.error("Only one COO can exist");
      return;
    }

    const payload = {
      email: form.email.trim().toLowerCase(),
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      employeeId: form.employeeId.trim() || undefined,
      title: form.title || undefined,
      personalEmail: form.personalEmail.trim() || undefined,
      phone: form.phone.trim() || undefined,
      departmentId: form.departmentId || undefined,
      role: form.role,
      staffType: form.staffType,
      status: form.status,
      joinedAt: form.joinedAt || undefined,
      dateOfBirth: form.dateOfBirth || undefined,
      maritalStatus: form.maritalStatus || undefined,
      nic: form.nic.trim() || undefined,
      address: form.address.trim() || undefined,
      emergencyContactName: form.emergencyContactName.trim() || undefined,
      emergencyContactRelationship: form.emergencyContactRelationship.trim() || undefined,
      emergencyContactPhone: form.emergencyContactPhone.trim() || undefined,
      actorRole: actorView,
    };

    if (editing) {
      await onUpdate(payload);
    } else {
      await onCreate(payload);
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit staff" : "Add staff"}</DialogTitle>
          <DialogDescription>
            Staff ID is numbers only (leave blank on create to auto-assign). Only one COO is allowed.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 py-1 sm:grid-cols-2">
          <Field label="Staff ID">
            <Input
              inputMode="numeric"
              value={form.employeeId}
              onChange={(event) => set("employeeId", event.target.value.replace(/[^\d]/g, ""))}
              placeholder={editing ? "167" : "Auto if blank"}
            />
          </Field>
          <Field label="Title">
            <Select value={form.title || "none"} onValueChange={(value) => set("title", value === "none" ? "" : value)}>
              <SelectTrigger>
                <SelectValue placeholder="Title" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {(Object.keys(TITLE_LABELS) as Title[]).map((option) => (
                  <SelectItem key={option} value={option}>
                    {TITLE_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="First name">
            <Input value={form.firstName} onChange={(event) => set("firstName", event.target.value)} />
          </Field>
          <Field label="Last name">
            <Input value={form.lastName} onChange={(event) => set("lastName", event.target.value)} />
          </Field>
          <Field label="Official email">
            <Input type="email" value={form.email} onChange={(event) => set("email", event.target.value)} />
          </Field>
          <Field label="Personal email">
            <Input type="email" value={form.personalEmail} onChange={(event) => set("personalEmail", event.target.value)} />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(event) => set("phone", event.target.value)} />
          </Field>
          <Field label="Department">
            <Select
              value={form.departmentId || "none"}
              onValueChange={(value) => set("departmentId", value === "none" ? "" : value)}
            >
              <SelectTrigger>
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
          <Field label="Role">
            <Select value={form.role} onValueChange={(value) => set("role", value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(ROLE_LABELS) as Role[]).map((option) => {
                  const disabled = option === "COO" && cooTaken;
                  return (
                    <SelectItem key={option} value={option} disabled={disabled}>
                      {ROLE_LABELS[option]}
                      {disabled ? " (already assigned)" : ""}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Staff type">
            <Select value={form.staffType} onValueChange={(value) => set("staffType", value)}>
              <SelectTrigger>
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
          <Field label="Status">
            <Select value={form.status} onValueChange={(value) => set("status", value)}>
              <SelectTrigger>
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
            <Input type="date" value={form.joinedAt} onChange={(event) => set("joinedAt", event.target.value)} />
          </Field>
          <Field label="Date of birth">
            <Input type="date" value={form.dateOfBirth} onChange={(event) => set("dateOfBirth", event.target.value)} />
          </Field>
          <Field label="Marital status">
            <Select
              value={form.maritalStatus || "none"}
              onValueChange={(value) => set("maritalStatus", value === "none" ? "" : value)}
            >
              <SelectTrigger>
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
              onChange={(event) => set("emergencyContactRelationship", event.target.value)}
            />
          </Field>
          <Field label="Emergency phone">
            <Input
              value={form.emergencyContactPhone}
              onChange={(event) => set("emergencyContactPhone", event.target.value)}
            />
          </Field>
          <div className="sm:col-span-2">
            <Label className="font-sans text-xs text-slate-500">Address</Label>
            <Textarea
              className="mt-1.5 min-h-20"
              value={form.address}
              onChange={(event) => set("address", event.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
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
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label className="font-sans text-xs text-slate-500">{label}</Label>
      {children}
    </div>
  );
}
