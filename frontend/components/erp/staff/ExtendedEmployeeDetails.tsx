"use client";

import { motion } from "framer-motion";
import {
  Baby,
  BriefcaseBusiness,
  Heart,
  IdCard,
  Landmark,
  Layers,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  GENDER_LABELS,
  formatProfileDate,
  type UserDetail,
} from "@/lib/users";
import { cn } from "@/lib/utils";

function hasText(value?: string | null) {
  return Boolean(value?.trim());
}

function personalInfoHasData(user: UserDetail) {
  const info = user.personalInfo;
  if (!info) return false;
  return [
    info.passportNumber,
    info.permanentAddress,
    info.temporaryAddress,
    info.landline,
    info.personalMobile2,
    info.medicalConditions,
    info.allergies,
    info.doctorName,
    info.doctorPhone,
    info.bankName,
    info.bankAccountNumber,
    info.bankBranch,
  ].some(hasText);
}

function spouseHasData(user: UserDetail) {
  const spouse = user.spouse;
  if (!spouse) return false;
  return [
    spouse.name,
    spouse.nic,
    spouse.dateOfBirth,
    spouse.workplace,
    spouse.designation,
    spouse.workplaceAddress,
    spouse.mobile,
    spouse.relationship,
  ].some(hasText);
}

function employmentExtrasHasData(user: UserDetail) {
  return hasText(user.epfName) || hasText(user.designation) || Boolean(user.resignedAt);
}

export function hasExtendedEmployeeDetails(user: UserDetail) {
  return (
    personalInfoHasData(user) ||
    spouseHasData(user) ||
    (user.children?.length ?? 0) > 0 ||
    (user.secondaryRoles?.length ?? 0) > 0 ||
    employmentExtrasHasData(user)
  );
}

/**
 * Read-only extended HR fields for My Profile and Staff Directory drawer.
 * Empty sections are omitted entirely.
 */
