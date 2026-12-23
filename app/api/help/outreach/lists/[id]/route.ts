import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireHelpdeskApi } from "@/lib/api-guard";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  await prisma.outreachList.deleteMany({ where: { id: (await params).id } });
  return NextResponse.json({ success: true });
}
