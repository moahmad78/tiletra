import { unsubscribe } from "@/lib/outreach";

export const dynamic = "force-dynamic";

const page = (inner: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>IntriHub emails</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f7fc;color:#0b2447;font:18px/1.5 Arial,Helvetica,sans-serif"><main style="max-width:360px;padding:24px;text-align:center">${inner}</main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "referrer-policy": "no-referrer" } }
  );

/** Only a button here: mail scanners open links, and that alone must not unsubscribe anyone. */
export async function GET() {
  return page(`<h1 style="font-size:28px">Stop IntriHub offers?</h1><p>You will still get emails about your orders.</p>
<form method="post"><button style="height:56px;padding:0 32px;border:0;border-radius:16px;background:#08264f;color:#fff;font:bold 18px Arial;cursor:pointer">Unsubscribe</button></form>`);
}

export async function POST(req: Request) {
  const ok = await unsubscribe(new URL(req.url).searchParams.get("t") || "").catch(() => false);
  return ok ? page(`<h1 style="font-size:28px">Done</h1><p>No more offers by email.</p>`) : page(`<h1 style="font-size:28px">This link does not work</h1><p>Write to support@intrihub.com and we will remove you.</p>`, 400);
}
