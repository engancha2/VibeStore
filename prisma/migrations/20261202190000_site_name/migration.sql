-- El nombre de la tienda pasó a ser «VibeCoder Store»: actualiza el que se guardó en el setup inicial
-- (solo si sigue siendo el antiguo, para no pisar un nombre elegido a mano)
UPDATE "Setting"
SET "value" = jsonb_set("value"::jsonb, '{name}', '"VibeCoder Store"')::text
WHERE "key" = 'site' AND ("value"::jsonb ->> 'name') = 'VibeStore';
