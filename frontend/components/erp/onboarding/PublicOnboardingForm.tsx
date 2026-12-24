"use client";

import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import {
  CalendarDays,
  CheckCircle2,
  FileCheck2,
  FileUp,
  HeartHandshake,
  Landmark,
  Loader2,
  MapPin,
  Moon,
  Sparkles,
  Sun,
  Trash2,
  UserRound,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useTheme } from "@/components/erp/ThemeProvider";
import { BankNameSelect } from "@/components/erp/staff/BankNameSelect";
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
import {
  useCompletePublicOnboarding,
  useDeletePublicOnboardingDocument,
  usePublicOnboarding,
  useSavePublicOnboardingProfile,
  useUploadPublicOnboardingDocument,
} from "@/hooks/use-onboarding";
import { ApiError } from "@/lib/api";
import {
  PHOTO_EXTENSIONS,
  assertDocumentFile,
  fileExtension,
  readFileAsDataUrl,
  withDocumentDataUrlMime,
  withScanDataUrlMime,
} from "@/lib/files";
import {
  CV_ACCEPT,
  DOCUMENT_KIND_LABELS,
  PUBLIC_DOCUMENT_FIELDS,
  SCAN_ACCEPT,
  type PublicOnboardingInvite,
} from "@/lib/onboarding";
import { fileToCompressedDataUrl } from "@/lib/profile";
import {
  GENDER_LABELS,
  MARITAL_LABELS,
  PHONE_PLACEHOLDER,
  STAFF_FORM_MARITAL_OPTIONS,
  TITLE_LABELS,
  type EmployeeDocumentKind,
  type Gender,
  type MaritalStatus,
  type Title,
} from "@/lib/users";
import { cn } from "@/lib/utils";

const SCAN_COMPRESS_THRESHOLD_BYTES = 1_200_000;
const TITLES: Title[] = ["MR", "MRS", "MS", "MISS", "DR", "PROF", "REV"];
const GENDERS: Gender[] = ["MALE", "FEMALE", "OTHER"];

function assertScanFile(file: File, maxSizeMB: number) {
  const ext = fileExtension(file.name);
  const mimeOk =
    file.type === "image/jpeg" ||
    file.type === "image/png" ||
    file.type === "image/webp" ||
    file.type === "application/pdf" ||
    PHOTO_EXTENSIONS.has(ext) ||
    ext === "pdf";
  if (!mimeOk) throw new Error("Scans must be JPG, PNG, WEBP, or PDF");
  if (file.size > maxSizeMB * 1024 * 1024) {
    throw new Error(`Files must be ${maxSizeMB} MB or smaller`);
  }
}

async function prepareOnboardingFile(
  kind: EmployeeDocumentKind,
  file: File,
  maxSizeMB: number,
): Promise<{ fileName: string; fileUrl: string }> {
  if (kind === "CV") {
    assertDocumentFile(file, maxSizeMB);
    const raw = await readFileAsDataUrl(file);
    return {
      fileName: file.name,
      fileUrl: withDocumentDataUrlMime(raw, file.name),
    };
  }

  assertScanFile(file, maxSizeMB);
  const ext = fileExtension(file.name);
  const isImage =
    file.type.startsWith("image/") || PHOTO_EXTENSIONS.has(ext);

  // Compress large camera photos so uploads finish in < 1 second without timeout.
  if (isImage && file.size > SCAN_COMPRESS_THRESHOLD_BYTES) {
    try {
      const compressed = await fileToCompressedDataUrl(file, 1800, 1800, 0.84, {
        background: "#ffffff",
        outputType: "image/jpeg",
      });
      const baseName = file.name.replace(/\.[^.]+$/, "");
      return {
        fileName: `${baseName || "scan"}.jpg`,
        fileUrl: compressed,
      };
    } catch {
      // Fall back to original scan bytes if Canvas fails.
    }
  }

  const raw = await readFileAsDataUrl(file);
  return {
    fileName: file.name,
    fileUrl: withScanDataUrlMime(raw, file.name),
  };
}

