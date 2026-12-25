"use client";

import { motion } from "framer-motion";
import { HeartHandshake, Save, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { ExtendedEmployeeDetails } from "@/components/erp/staff/ExtendedEmployeeDetails";
import { Textarea } from "@/components/ui/textarea";
import {
  MARITAL_LABELS,
  ROLE_LABELS,
  STAFF_TYPE_LABELS,
  STATUS_LABELS,
  TITLE_LABELS,
  formatProfileDate,
  formatStaffCardName,
  type UserDetail,
} from "@/lib/users";

const BIO_MAX = 500;

export function ProfileOverview({
  user,
  saving,
  onSaveBio,
}: {
  user: UserDetail;
  saving: boolean;
  onSaveBio: (bio: string) => Promise<unknown>;
}) {
  const [bio, setBio] = useState(user.bio ?? "");

  useEffect(() => {
    setBio(user.bio ?? "");
  }, [user.bio, user.id]);

  const dirty = bio.trim() !== (user.bio ?? "").trim();

  const save = async () => {
    if (bio.length > BIO_MAX) {
      toast.error(`Bio must be ${BIO_MAX} characters or less`);
      return;
    }
    await onSaveBio(bio);
    toast.success("Bio saved");
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md lg:col-span-3 dark:border-border dark:bg-card/90"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              About me
            </h2>
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
              A short bio visible on your profile. Only you can edit this.
            </p>
          </div>
          <WriteButton
            type="button"
            pending={saving}
            disabled={!dirty}
            onClick={() => save()}
            className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="size-3.5" />
            {saving ? "Saving…" : "Save bio"}
          </WriteButton>
        </div>
        <Textarea
          value={bio}
          maxLength={BIO_MAX}
          onChange={(event) => setBio(event.target.value)}
          placeholder="Introduce yourself, your role, and what you work on at SCOT…"
          className="min-h-28 bg-muted/40 font-sans text-sm text-slate-700 dark:text-slate-200"
        />
        <p className="mt-1.5 text-right font-sans text-[11px] text-slate-500 dark:text-slate-400">
          {bio.length}/{BIO_MAX}
        </p>
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md lg:col-span-2 dark:border-border dark:bg-card/90"
      >
        <SectionTitle icon={UserRound} title="Personal details" caption="Read-only. HR can update these later." />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Staff ID" value={user.employeeId} />
          <Field label="Title" value={user.title ? TITLE_LABELS[user.title] : null} />
          <Field label="Full Name" value={user.fullName} />
          <Field label="Date joined" value={formatProfileDate(user.joinedAt)} />
          <Field label="Date of birth" value={formatProfileDate(user.dateOfBirth)} />
          <Field label="Marital status" value={user.maritalStatus ? MARITAL_LABELS[user.maritalStatus] : null} />
          <Field label="Phone" value={user.phone} />
          <Field label="Official email" value={user.email} />
          <Field label="Personal email" value={user.personalEmail} />
          <Field label="NIC" value={user.nic} />
          <Field label="Address" value={user.address} wide />
        </div>
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="space-y-4"
      >
        <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
          <SectionTitle icon={HeartHandshake} title="Emergency contact" />
          <div className="mt-4 grid gap-3">
            <Field label="Name" value={user.emergencyContactName} />
            <Field label="Relationship" value={user.emergencyContactRelationship} />
            <Field label="Phone" value={user.emergencyContactPhone} />
            <Field label="Address" value={user.emergencyContactAddress} />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
          <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Employment
          </h3>
          <div className="mt-4 grid gap-3">
            <Field label="Role" value={ROLE_LABELS[user.role]} />
            <Field label="Staff type" value={STAFF_TYPE_LABELS[user.staffType]} />
            <Field label="Status" value={STATUS_LABELS[user.status]} />
            <Field
              label="Supervisor"
              value={user.supervisor ? formatStaffCardName(user.supervisor) : undefined}
            />
            {user.probationEndDate && (
              <Field label="Probation ends" value={formatProfileDate(user.probationEndDate)} />
            )}
          </div>
        </div>
      </motion.section>

      <div className="lg:col-span-3">
        <ExtendedEmployeeDetails user={user} variant="page" />
      </div>
    </div>
  );
}

function SectionTitle({
  icon: Icon,
  title,
  caption,
}: {
  icon: typeof UserRound;
  title: string;
  caption?: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-9 place-items-center rounded-lg bg-accent text-[#224c94] dark:text-primary">
        <Icon className="size-4" />
      </span>
      <div>
        <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h2>
        {caption && <p className="font-sans text-xs text-slate-500 dark:text-slate-400">{caption}</p>}
      </div>
    </div>
  );
}

function Field({ label, value, wide }: { label: string; value?: string | null; wide?: boolean }) {
  return (
    <div className={wide ? "min-w-0 sm:col-span-2" : "min-w-0"}>
      <div className="font-sans text-[11px] tracking-wide text-slate-500 uppercase dark:text-slate-400">
        {label}
      </div>
      <div className="mt-0.5 break-words [overflow-wrap:anywhere] font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
        {value || "Not provided"}
      </div>
    </div>
  );
}
