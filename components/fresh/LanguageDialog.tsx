"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Globe, Search } from "lucide-react";
import { useLanguage } from "@/components/translate/LanguageProvider";
import { cn } from "@/lib/utils";
import { Sheet } from "@/components/fresh/parts";

export default function LanguageDialog({ look }: { look: "shop" | "footer" | "row" | "hub" }) {
  const { currentLang, currentLanguageInfo, languages, setLanguage, restoreOriginal } = useLanguage();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const name = currentLanguageInfo.nativeName || "English";

  const list = useMemo(() => {
    const q = text.trim().toLowerCase();
    const hit = languages.filter((l) => !q || [l.name, l.nativeName, l.code].some((x) => x.toLowerCase().includes(q)));
    return [...hit.filter((l) => l.isPinned), ...hit.filter((l) => !l.isPinned)];
  }, [languages, text]);

  const pick = (code: string) => {
    setOpen(false);
    if (code === currentLang) return;
    void (code === "en" ? restoreOriginal() : setLanguage(code));
  };

  return (
    <>
      <button
        type="button"
        className={cn("notranslate", look === "shop" && "f-d", look === "hub" && "f-hr")}
        translate="no"
        aria-label={`Language: ${name}`}
        onClick={() => { setText(""); setOpen(true); }}
      >
        <Globe className="f-i" />
        {look === "footer" && <b>{name}</b>}
        {look === "row" && "Language"}
        {look === "hub" && <><span className="f-g"><b>Language</b><small>{name}</small></span><ChevronRight className="f-i" /></>}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Language" className="notranslate">
        <h1 className="f-t">Language</h1>
        <label className="f-search">
          <Search className="f-i" />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Find a language" aria-label="Find a language" />
        </label>
        <div className="f-opts f-langs" role="radiogroup" aria-label="Language">
          {list.map((l) => (
            <button key={l.code} type="button" className="f-opt" role="radio" aria-checked={l.code === currentLang} onClick={() => pick(l.code)}>
              <i /><b lang={l.code}>{l.nativeName}</b>
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}
