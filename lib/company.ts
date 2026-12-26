/** IntriHub as written on its GST certificate (issued 29 October 2026). Printed on every bill. */
export const COMPANY = {
  name: "IntriHub Private Limited",
  gstin: "29AAJCI2112H1ZQ",
  address: "2858/4, Ground Floor, Mico Layout, near Government High School, Begur Hubli, Bengaluru, Karnataka - 560076",
};

/** IntriHub's current account, from the bank's account opening form of 21 December 2026. Printed on every bill. */
export const BANK = {
  bank: "IDFC FIRST Bank",
  branch: "Hulimavu Branch, Bengaluru",
  accountName: "INTRIHUB PRIVATE LIMITED",
  accountNumber: "10321290281",
  /** Not on the form: from public IFSC lists for this branch, confirmed by the owner on 26 December 2026. */
  ifsc: "IDFB0081171",
};

/** Sample numbers older settings and app versions may still hold; they are never a real GST number. */
const SAMPLES = ["29AABCT1234F1Z8", "29AAAAA0000A1Z5"];
export const companyGstin = (saved?: string | null) => (saved?.trim() && !SAMPLES.includes(saved.trim()) ? saved.trim() : COMPANY.gstin);
