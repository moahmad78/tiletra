import { cookies } from "next/headers";
import { handleMobileCorsOptions, mobileApiResponse } from "@/lib/mobile-auth";

export const OPTIONS = async () => handleMobileCorsOptions();

/** The app keeps the login cookies too. They go with the login, so the next person on this phone starts clean. */
export async function POST() {
  const store = await cookies();
  for (const name of ["intrihub_admin_token", "intrihub_admin_session", "intrihub_vendor_token", "intrihub_cpo_token", "intrihub_cpo_workspace_session", "intrihub_help_session"]) store.delete(name);
  return mobileApiResponse({ success: true });
}
