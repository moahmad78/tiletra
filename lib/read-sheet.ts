/**
 * Reads names, mobile numbers and emails from an .xlsx or .csv file. The web page reads it in the browser;
 * the app sends it to /api/help/outreach/lists/read, which does not keep it. Columns are found by what is in them, so any layout works.
 */
import { strFromU8, unzipSync } from "fflate";

export type SheetContact = { name: string; phone: string; email: string };

const mobile = (raw: string): string => {
  for (const part of raw.split(/[,/;|\n]/)) {
    // Excel may store a number as 9.19876543210E11.
    const text = /^\s*\d(\.\d+)?e\+?\d+\s*$/i.test(part) ? Number(part).toFixed(0) : part.replace(/\.0+$/, "");
    const d = text.replace(/\D/g, "").replace(/^0+/, "");
    if (/^(91)?[6-9]\d{9}$/.test(d)) return d.length === 10 ? `91${d}` : d;
  }
  return "";
};
const mail = (raw: string) => raw.match(/[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+/)?.[0].toLowerCase() || "";

function readCsv(text: string): string[][] {
  const first = text.slice(0, text.indexOf("\n") + 1 || undefined);
  const sep = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') cell += text[i++];
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === sep || ch === "\n") {
      rows[rows.length - 1].push(cell.trim());
      cell = "";
      if (ch === "\n") rows.push([]);
    } else if (ch !== "\r") cell += ch;
  }
  rows[rows.length - 1].push(cell.trim());
  return rows;
}

type Tag = { attr: (name: string) => string | undefined; inner: string };
const plain = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, x) => x.replace(/&/g, "&amp;")).replace(/&(#x?[\da-f]+|lt|gt|quot|apos|amp);/gi, (all, e: string) => {
    if (e[0] !== "#") return ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" } as Record<string, string>)[e.toLowerCase()] ?? all;
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });
/** Every <tag> in Excel's own simple XML (these tags are never inside themselves). Works without a browser. */
function tags(xml: string, name: string): Tag[] {
  const re = new RegExp(`<(?:\\w+:)?${name}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}\\s*>)`, "g");
  return Array.from(xml.matchAll(re), (m) => ({
    inner: m[2] || "",
    attr: (a) => {
      const v = (m[1] || "").match(new RegExp(`\\s${a}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));
      return v ? plain(v[1] ?? v[2] ?? "") : undefined;
    },
  }));
}

function readXlsx(bytes: Uint8Array): string[][] {
  const files = unzipSync(bytes, { filter: (f) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(f.name) && f.originalSize < 80_000_000 });
  const xml = (name: string) => (files[name] ? strFromU8(files[name]) : "");
  // rPh holds how a Japanese word is read, not what the cell says.
  const textOf = (inner: string) => tags(inner.replace(/<(\w+:)?rPh\b[\s\S]*?<\/(\w+:)?rPh>/g, ""), "t").map((t) => plain(t.inner)).join("");

  const relId = tags(xml("xl/workbook.xml"), "sheet").find((s) => !/hidden/i.test(s.attr("state") || ""))?.attr("r:id");
  const target = tags(xml("xl/_rels/workbook.xml.rels"), "Relationship").find((r) => r.attr("Id") === relId)?.attr("Target");
  const sheet = xml(target ? (target.startsWith("/") ? target.slice(1) : `xl/${target}`) : "xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("no sheet");
  const shared = tags(xml("xl/sharedStrings.xml"), "si").map((si) => textOf(si.inner));

  return tags(sheet, "row").map((row) => {
    const out: string[] = [];
    for (const c of tags(row.inner, "c")) {
      const letters = (c.attr("r") || "").replace(/\d/g, "");
      const col = letters ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : out.length;
      const type = c.attr("t");
      const v = plain(tags(c.inner, "v")[0]?.inner || "");
      out[col] = (type === "s" ? shared[Number(v)] || "" : type === "inlineStr" ? textOf(c.inner) : v).trim();
    }
    return Array.from(out, (x) => x || "");
  });
}

export async function readContacts(file: Blob): Promise<{ contacts: SheetContact[]; wrong: number; repeated: number }> {
  if (file.size > 8_000_000) throw new Error("This file is too big. Keep it under 8 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let rows: string[][];
  try {
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) rows = readXlsx(bytes);
    else if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error("old");
    else rows = readCsv(new TextDecoder().decode(bytes));
  } catch {
    throw new Error("Could not read this file. Save it as .xlsx or .csv and try again.");
  }
  rows = rows.filter((r) => r.some(Boolean));
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
  const columns = Array.from({ length: width }, (_, i) => i);
  const score = (test: (s: string) => unknown) => columns.map((i) => rows.reduce((n, r) => n + (test(r[i] || "") ? 1 : 0), 0));
  const best = (scores: number[]) => (Math.max(0, ...scores) ? scores.indexOf(Math.max(...scores)) : -1);

  const phoneCol = best(score(mobile));
  const emailCol = best(score(mail));
  if (phoneCol < 0 && emailCol < 0) throw new Error("No mobile number or email found in this file.");
  const header = rows[0].some((c) => mobile(c) || mail(c)) ? null : rows[0];
  const free = columns.filter((i) => i !== phoneCol && i !== emailCol);
  let nameCol = header ? free.find((i) => /name|naam|customer|vendor|shop|firm|company|business/i.test(header[i] || "")) ?? -1 : -1;
  if (nameCol < 0) nameCol = free[best(free.map((i) => rows.reduce((n, r) => n + (/^\p{L}[\p{L}\p{M} .&'-]+$/u.test(r[i] || "") ? 1 : 0), 0)))] ?? -1;

  const seen = new Set<string>();
  const contacts: SheetContact[] = [];
  let wrong = 0;
  let repeated = 0;
  for (const r of header ? rows.slice(1) : rows) {
    const phone = mobile(r[phoneCol] || "");
    const email = mail(r[emailCol] || "");
    const key = phone || email;
    if (!key) wrong++;
    else if (seen.has(key)) repeated++;
    else {
      seen.add(key);
      contacts.push({ name: r[nameCol] || "", phone, email });
    }
  }
  return { contacts, wrong, repeated };
}