export function ExtendedEmployeeDetails({
  user,
  variant = "page",
  className,
}: {
  user: UserDetail;
  variant?: "page" | "drawer";
  className?: string;
}) {
  if (!hasExtendedEmployeeDetails(user)) return null;

  const info = user.personalInfo;
  const spouse = user.spouse;
  const children = [...(user.children ?? [])].sort((a, b) => a.order - b.order);
  const roles = user.secondaryRoles ?? [];
  const animated = variant === "page";

  return (
    <div className={cn("space-y-4", className)}>
      {employmentExtrasHasData(user) && (
        <DetailCard
          animated={animated}
          delay={0.05}
          icon={BriefcaseBusiness}
          title="Employment extras"
        >
          <FieldGrid>
            {hasText(user.designation) && <Field label="Designation" value={user.designation} />}
            {hasText(user.epfName) && <Field label="EPF name" value={user.epfName} />}
            {user.resignedAt && (
              <Field label="Resigned date" value={formatProfileDate(user.resignedAt)} />
            )}
          </FieldGrid>
        </DetailCard>
      )}

      {personalInfoHasData(user) && info && (
        <DetailCard animated={animated} delay={0.08} icon={IdCard} title="Extended personal info">
          <FieldGrid>
            {hasText(info.passportNumber) && (
              <Field label="Passport number" value={info.passportNumber} />
            )}
            {hasText(info.landline) && <Field label="Landline" value={info.landline} />}
            {hasText(info.personalMobile2) && (
              <Field label="Personal mobile 2" value={info.personalMobile2} />
            )}
            {hasText(info.permanentAddress) && (
              <Field label="Permanent address" value={info.permanentAddress} wide />
            )}
            {hasText(info.temporaryAddress) && (
              <Field label="Temporary address" value={info.temporaryAddress} wide />
            )}
            {hasText(info.medicalConditions) && (
              <Field label="Medical conditions" value={info.medicalConditions} wide />
            )}
            {hasText(info.allergies) && <Field label="Allergies" value={info.allergies} wide />}
            {hasText(info.doctorName) && <Field label="Doctor name" value={info.doctorName} />}
            {hasText(info.doctorPhone) && <Field label="Doctor phone" value={info.doctorPhone} />}
          </FieldGrid>
          {(hasText(info.bankName) ||
            hasText(info.bankAccountNumber) ||
            hasText(info.bankBranch)) && (
            <div className="mt-4 rounded-xl border border-slate-200/80 bg-muted/40 p-3 dark:border-border">
              <div className="mb-2 flex items-center gap-2">
                <Landmark className="size-3.5 text-[#224c94] dark:text-primary" />
                <p className="font-sans text-xs font-medium text-slate-700 dark:text-slate-300">
                  Bank details
                </p>
              </div>
              <FieldGrid>
                {hasText(info.bankName) && <Field label="Bank name" value={info.bankName} />}
                {hasText(info.bankAccountNumber) && (
                  <Field label="Account number" value={info.bankAccountNumber} />
                )}
                {hasText(info.bankBranch) && <Field label="Branch" value={info.bankBranch} />}
              </FieldGrid>
            </div>
          )}
        </DetailCard>
      )}

      {spouseHasData(user) && spouse && (
        <DetailCard animated={animated} delay={0.1} icon={Heart} title="Spouse">
          <FieldGrid>
            {hasText(spouse.name) && <Field label="Name" value={spouse.name} />}
            {hasText(spouse.nic) && <Field label="NIC" value={spouse.nic} />}
            {spouse.dateOfBirth && (
              <Field label="Date of birth" value={formatProfileDate(spouse.dateOfBirth)} />
            )}
            {hasText(spouse.mobile) && <Field label="Mobile" value={spouse.mobile} />}
            {hasText(spouse.workplace) && <Field label="Workplace" value={spouse.workplace} />}
            {hasText(spouse.designation) && (
              <Field label="Designation" value={spouse.designation} />
            )}
            {hasText(spouse.relationship) && (
              <Field label="Relationship" value={spouse.relationship} />
            )}
            {hasText(spouse.workplaceAddress) && (
              <Field label="Workplace address" value={spouse.workplaceAddress} wide />
            )}
          </FieldGrid>
        </DetailCard>
      )}

      {children.length > 0 && (
        <DetailCard animated={animated} delay={0.12} icon={Baby} title="Children">
          <div className="space-y-2">
            {children.map((child) => (
              <div
                key={child.id}
                className="rounded-xl border border-slate-200/80 bg-muted/40 px-3 py-2.5 dark:border-border"
              >
                <p className="font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                  {child.name}
                </p>
                <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
                  {[
                    child.dateOfBirth ? formatProfileDate(child.dateOfBirth) : null,
                    child.gender ? GENDER_LABELS[child.gender] : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Details not provided"}
                </p>
              </div>
            ))}
          </div>
        </DetailCard>
      )}

      {roles.length > 0 && (
        <DetailCard animated={animated} delay={0.14} icon={Layers} title="Secondary roles">
          <div className="space-y-2">
            {roles.map((role) => (
              <div
                key={role.id}
                className="rounded-xl border border-slate-200/80 bg-muted/40 px-3 py-2.5 dark:border-border"
              >
                <p className="font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                  {role.role}
                </p>
                <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
                  {[
                    role.effectiveDate
                      ? `From ${formatProfileDate(role.effectiveDate)}`
                      : null,
                    role.endDate ? `Until ${formatProfileDate(role.endDate)}` : "Ongoing",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            ))}
          </div>
        </DetailCard>
      )}
    </div>
  );
}

function DetailCard({
  icon: Icon,
  title,
  children,
  animated,
  delay = 0,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  animated: boolean;
  delay?: number;
}) {
  const body = (
    <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md sm:p-5 dark:border-border dark:bg-card/90">
      <div className="mb-3 flex items-center gap-2">
        <span className="grid size-8 place-items-center rounded-lg bg-accent text-[#224c94] dark:text-primary sm:size-9">
          <Icon className="size-4" />
        </span>
        <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h3>
      </div>
      {children}
    </section>
  );

  if (!animated) return body;

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}>
      {body}
    </motion.div>
  );
}

function FieldGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
}

function Field({
  label,
  value,
  wide,
}: {
  label: string;
  value?: string | null;
  wide?: boolean;
}) {
  if (!hasText(value)) return null;
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <div className="font-sans text-[11px] tracking-wide text-slate-500 uppercase dark:text-slate-400">
        {label}
      </div>
      <div className="mt-0.5 font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
        {value}
      </div>
    </div>
  );
}
