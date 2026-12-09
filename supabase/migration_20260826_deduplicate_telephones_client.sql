-- Migration to deduplicate telephones_client by client_id and normalized phone number
WITH ranked_phones AS (
  SELECT 
    id,
    client_id,
    regexp_replace(numero, '[\s.-]', '', 'g') as norm_numero,
    ROW_NUMBER() OVER (
      PARTITION BY client_id, regexp_replace(numero, '[\s.-]', '', 'g')
      ORDER BY created_at ASC NULLS LAST, id ASC
    ) as rnk
  FROM public.telephones_client
)
DELETE FROM public.telephones_client
WHERE id IN (
  SELECT id FROM ranked_phones WHERE rnk > 1
);
