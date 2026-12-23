import { redirect } from "next/navigation";

/** Old address of the checkout. */
export default function OldCheckout() {
  redirect("/checkout");
}
