-- Nombre definitivo de la tienda: «Vibecoder Store» (solo si no se ha cambiado a mano)
UPDATE "Setting"
SET "value" = jsonb_set("value"::jsonb, '{name}', '"Vibecoder Store"')::text
WHERE "key" = 'site' AND ("value"::jsonb ->> 'name') IN ('VibeStore', 'VibeCoder Store');
