import { NextResponse } from "next/server";
import { requireHelpdeskApi } from "@/lib/api-guard";
import { readContacts } from "@/lib/read-sheet";

export const dynamic = "force-dynamic";

/** Reads an Excel or CSV file for the app (a browser does this itself). The file is not kept. */
export async function POST(req: Request) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  try {
    const file = (await req.formData()).get("file");
    if (!(file instanceof Blob)) return NextResponse.json({ success: false, error: "Choose a file." }, { status: 400 });
    return NextResponse.json({ success: true, ...(await readContacts(file)) });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || "Could not read this file." }, { status: 400 });
  }
}