export function PublicOnboardingForm({ token }: { token: string }) {
  const { toggle } = useTheme();
  const inviteQuery = usePublicOnboarding(token);
  const saveProfile = useSavePublicOnboardingProfile(token);
  const uploadDoc = useUploadPublicOnboardingDocument(token);
  const deleteDoc = useDeletePublicOnboardingDocument(token);
  const complete = useCompletePublicOnboarding(token);

  const invite = inviteQuery.data;

  // Personal details
  const [title, setTitle] = useState<Title | "">("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus | "">("");
  const [nic, setNic] = useState("");
  const [passportNumber, setPassportNumber] = useState("");

  // Contact & Address
  const [phone, setPhone] = useState("");
  const [personalMobile2, setPersonalMobile2] = useState("");
  const [landline, setLandline] = useState("");
  const [personalEmail, setPersonalEmail] = useState("");
  const [address, setAddress] = useState("");
  const [samePermanentAddress, setSamePermanentAddress] = useState(true);
  const [permanentAddress, setPermanentAddress] = useState("");
  const [temporaryAddress, setTemporaryAddress] = useState("");

  // Emergency contact
  const [emergencyContactName, setEmergencyContactName] = useState("");
  const [emergencyContactRelationship, setEmergencyContactRelationship] = useState("");
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
  const [emergencyContactAddress, setEmergencyContactAddress] = useState("");

  // Bank & medical (optional)
  const [bankName, setBankName] = useState("");
  const [bankBranch, setBankBranch] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [medicalConditions, setMedicalConditions] = useState("");
  const [allergies, setAllergies] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [doctorPhone, setDoctorPhone] = useState("");

  // Independent per-field upload & submission states (never cross-lock!)
  const [uploadingByKind, setUploadingByKind] = useState<
    Partial<Record<EmployeeDocumentKind, string>>
  >({});
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const hydratedToken = useRef<string | null>(null);
  useEffect(() => {
    if (!invite || hydratedToken.current === token) return;
    hydratedToken.current = token;
    const p = invite.profileData ?? {};
    setTitle(p.title ?? "");
    setFirstName(invite.firstName ?? "");
    setLastName(invite.lastName ?? "");
    setFullName(invite.fullName ?? "");
    setDateOfBirth(invite.dateOfBirth ?? "");
    setGender(p.gender ?? "");
    setMaritalStatus(p.maritalStatus ?? "");
    setNic(p.nic ?? "");
    setPassportNumber(p.passportNumber ?? "");
    setPhone(p.phone ?? "");
    setPersonalMobile2(p.personalMobile2 ?? "");
    setLandline(p.landline ?? "");
    setPersonalEmail(p.personalEmail ?? invite.expectedEmail ?? "");
    setAddress(p.address ?? "");
    setPermanentAddress(p.permanentAddress ?? p.address ?? "");
    setSamePermanentAddress(
      !p.permanentAddress || p.permanentAddress === p.address,
    );
    setTemporaryAddress(p.temporaryAddress ?? "");
    setEmergencyContactName(p.emergencyContactName ?? "");
    setEmergencyContactRelationship(p.emergencyContactRelationship ?? "");
    setEmergencyContactPhone(p.emergencyContactPhone ?? "");
    setEmergencyContactAddress(p.emergencyContactAddress ?? "");
    setBankName(p.bankName ?? "");
    setBankBranch(p.bankBranch ?? "");
    setBankAccountNumber(p.bankAccountNumber ?? "");
    setMedicalConditions(p.medicalConditions ?? "");
    setAllergies(p.allergies ?? "");
    setDoctorName(p.doctorName ?? "");
    setDoctorPhone(p.doctorPhone ?? "");
  }, [invite, token]);

  const docsByKind = useMemo(() => {
    const map = new Map<
      EmployeeDocumentKind,
      PublicOnboardingInvite["documents"]
    >();
    for (const field of PUBLIC_DOCUMENT_FIELDS) map.set(field.kind, []);
    for (const doc of invite?.documents ?? []) {
      const list = map.get(doc.kind) ?? [];
      list.push(doc);
      map.set(doc.kind, list);
    }
    return map;
  }, [invite?.documents]);

  const activeUploadCount = Object.keys(uploadingByKind).length;
  const isSubmittedOrLater = Boolean(
    invite &&
      (invite.status === "SUBMITTED" ||
        invite.status === "CONFIRMED" ||
        invite.status === "ENROLLED"),
  );
  const isCancelled = invite?.status === "CANCELLED";
  const isEditable = Boolean(invite && invite.status === "INVITED" && invite.open);

  const onUploadFiles = async (
    kind: EmployeeDocumentKind,
    files: File[],
  ) => {
    if (!files.length || !invite || !isEditable) return;
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const progressLabel =
        files.length > 1
          ? `Uploading ${i + 1}/${files.length}: ${file.name}`
          : `Uploading ${file.name}…`;
      setUploadingByKind((prev) => ({ ...prev, [kind]: progressLabel }));
      try {
        const prepared = await prepareOnboardingFile(
          kind,
          file,
          invite.maxDocumentSizeMB,
        );
        await uploadDoc.mutateAsync({
          kind,
          fileName: prepared.fileName,
          fileUrl: prepared.fileUrl,
        });
        toast.success(`${DOCUMENT_KIND_LABELS[kind]} uploaded`);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not upload file",
        );
      }
    }
    setUploadingByKind((prev) => {
      const next = { ...prev };
      delete next[kind];
      return next;
    });
  };

  const onRemove = async (documentId: string) => {
    if (!isEditable || deletingId) return;
    setDeletingId(documentId);
    try {
      await deleteDoc.mutateAsync(documentId);
      toast.success("File removed");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not remove file",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const onSubmit = async () => {
    if (!invite || !isEditable || submitting) return;
    if (activeUploadCount > 0) {
      toast.error("Please wait for your document upload to finish first");
      return;
    }

    const missingFields: string[] = [];
    if (!title) missingFields.push("Title");
    if (!firstName.trim()) missingFields.push("Preferred first name");
    if (!lastName.trim()) missingFields.push("Preferred last name");
    if (!fullName.trim()) missingFields.push("Full legal name");
    if (!dateOfBirth) missingFields.push("Date of birth");
    if (!gender) missingFields.push("Gender");
    if (!maritalStatus) missingFields.push("Marital status");
    if (!nic.trim()) missingFields.push("NIC number");
    if (!phone.trim()) missingFields.push("Mobile phone");
    if (!personalEmail.trim()) missingFields.push("Personal email");
    if (!address.trim()) missingFields.push("Residential address");
    if (!emergencyContactName.trim()) missingFields.push("Emergency contact name");
    if (!emergencyContactRelationship.trim())
      missingFields.push("Emergency contact relationship");
    if (!emergencyContactPhone.trim())
      missingFields.push("Emergency contact phone");
    if (!emergencyContactAddress.trim())
      missingFields.push("Emergency contact address");

    if (missingFields.length > 0) {
      toast.error(
        `Please complete required fields: ${missingFields.slice(0, 4).join(", ")}${
          missingFields.length > 4 ? ` (+${missingFields.length - 4} more)` : ""
        }`,
      );
      return;
    }

    const missingDocs = PUBLIC_DOCUMENT_FIELDS.filter(
      (f) => f.required && (docsByKind.get(f.kind)?.length ?? 0) === 0,
    ).map((f) => DOCUMENT_KIND_LABELS[f.kind]);

    if (missingDocs.length > 0) {
      toast.error(`Please upload required documents: ${missingDocs.join(", ")}`);
      return;
    }

    setSubmitting(true);
    try {
      const resolvedPermanent = samePermanentAddress
        ? address.trim()
        : permanentAddress.trim() || address.trim();

      await saveProfile.mutateAsync({
        title: title || undefined,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        fullName: fullName.trim(),
        dateOfBirth,
        gender: gender || undefined,
        maritalStatus: maritalStatus || undefined,
        nic: nic.trim(),
        passportNumber: passportNumber.trim() || undefined,
        phone: phone.trim(),
        personalMobile2: personalMobile2.trim() || undefined,
        landline: landline.trim() || undefined,
        personalEmail: personalEmail.trim(),
        address: address.trim(),
        permanentAddress: resolvedPermanent,
        temporaryAddress: temporaryAddress.trim() || undefined,
        emergencyContactName: emergencyContactName.trim(),
        emergencyContactRelationship: emergencyContactRelationship.trim(),
        emergencyContactPhone: emergencyContactPhone.trim(),
        emergencyContactAddress: emergencyContactAddress.trim(),
        bankName: bankName.trim() || undefined,
        bankBranch: bankBranch.trim() || undefined,
        bankAccountNumber: bankAccountNumber.trim() || undefined,
        medicalConditions: medicalConditions.trim() || undefined,
        allergies: allergies.trim() || undefined,
        doctorName: doctorName.trim() || undefined,
        doctorPhone: doctorPhone.trim() || undefined,
      });
      await complete.mutateAsync();
    } catch (error) {
      toast.error(
        error instanceof ApiError || error instanceof Error
          ? error.message
          : "Could not submit the onboarding form",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f0f3ff] dark:bg-background">
      <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 border-x-0 border-t-0 px-4 sm:px-6">
        <div className="relative size-9 shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-border/60">
          <Image
            src="/logo.jpg"
            alt="SCOT Campus"
            width={36}
            height={36}
            className="size-9 object-contain p-0.5"
            priority
          />
        </div>
        <div className="min-w-0 leading-tight">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            SCOT Campus
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Employee onboarding
          </p>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-label="Toggle theme"
          className="relative ml-auto flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border bg-muted px-1"
        >
          <span className="grid size-6 place-items-center rounded-full bg-card shadow-sm transition-[margin] duration-300 dark:ml-auto">
            <Sun className="size-3.5 text-pending dark:hidden" />
            <Moon className="hidden size-3.5 dark:block" />
          </span>
        </button>
      </header>

      <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
        {inviteQuery.isLoading && (
          <div className="h-64 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
        )}
        {inviteQuery.isError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            {inviteQuery.error instanceof Error
              ? inviteQuery.error.message
              : "This onboarding link could not be opened."}
          </div>
        )}

        {invite && isSubmittedOrLater && (
          <WelcomeArrivalCard invite={invite} />
        )}

        {invite && isCancelled && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-rose-200 bg-white/95 p-7 text-center shadow-sm dark:border-rose-900 dark:bg-card/95"
          >
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
              This onboarding invitation has been cancelled.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Please contact SCOT Campus HR if you need a new invitation link.
            </p>
          </motion.section>
        )}

        {invite && isEditable && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6 rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/95 sm:p-7"
          >
            <div className="border-b border-slate-200/80 pb-4 dark:border-border">
              <p className="text-xs font-semibold tracking-wider text-steel uppercase dark:text-primary">
                Joining form
              </p>
              <h1 className="mt-1 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {invite.expectedName
                  ? `Welcome, ${invite.expectedName}`
                  : "Complete your joining details"}
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Joining date{" "}
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {invite.joiningDate}
                </span>
                . Fill in your profile details and upload clear document scans.
                Once submitted, your application is locked and sent directly to HR.
              </p>
            </div>

            {/* Section 1: Personal Details */}
            <FormSection
              icon={UserRound}
              title="Personal details"
              subtitle="These details will populate your SCOT Campus employee profile."
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label htmlFor="title">Title *</Label>
                  <Select
                    value={title}
                    onValueChange={(value) => setTitle(value as Title)}
                  >
                    <SelectTrigger id="title" className="mt-1.5">
                      <SelectValue placeholder="Select title" />
                    </SelectTrigger>
                    <SelectContent>
                      {TITLES.map((item) => (
                        <SelectItem key={item} value={item}>
                          {TITLE_LABELS[item]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="firstName">Preferred first name *</Label>
                  <Input
                    id="firstName"
                    value={firstName}
                    onChange={(event) => setFirstName(event.target.value)}
                    placeholder="e.g. Kasun"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="lastName">Preferred last name *</Label>
                  <Input
                    id="lastName"
                    value={lastName}
                    onChange={(event) => setLastName(event.target.value)}
                    placeholder="e.g. Perera"
                    className="mt-1.5"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="fullName">Full legal name (as per NIC / Birth Certificate) *</Label>
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="Full name with initials or as printed on NIC"
                  className="mt-1.5"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label htmlFor="dob">Date of birth *</Label>
                  <Input
                    id="dob"
                    type="date"
                    value={dateOfBirth}
                    onChange={(event) => setDateOfBirth(event.target.value)}
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="gender">Gender *</Label>
                  <Select
                    value={gender}
                    onValueChange={(value) => setGender(value as Gender)}
                  >
                    <SelectTrigger id="gender" className="mt-1.5">
                      <SelectValue placeholder="Select gender" />
                    </SelectTrigger>
                    <SelectContent>
                      {GENDERS.map((item) => (
                        <SelectItem key={item} value={item}>
                          {GENDER_LABELS[item]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="maritalStatus">Marital status *</Label>
                  <Select
                    value={maritalStatus}
                    onValueChange={(value) =>
                      setMaritalStatus(value as MaritalStatus)
                    }
                  >
                    <SelectTrigger id="maritalStatus" className="mt-1.5">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      {STAFF_FORM_MARITAL_OPTIONS.map((item) => (
                        <SelectItem key={item} value={item}>
                          {MARITAL_LABELS[item]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="nic">NIC number *</Label>
                  <Input
                    id="nic"
                    value={nic}
                    onChange={(event) => setNic(event.target.value)}
                    placeholder="e.g. 199812345678 or 981234567V"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="passportNumber">Passport number (optional)</Label>
                  <Input
                    id="passportNumber"
                    value={passportNumber}
                    onChange={(event) => setPassportNumber(event.target.value)}
                    placeholder="If applicable"
                    className="mt-1.5"
                  />
                </div>
              </div>
            </FormSection>

            {/* Section 2: Contact & Address */}
            <FormSection
              icon={MapPin}
              title="Contact & address details"
              subtitle="Where HR and campus administration can reach you."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="phone">Primary mobile phone *</Label>
                  <Input
                    id="phone"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder={PHONE_PLACEHOLDER}
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="personalEmail">Personal email *</Label>
                  <Input
                    id="personalEmail"
                    type="email"
                    value={personalEmail}
                    onChange={(event) => setPersonalEmail(event.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="personalMobile2">Secondary mobile (optional)</Label>
                  <Input
                    id="personalMobile2"
                    value={personalMobile2}
                    onChange={(event) => setPersonalMobile2(event.target.value)}
                    placeholder={PHONE_PLACEHOLDER}
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="landline">Home landline (optional)</Label>
                  <Input
                    id="landline"
                    value={landline}
                    onChange={(event) => setLandline(event.target.value)}
                    placeholder="011 234 5678"
                    className="mt-1.5"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="address">Current residential address *</Label>
                <Textarea
                  id="address"
                  rows={2}
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="House no., street, city, district"
                  className="mt-1.5"
                />
              </div>

              <div className="space-y-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={samePermanentAddress}
                    onChange={(event) =>
                      setSamePermanentAddress(event.target.checked)
                    }
                    className="size-4 rounded border-slate-300 accent-[#071b3c]"
                  />
                  Permanent address is the same as my residential address
                </label>
                {!samePermanentAddress && (
                  <div>
                    <Label htmlFor="permanentAddress">Permanent address</Label>
                    <Textarea
                      id="permanentAddress"
                      rows={2}
                      value={permanentAddress}
                      onChange={(event) =>
                        setPermanentAddress(event.target.value)
                      }
                      placeholder="Permanent residential address"
                      className="mt-1.5"
                    />
                  </div>
                )}
              </div>

              <div>
                <Label htmlFor="temporaryAddress">Temporary / boarding address (optional)</Label>
                <Input
                  id="temporaryAddress"
                  value={temporaryAddress}
                  onChange={(event) => setTemporaryAddress(event.target.value)}
                  placeholder="If staying near campus during workdays"
                  className="mt-1.5"
                />
              </div>
            </FormSection>

            {/* Section 3: Emergency Contact */}
            <FormSection
              icon={HeartHandshake}
              title="Emergency contact"
              subtitle="Person to contact immediately in case of an emergency."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="ecName">Contact full name *</Label>
                  <Input
                    id="ecName"
                    value={emergencyContactName}
                    onChange={(event) =>
                      setEmergencyContactName(event.target.value)
                    }
                    placeholder="e.g. Nimal Perera"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="ecRel">Relationship *</Label>
                  <Input
                    id="ecRel"
                    value={emergencyContactRelationship}
                    onChange={(event) =>
                      setEmergencyContactRelationship(event.target.value)
                    }
                    placeholder="e.g. Mother, Father, Spouse"
                    className="mt-1.5"
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="ecPhone">Emergency phone *</Label>
                  <Input
                    id="ecPhone"
                    value={emergencyContactPhone}
                    onChange={(event) =>
                      setEmergencyContactPhone(event.target.value)
                    }
                    placeholder={PHONE_PLACEHOLDER}
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="ecAddress">Emergency contact address *</Label>
                  <Input
                    id="ecAddress"
                    value={emergencyContactAddress}
                    onChange={(event) =>
                      setEmergencyContactAddress(event.target.value)
                    }
                    placeholder="Address of emergency contact"
                    className="mt-1.5"
                  />
                </div>
              </div>
            </FormSection>

            {/* Section 4: Bank & Medical (Optional) */}
            <FormSection
              icon={Landmark}
              title="Bank & medical details (optional)"
              subtitle="Helps HR set up salary deposits and medical records faster."
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label>Bank name</Label>
                  <div className="mt-1.5">
                    <BankNameSelect value={bankName} onChange={setBankName} />
                  </div>
                </div>
                <div>
                  <Label htmlFor="bankBranch">Branch</Label>
                  <Input
                    id="bankBranch"
                    value={bankBranch}
                    onChange={(event) => setBankBranch(event.target.value)}
                    placeholder="e.g. Colombo 03"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="bankAccountNumber">Account number</Label>
                  <Input
                    id="bankAccountNumber"
                    value={bankAccountNumber}
                    onChange={(event) =>
                      setBankAccountNumber(event.target.value)
                    }
                    placeholder="Account number"
                    className="mt-1.5"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="medicalConditions">Medical conditions (if any)</Label>
                  <Input
                    id="medicalConditions"
                    value={medicalConditions}
                    onChange={(event) =>
                      setMedicalConditions(event.target.value)
                    }
                    placeholder="None or specify"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="allergies">Allergies (if any)</Label>
                  <Input
                    id="allergies"
                    value={allergies}
                    onChange={(event) => setAllergies(event.target.value)}
                    placeholder="None or specify"
                    className="mt-1.5"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="doctorName">Family doctor name (optional)</Label>
                  <Input
                    id="doctorName"
                    value={doctorName}
                    onChange={(event) => setDoctorName(event.target.value)}
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="doctorPhone">Family doctor phone (optional)</Label>
                  <Input
                    id="doctorPhone"
                    value={doctorPhone}
                    onChange={(event) => setDoctorPhone(event.target.value)}
                    placeholder={PHONE_PLACEHOLDER}
                    className="mt-1.5"
                  />
                </div>
              </div>
            </FormSection>

            {/* Section 5: Documents */}
            <FormSection
              icon={FileCheck2}
              title="Supporting documents"
              subtitle={`Max ${invite.maxDocumentSizeMB} MB per file. Large camera photos are automatically optimized for fast upload.`}
            >
              <div className="space-y-3">
                {PUBLIC_DOCUMENT_FIELDS.map((field) => {
                  const files = docsByKind.get(field.kind) ?? [];
                  const uploadingText = uploadingByKind[field.kind];
                  const isFieldUploading = Boolean(uploadingText);

                  return (
                    <div
                      key={field.kind}
                      className={cn(
                        "rounded-xl border p-4 transition-colors",
                        files.length > 0
                          ? "border-emerald-200/90 bg-emerald-50/40 dark:border-emerald-900/70 dark:bg-emerald-950/15"
                          : "border-slate-200/80 bg-muted/30 dark:border-border",
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {DOCUMENT_KIND_LABELS[field.kind]}
                              {field.required ? " *" : ""}
                            </p>
                            {files.length > 0 && !isFieldUploading && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                                <CheckCircle2 className="size-3" />
                                {files.length} uploaded
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {field.hint}
                          </p>
                          {isFieldUploading && (
                            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-steel dark:text-primary">
                              <Loader2 className="size-3.5 animate-spin" />
                              {uploadingText}
                            </p>
                          )}
                        </div>
                        <label
                          className={cn(
                            "btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium",
                            isFieldUploading || submitting
                              ? "pointer-events-none opacity-60"
                              : "cursor-pointer",
                          )}
                        >
                          {isFieldUploading ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <FileUp className="size-3.5" />
                          )}
                          {isFieldUploading
                            ? "Uploading…"
                            : field.multiple
                              ? "Add files"
                              : files.length
                                ? "Replace"
                                : "Upload"}
                          <input
                            type="file"
                            accept={field.kind === "CV" ? CV_ACCEPT : SCAN_ACCEPT}
                            multiple={field.multiple}
                            disabled={isFieldUploading || submitting}
                            className="hidden"
                            onChange={(event) => {
                              const selected = Array.from(
                                event.target.files ?? [],
                              );
                              event.target.value = "";
                              if (selected.length > 0) {
                                void onUploadFiles(field.kind, selected);
                              }
                            }}
                          />
                        </label>
                      </div>

                      {files.length > 0 && (
                        <ul className="mt-3 space-y-2">
                          {files.map((file) => (
                            <li
                              key={file.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white px-3 py-2 text-sm dark:border-border dark:bg-card"
                            >
                              <span className="min-w-0 truncate font-medium text-slate-700 dark:text-slate-200">
                                {file.fileName}
                              </span>
                              <button
                                type="button"
                                disabled={deletingId === file.id || submitting}
                                onClick={() => void onRemove(file.id)}
                                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:hover:bg-rose-950/40"
                                aria-label={`Remove ${file.fileName}`}
                              >
                                {deletingId === file.id ? (
                                  <Loader2 className="size-4 animate-spin" />
                                ) : (
                                  <Trash2 className="size-4" />
                                )}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </FormSection>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={submitting || activeUploadCount > 0}
                onClick={() => void onSubmit()}
                className="btn-primary inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold shadow-sm transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Submitting onboarding application…
                  </>
                ) : activeUploadCount > 0 ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Waiting for document upload to finish…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-4" />
                    Submit onboarding application
                  </>
                )}
              </button>
              <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                Please review all details carefully before submitting. Once submitted, this form cannot be edited again.
              </p>
            </div>
          </motion.section>
        )}
      </main>
    </div>
  );
}

function FormSection({
  icon: Icon,
  title,
  subtitle,
  children,
}: {
  icon: typeof UserRound;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-4 border-b border-slate-200/70 pb-6 last:border-b-0 last:pb-0 dark:border-border">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-navy/8 text-steel dark:bg-gold/15 dark:text-gold">
          <Icon className="size-4" />
        </span>
        <div>
          <h2 className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function WelcomeArrivalCard({ invite }: { invite: PublicOnboardingInvite }) {
  const reduceMotion = useReducedMotion();
  const displayName =
    [invite.firstName, invite.lastName].filter(Boolean).join(" ").trim() ||
    invite.fullName ||
    invite.expectedName ||
    "New Team Member";

  const sparkles = [
    { top: "14%", left: "16%", delay: 0.1 },
    { top: "18%", right: "18%", delay: 0.35 },
    { bottom: "22%", left: "12%", delay: 0.6 },
    { bottom: "18%", right: "14%", delay: 0.85 },
  ];

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.96, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/95 shadow-lg dark:border-border dark:bg-card/95"
    >
      {/* Celebratory Navy & Gold Hero Banner */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#071b3c] via-[#13326b] to-[#224c94] px-6 py-12 text-center text-white sm:px-10 sm:py-14">
        {!reduceMotion &&
          sparkles.map((pos, index) => (
            <motion.span
              key={index}
              aria-hidden
              style={{
                top: pos.top,
                left: pos.left,
                right: pos.right,
                bottom: pos.bottom,
              }}
              className="pointer-events-none absolute text-[#f4b700]/80"
              animate={{
                y: [0, -10, 0],
                scale: [0.85, 1.2, 0.85],
                opacity: [0.45, 1, 0.45],
              }}
              transition={{
                duration: 2.6,
                delay: pos.delay,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              <Sparkles className="size-5" />
            </motion.span>
          ))}

        {/* Pulsing Campus Crest + Check Badge */}
        <div className="relative mx-auto flex size-24 items-center justify-center">
          {!reduceMotion && (
            <>
              <motion.span
                aria-hidden
                className="absolute inset-0 rounded-full border-2 border-[#f4b700]/40"
                animate={{ scale: [1, 1.38, 1], opacity: [0.65, 0, 0.65] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut" }}
              />
              <motion.span
                aria-hidden
                className="absolute inset-2 rounded-full bg-[#f4b700]/20"
                animate={{ scale: [1, 1.18, 1], opacity: [0.5, 0.15, 0.5] }}
                transition={{ duration: 2.4, delay: 0.3, repeat: Infinity, ease: "easeInOut" }}
              />
            </>
          )}
          <motion.div
            initial={{ scale: 0.6, rotate: -10 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 16 }}
            className="relative grid size-20 place-items-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-xl ring-4 ring-[#f4b700]/70"
          >
            <Image
              src="/logo.jpg"
              alt="SCOT Campus"
              width={68}
              height={68}
              className="size-full object-contain"
              priority
            />
          </motion.div>
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.35, type: "spring", stiffness: 280, damping: 16 }}
            className="absolute -right-1 -bottom-1 grid size-8 place-items-center rounded-full bg-emerald-500 text-white shadow-md ring-2 ring-[#071b3c]"
          >
            <CheckCircle2 className="size-5" />
          </motion.span>
        </div>

        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mt-6 text-xs font-semibold tracking-[0.22em] text-[#f4b700] uppercase"
        >
          Application Received
        </motion.p>
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="mt-2 font-sans text-3xl font-bold tracking-tight text-white sm:text-4xl"
        >
          Welcome to SCOT Campus!
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="mx-auto mt-3 max-w-md text-base font-medium text-blue-100"
        >
          Thank you, <span className="font-semibold text-white">{displayName}</span>. We are
          excited and waiting for your arrival!
        </motion.p>
      </div>

      {/* Confirmation Summary */}
      <div className="space-y-5 px-6 py-7 text-center sm:px-10">
        <div className="mx-auto grid max-w-md gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/80 bg-muted/40 p-4 dark:border-border">
            <CalendarDays className="mx-auto size-5 text-steel dark:text-primary" />
            <p className="mt-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">
              Joining Date
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
              {invite.joiningDate}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-muted/40 p-4 dark:border-border">
            <FileCheck2 className="mx-auto size-5 text-emerald-600 dark:text-emerald-400" />
            <p className="mt-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">
              Documents Submitted
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
              {invite.documents.length} file
              {invite.documents.length === 1 ? "" : "s"} received
            </p>
          </div>
        </div>

        <p className="mx-auto max-w-lg text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Your personal details and joining documents have been safely sent to the SCOT Campus HR
          team for review. Your onboarding form is now complete and locked—you do not need to submit
          it again.
        </p>

        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="size-3.5" />
          Submission complete — see you on {invite.joiningDate}!
        </div>
      </div>
    </motion.section>
  );
}
