/** IntriHub as written on its GST certificate (issued 29 October 2026). Printed on every bill. */
export const COMPANY = {
  name: "IntriHub Private Limited",
  gstin: "29AAJCI2112H1ZQ",
  address: "2858/4, Ground Floor, Mico Layout, near Government High School, Begur Hubli, Bengaluru, Karnataka - 560076",
};

/** Sample numbers older settings and app versions may still hold; they are never a real GST number. */
const SAMPLES = ["29AABCT1234F1Z8", "29AAAAA0000A1Z5"];
export const companyGstin = (saved?: string | null) => (saved?.trim() && !SAMPLES.includes(saved.trim()) ? saved.trim() : COMPANY.gstin);
