-- Four area pages carried a phone number that is not ours. Put the IntriHub number there.
UPDATE "SeoPage"
SET "introContent" = replace("introContent", '92649 20211', '70901 20211'),
    "faqItems" = replace("faqItems"::text, '92649 20211', '70901 20211')::jsonb
WHERE "introContent" LIKE '%92649 20211%' OR "faqItems"::text LIKE '%92649 20211%';
