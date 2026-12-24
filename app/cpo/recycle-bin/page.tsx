import { redirect } from "next/navigation";

export default function CpoRecycleBinPage() {
  redirect("/cpo/catalog?show=recycle_bin");
}
