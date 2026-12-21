import Link from "next/link";
import type { KeywordLandingContent } from "@/lib/seo-keyword-content";

function formatUpdated(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Visible H1 + answer-first intro, shown at the top of a keyword landing page. */
export function KeywordLandingIntro({ content }: { content: KeywordLandingContent }) {
  return (
    <section className="bg-white border-b border-neutral-200">
      <div className="max-w-7xl mx-auto px-4 py-5 md:py-7">
        <h1 className="text-xl md:text-3xl font-bold text-[#052a51] leading-tight">{content.h1}</h1>
        <p className="mt-3 text-sm md:text-base text-neutral-700 max-w-4xl">{content.answer}</p>
        <p className="mt-2 text-sm md:text-base text-neutral-600 max-w-4xl" lang="hi-Latn">
          {content.hinglish}
        </p>
        <nav aria-label="Shop categories" className="mt-4 flex flex-wrap gap-2">
          {content.shopLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-xs md:text-sm px-3 py-1.5 rounded-full border border-[#052a51]/20 text-[#052a51] hover:bg-[#052a51] hover:text-white transition-colors"
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </section>
  );
}

/** Table, FAQs and related links, shown below the product catalog. */
export function KeywordLandingDetails({ content }: { content: KeywordLandingContent }) {
  return (
    <section className="bg-white border-t border-neutral-200">
      <div className="max-w-5xl mx-auto px-4 py-8 md:py-10 space-y-8">
        {content.table && (
          <div>
            <h2 className="text-lg md:text-2xl font-bold text-[#052a51]">{content.table.caption}</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm border border-neutral-200">
                <thead className="bg-neutral-50">
                  <tr>
                    {content.table.headers.map((h, i) => (
                      <th key={i} scope="col" className="text-left p-2 border-b border-neutral-200 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {content.table.rows.map((row, r) => (
                    <tr key={r} className="border-b border-neutral-100 align-top">
                      {row.map((cell, c) =>
                        c === 0 ? (
                          <th key={c} scope="row" className="text-left p-2 font-medium">
                            {cell}
                          </th>
                        ) : (
                          <td key={c} className="p-2 text-neutral-700">
                            {cell}
                          </td>
                        )
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div>
          <h2 className="text-lg md:text-2xl font-bold text-[#052a51]">Aksar poochhe jaane wale sawaal (FAQ)</h2>
          <div className="mt-3 divide-y divide-neutral-200 border border-neutral-200 rounded-lg">
            {content.faqs.map((f) => (
              <details key={f.q} className="p-3 group" open>
                <summary className="font-semibold cursor-pointer text-neutral-900">{f.q}</summary>
                <p className="mt-2 text-sm text-neutral-700">{f.a}</p>
              </details>
            ))}
          </div>
        </div>

        <div>
          <h2 className="text-lg md:text-2xl font-bold text-[#052a51]">Aage padhein</h2>
          <ul className="mt-3 grid sm:grid-cols-2 gap-2 text-sm">
            {content.related.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-[#052a51] underline underline-offset-2 hover:no-underline">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-neutral-500">
          Last updated: <time dateTime={content.updated}>{formatUpdated(content.updated)}</time>
        </p>
      </div>
    </section>
  );
}
