"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { INTRIHUB_FAQS } from "@/lib/data/faqs";

const TOPICS = [["all", "All"], ["delivery", "Delivery"], ["orders", "Payment"], ["returns", "Returns"], ["bulk", "Bulk"], ["vendor", "Sellers"]] as const;

/** Common questions with a search box and topics. */
export default function Questions() {
  const [topic, setTopic] = useState("all");
  const [text, setText] = useState("");
  const q = text.trim().toLowerCase();
  const list = INTRIHUB_FAQS.filter((f) => (topic === "all" || f.categoryId === topic) && (!q || `${f.question} ${f.answer}`.toLowerCase().includes(q)));
  return (
    <>
      <label className="f-search f-wh"><Search className="f-i" /><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search questions" aria-label="Search questions" /></label>
      <div className="f-chips f-topics" role="radiogroup" aria-label="Topic">
        {TOPICS.map(([id, name]) => <button key={id} type="button" role="radio" className="f-chip" aria-checked={topic === id} onClick={() => setTopic(id)}>{name}</button>)}
      </div>
      {list.length ? (
        <div className="f-card f-fold">{list.map((f, i) => <details key={f.id} open={i === 0}><summary>{f.question}</summary><p>{f.answer}</p></details>)}</div>
      ) : <p className="f-mut">Nothing found. Try another word.</p>}
    </>
  );
}
