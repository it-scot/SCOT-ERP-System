import { StatusPill } from "@/components/erp/StatusPill";
import {
  ASSET_CONDITION_LABELS,
  ASSET_STATUS_LABELS,
  procurementStatusLabel,
  REPAIR_STATUS_LABELS,
  type AssetCategory,
  type AssetCondition,
  type AssetStatus,
  type ProcurementStatus,
  type RepairStatus,
} from "@/lib/assets";

export function AssetStatusBadge({ status }: { status: AssetStatus }) {
  return <StatusPill status={ASSET_STATUS_LABELS[status]} />;
}

export function AssetConditionBadge({ condition }: { condition: AssetCondition }) {
  return <StatusPill status={ASSET_CONDITION_LABELS[condition]} />;
}

export function RepairStatusBadge({ status }: { status: RepairStatus }) {
  return <StatusPill status={REPAIR_STATUS_LABELS[status]} />;
}

export function ProcurementStatusBadge({
  status,
  category = "IT",
}: {
  status: ProcurementStatus;
  category?: AssetCategory;
}) {
  return <StatusPill status={procurementStatusLabel(status, category)} />;
}

export function ProcurementCategoryBadge({ category }: { category: AssetCategory }) {
  return <StatusPill status={category === "NON_IT" ? "Non-IT" : "IT"} />;
}
