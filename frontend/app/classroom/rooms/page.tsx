import { redirect } from "next/navigation";

export default function ClassroomRoomsRedirectPage() {
  redirect("/classroom?tab=rooms");
}
