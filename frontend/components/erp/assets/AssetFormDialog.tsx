"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  useAssetTypes,
  useCreateAsset,
  useNextAssetCode,
  useUpdateAsset,
} from "@/hooks/use-assets";
import {
  ASSET_CONDITIONS,
  ASSET_CONDITION_LABELS,
  assetCategoryCodePrefix,
  assetScopeRole,
  assetSpecProfileForType,
  assetTypeOptions,
  type Asset,
  type AssetCategory,
  type AssetCondition,
} from "@/lib/assets";
import { DatePicker } from "@/components/ui/date-picker";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

function specValue(specs: Record<string, unknown> | null | undefined, key: string) {
  const value = specs?.[key];
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

export function AssetFormDialog({
  open,
  actorUserId,
  asset,
  scope,
  onClose,
}: {
  open: boolean;
  actorUserId: string;
  asset: Asset | null;
  scope: AssetCategory;
  onClose: () => void;
}) {
  const createAsset = useCreateAsset();
  const updateAsset = useUpdateAsset();
  const typesQuery = useAssetTypes(scope, { enabled: open });
  const fallbackTypes = assetTypeOptions(scope);
  const typeOptions = useMemo(() => {
    const fromApi = (typesQuery.data?.types ?? [])
      .filter((row) => row.source === "other" || row.isActive)
      .map((row) => row.name);
    if (fromApi.length > 0) return fromApi;
    return [...fallbackTypes];
  }, [fallbackTypes, typesQuery.data?.types]);

  const actorRole = assetScopeRole(scope);
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const isEdit = Boolean(asset);
  const wasOpenRef = useRef(false);

  const [assetCode, setAssetCode] = useState("");
  const [codeLocked, setCodeLocked] = useState(true);
  const [name, setName] = useState("");
  const [type, setType] = useState("");
  const [customType, setCustomType] = useState("");
  const [debouncedCustomType, setDebouncedCustomType] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [condition, setCondition] = useState<AssetCondition>("GOOD");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [specValues, setSpecValues] = useState<Record<string, string>>({});
  const [genericSpecs, setGenericSpecs] = useState("");
  const [notes, setNotes] = useState("");
  const [hasManufacturerWarranty, setHasManufacturerWarranty] = useState(false);
  const [warrantyStartDate, setWarrantyStartDate] = useState("");
  const [warrantyEndDate, setWarrantyEndDate] = useState("");
  const [warrantyVendor, setWarrantyVendor] = useState("");
  const [warrantyNotes, setWarrantyNotes] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceVendor, setInvoiceVendor] = useState("");
  const [invoicePhysicalLocation, setInvoicePhysicalLocation] = useState("");

  const resetWarrantyInvoice = () => {
    setHasManufacturerWarranty(false);
    setWarrantyStartDate("");
    setWarrantyEndDate("");
    setWarrantyVendor("");
    setWarrantyNotes("");
    setInvoiceNumber("");
    setInvoiceVendor("");
    setInvoicePhysicalLocation("");
  };

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open) return;

    if (asset) {
      const known = typeOptions.includes(asset.type);
      setAssetCode(asset.assetCode);
      setCodeLocked(true);
      setName(asset.name);
      setType(known ? asset.type : "Other");
      setCustomType(known ? "" : asset.type);
      setDebouncedCustomType(known ? "" : asset.type);
      setBrand(asset.brand);
      setModel(asset.model);
      setSerialNumber(asset.serialNumber);
      setCondition(asset.condition);
      setPurchaseDate(asset.purchaseDate.slice(0, 10));
      const specs = asset.specifications ?? {};
      const nextValues: Record<string, string> = {};
      for (const [key, value] of Object.entries(specs)) {
        if (key === "details") continue;
        nextValues[key] = typeof value === "string" || typeof value === "number" ? String(value) : "";
      }
      setSpecValues(nextValues);
      setGenericSpecs(specValue(specs, "details"));
      setNotes(asset.notes ?? "");
      setHasManufacturerWarranty(Boolean(asset.hasManufacturerWarranty));
      setWarrantyStartDate(asset.warrantyStartDate?.slice(0, 10) ?? "");
      setWarrantyEndDate(asset.warrantyEndDate?.slice(0, 10) ?? "");
      setWarrantyVendor(asset.warrantyVendor ?? "");
      setWarrantyNotes(asset.warrantyNotes ?? "");
      setInvoiceNumber(asset.invoiceNumber ?? "");
      setInvoiceVendor(asset.invoiceVendor ?? "");
      setInvoicePhysicalLocation(asset.invoicePhysicalLocation ?? "");
      return;
    }

    // Add mode: only reset when the modal opens — no pre-selected type.
    if (!justOpened) return;

    setAssetCode("");
    setCodeLocked(true);
    setName("");
    setType("");
    setCustomType("");
    setDebouncedCustomType("");
    setBrand("");
    setModel("");
    setSerialNumber("");
    setCondition("GOOD");
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setSpecValues({});
    setGenericSpecs("");
    setNotes("");
    resetWarrantyInvoice();
  }, [asset, open, typeOptions]);

  useEffect(() => {
    if (type !== "Other") {
      setDebouncedCustomType("");
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedCustomType(customType.trim());
    }, 350);
    return () => window.clearTimeout(timer);
  }, [customType, type]);

  const hasType = Boolean(type);
  const resolvedTypeName = !hasType
    ? ""
    : type === "Other"
      ? debouncedCustomType || "Other"
      : type;
  const submitType = type === "Other" ? customType.trim() : type;
  const specProfile = hasType
    ? assetSpecProfileForType(type === "Other" ? customType.trim() || "Other" : type)
    : { kind: "none" as const };

  const nextCodeQuery = useNextAssetCode(scope, resolvedTypeName === "Other" ? null : resolvedTypeName || null, {
    enabled:
      open &&
      !isEdit &&
      hasType &&
      Boolean(resolvedTypeName) &&
      resolvedTypeName !== "Other",
  });

  useEffect(() => {
    if (isEdit || !codeLocked) return;
    if (!hasType || resolvedTypeName === "Other") {
      setAssetCode("");
      return;
    }
    if (nextCodeQuery.data?.assetCode) {
      setAssetCode(nextCodeQuery.data.assetCode);
    }
  }, [codeLocked, hasType, isEdit, nextCodeQuery.data?.assetCode, resolvedTypeName]);

  const pending = createAsset.isPending || updateAsset.isPending;

  const buildSpecifications = () => {
    if (!hasType || specProfile.kind === "none") return {};
    if (specProfile.kind === "generic") {
      return genericSpecs.trim() ? { details: genericSpecs.trim() } : {};
    }
    const specifications: Record<string, string> = {};
    for (const item of specProfile.fields) {
      const value = (specValues[item.key] ?? "").trim();
      if (value) specifications[item.key] = value;
    }
    return specifications;
  };

  const submit = async () => {
    if (!hasType || !submitType) {
      toast.error("Please select an asset type");
      return;
    }
    if (!assetCode.trim() || !name.trim() || !brand.trim() || !model.trim() || !serialNumber.trim()) {
      toast.error("Please complete the required asset fields");
      return;
    }
    if (!purchaseDate) {
      toast.error("Please add a purchase date");
      return;
    }
    if (hasManufacturerWarranty) {
      if (!warrantyStartDate || !warrantyEndDate) {
        toast.error("Warranty start and end dates are required");
        return;
      }
      if (warrantyEndDate < warrantyStartDate) {
        toast.error("Warranty end date must be on or after the start date");
        return;
      }
    }

    const warrantyInvoice = {
      hasManufacturerWarranty,
      warrantyStartDate: hasManufacturerWarranty ? warrantyStartDate : null,
      warrantyEndDate: hasManufacturerWarranty ? warrantyEndDate : null,
      warrantyVendor: hasManufacturerWarranty
        ? warrantyVendor.trim() || null
        : null,
      warrantyNotes: hasManufacturerWarranty
        ? warrantyNotes.trim() || null
        : null,
      invoiceNumber: invoiceNumber.trim() || null,
      invoiceVendor: invoiceVendor.trim() || null,
      invoicePhysicalLocation: invoicePhysicalLocation.trim() || null,
    };

    try {
      if (asset) {
        await updateAsset.mutateAsync({
          id: asset.id,
          name: name.trim(),
          type: submitType,
          brand: brand.trim(),
          model: model.trim(),
          serialNumber: serialNumber.trim(),
          specifications: buildSpecifications(),
          condition,
          purchaseDate,
          notes: notes.trim() || undefined,
          ...warrantyInvoice,
          actorUserId,
          actorRole,
        });
      } else {
        await createAsset.mutateAsync({
          assetCode: assetCode.trim(),
          name: name.trim(),
          category: scope,
          type: submitType,
          brand: brand.trim(),
          model: model.trim(),
          serialNumber: serialNumber.trim(),
          specifications: buildSpecifications(),
          condition,
          purchaseDate,
          notes: notes.trim() || undefined,
          ...warrantyInvoice,
          actorUserId,
          actorRole,
        });
      }
      onClose();
    } catch {
      // toast handled by mutation
    }
  };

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
            aria-labelledby="asset-form-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl"
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0 flex-1">
                <h2 id="asset-form-title" className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {asset ? `Edit ${noun} asset` : `Add ${noun} asset`}
                </h2>
                <p className="font-sans text-xs text-slate-500">
                  {scope === "IT"
                    ? "Digital Infrastructure register only. Furniture and facilities stay with Admin & Logistics."
                    : "Admin & Logistics register only. IT hardware stays with Digital Infrastructure."}
                </p>
              </div>
              <button type="button" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>
            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Type</span>
                <select
                  value={type}
                  onChange={(event) => {
                    const nextType = event.target.value;
                    setType(nextType);
                    setSpecValues({});
                    setGenericSpecs("");
                    if (nextType !== "Other") {
                      setCustomType("");
                      setDebouncedCustomType("");
                    }
                    if (!isEdit) {
                      setCodeLocked(true);
                      setAssetCode("");
                    }
                  }}
                  className={`${field} ${!hasType ? "text-slate-500" : ""}`}
                >
                  <option value="" disabled>
                    Select type
                  </option>
                  {typeOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              {type === "Other" && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Custom type</span>
                  <input
                    value={customType}
                    onChange={(event) => {
                      setCustomType(event.target.value);
                      if (!isEdit) {
                        setCodeLocked(true);
                        setAssetCode("");
                      }
                    }}
                    placeholder="e.g. Webcam"
                    className={field}
                  />
                </label>
              )}
              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-xs font-medium">Asset code</span>
                <input
                  value={assetCode}
                  disabled={isEdit || !hasType}
                  readOnly={isEdit || codeLocked}
                  onChange={(event) => {
                    if (isEdit || !hasType) return;
                    setCodeLocked(false);
                    setAssetCode(event.target.value.toUpperCase());
                  }}
                  placeholder={
                    !hasType
                      ? "Select a type first"
                      : scope === "IT"
                        ? `${assetCategoryCodePrefix(scope)}-LAP-003`
                        : `${assetCategoryCodePrefix(scope)}-DSK-002`
                  }
                  className={`${field} font-mono ${isEdit || codeLocked || !hasType ? "bg-muted/60 text-slate-700 dark:text-slate-200" : ""} disabled:cursor-not-allowed disabled:opacity-80`}
                />
                <span className="block font-sans text-[11px] text-slate-500">
                  {isEdit
                    ? "Asset code cannot be changed."
                    : !hasType
                      ? "Select a type to auto-generate the asset code."
                      : codeLocked
                        ? nextCodeQuery.isFetching
                          ? "Generating next code…"
                          : `Auto-generated as ${assetCategoryCodePrefix(scope)}-<SHORT>-<number>. Edit only if you need an exception.`
                        : "Manual override — make sure this code is unique."}
                </span>
                {!isEdit && hasType && !codeLocked && (
                  <button
                    type="button"
                    onClick={() => {
                      setCodeLocked(true);
                      if (nextCodeQuery.data?.assetCode) setAssetCode(nextCodeQuery.data.assetCode);
                      else void nextCodeQuery.refetch();
                    }}
                    className="mt-1 text-[11px] font-medium text-steel hover:underline dark:text-primary"
                  >
                    Reset to auto-generated code
                  </button>
                )}
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Name</span>
                <input value={name} onChange={(event) => setName(event.target.value)} placeholder={scope === "IT" ? "Dell Latitude 5540" : "Godrej Executive Desk"} className={field} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Brand</span>
                <input value={brand} onChange={(event) => setBrand(event.target.value)} className={field} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Model</span>
                <input value={model} onChange={(event) => setModel(event.target.value)} className={field} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Serial number</span>
                <input value={serialNumber} onChange={(event) => setSerialNumber(event.target.value)} className={field} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Condition</span>
                <select value={condition} onChange={(event) => setCondition(event.target.value as AssetCondition)} className={field}>
                  {ASSET_CONDITIONS.map((option) => (
                    <option key={option} value={option}>
                      {ASSET_CONDITION_LABELS[option]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Purchase date</span>
                <DatePicker value={purchaseDate} onChange={setPurchaseDate} className={field} />
              </label>

              {hasType &&
                specProfile.kind === "fields" &&
                specProfile.fields.map((item) => (
                  <label key={item.key} className="block space-y-1.5">
                    <span className="text-xs font-medium">{item.label}</span>
                    <input
                      value={specValues[item.key] ?? ""}
                      onChange={(event) =>
                        setSpecValues((current) => ({ ...current, [item.key]: event.target.value }))
                      }
                      placeholder={item.placeholder}
                      className={field}
                    />
                  </label>
                ))}

              {hasType && specProfile.kind === "generic" && (
                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-medium">{specProfile.label ?? "Specifications"}</span>
                  <textarea
                    rows={3}
                    value={genericSpecs}
                    onChange={(event) => setGenericSpecs(event.target.value)}
                    placeholder={specProfile.placeholder}
                    className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
              )}

              <div className="sm:col-span-2 space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-border dark:bg-muted/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Manufacturer warranty
                    </p>
                    <p className="font-sans text-[11px] text-slate-500">
                      Optional vendor coverage for this asset.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 font-sans text-xs text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={hasManufacturerWarranty}
                      onChange={(event) => setHasManufacturerWarranty(event.target.checked)}
                      className="size-4 rounded border-input"
                    />
                    Has warranty
                  </label>
                </div>
                {hasManufacturerWarranty && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium">Start date</span>
                      <DatePicker
                        value={warrantyStartDate}
                        onChange={setWarrantyStartDate}
                        className={field}
                      />
                    </label>
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium">End date</span>
                      <DatePicker
                        value={warrantyEndDate}
                        onChange={setWarrantyEndDate}
                        className={field}
                      />
                    </label>
                    <label className="block space-y-1.5 sm:col-span-2">
                      <span className="text-xs font-medium">Vendor</span>
                      <input
                        value={warrantyVendor}
                        onChange={(event) => setWarrantyVendor(event.target.value)}
                        placeholder="e.g. Dell ProSupport"
                        className={field}
                      />
                    </label>
                    <label className="block space-y-1.5 sm:col-span-2">
                      <span className="text-xs font-medium">Warranty notes</span>
                      <textarea
                        rows={2}
                        value={warrantyNotes}
                        onChange={(event) => setWarrantyNotes(event.target.value)}
                        className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="sm:col-span-2 space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-border dark:bg-muted/20">
                <div>
                  <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Invoice details
                  </p>
                  <p className="font-sans text-[11px] text-slate-500">
                    Purchase invoice reference and where the paper copy is kept.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium">Invoice number</span>
                    <input
                      value={invoiceNumber}
                      onChange={(event) => setInvoiceNumber(event.target.value)}
                      className={field}
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium">Invoice vendor</span>
                    <input
                      value={invoiceVendor}
                      onChange={(event) => setInvoiceVendor(event.target.value)}
                      className={field}
                    />
                  </label>
                  <label className="block space-y-1.5 sm:col-span-2">
                    <span className="text-xs font-medium">Physical location</span>
                    <input
                      value={invoicePhysicalLocation}
                      onChange={(event) => setInvoicePhysicalLocation(event.target.value)}
                      placeholder="e.g. Admin filing cabinet B2"
                      className={field}
                    />
                  </label>
                </div>
              </div>

              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-xs font-medium">Notes</span>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              </div>
            </div>
            <div className="flex shrink-0 flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700 sm:flex-row sm:justify-end sm:gap-2 sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
              <button type="button" onClick={onClose} className="btn-outline h-9 rounded-lg px-4 text-sm cursor-pointer">
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={pending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {pending ? "Saving…" : asset ? "Save changes" : "Add asset"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
