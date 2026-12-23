/**
 * Reads names, mobile numbers and emails from an .xlsx or .csv file, in the browser: the file itself
 * is never uploaded. Columns are found by what is in them, so any layout works.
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

function readXlsx(bytes: Uint8Array): string[][] {
  const files = unzipSync(bytes, { filter: (f) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(f.name) && f.originalSize < 80_000_000 });
  const xml = (name: string) => (files[name] ? new DOMParser().parseFromString(strFromU8(files[name]), "text/xml") : null);
  const all = (node: Document | Element, tag: string) => [...node.getElementsByTagNameNS("*", tag)];
  const textOf = (node: Element) => all(node, "t").filter((t) => t.parentElement?.localName !== "rPh").map((t) => t.textContent).join("");

  const book = xml("xl/workbook.xml");
  const relId = book && all(book, "sheet").find((s) => s.getAttribute("state") !== "hidden" && !/hidden/i.test(s.getAttribute("state") || ""))?.getAttribute("r:id");
  const rels = xml("xl/_rels/workbook.xml.rels");
  const target = rels && all(rels, "Relationship").find((r) => r.getAttribute("Id") === relId)?.getAttribute("Target");
  const sheet = xml(target ? (target.startsWith("/") ? target.slice(1) : `xl/${target}`) : "xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("no sheet");
  const strings = xml("xl/sharedStrings.xml");
  const shared = strings ? all(strings, "si").map(textOf) : [];

  return all(sheet, "row").map((row) => {
    const out: string[] = [];
    for (const c of all(row, "c")) {
      const letters = (c.getAttribute("r") || "").replace(/\d/g, "");
      const col = letters ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : out.length;
      const type = c.getAttribute("t");
      const v = all(c, "v")[0]?.textContent || "";
      out[col] = (type === "s" ? shared[Number(v)] || "" : type === "inlineStr" ? textOf(c) : v).trim();
    }
    return Array.from(out, (x) => x || "");
  });
}

export async function readContacts(file: File): Promise<{ contacts: SheetContact[]; wrong: number; repeated: number }> {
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
