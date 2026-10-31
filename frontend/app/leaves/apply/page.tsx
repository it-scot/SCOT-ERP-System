import { redirect } from "next/navigation";

export default function ApplyLeavePage() {
  redirect("/leaves?apply=1");
}
