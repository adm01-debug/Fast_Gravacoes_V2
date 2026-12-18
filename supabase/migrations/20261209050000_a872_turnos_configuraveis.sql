-- A.8.72: os limites dos turnos (06/14/22) estavam fixos no código, em dois
-- lugares. Passam a ser configuração de negócio editável em Configurações,
-- preservando o comportamento atual como valor inicial.
BEGIN;

INSERT INTO public.business_config (key, value, description)
VALUES (
  'shift_schedule',
  '{
    "morning":   {"start": 6,  "end": 14, "label": "Manhã"},
    "afternoon": {"start": 14, "end": 22, "label": "Tarde"},
    "night":     {"start": 22, "end": 6,  "label": "Noite"}
  }'::jsonb,
  'Horários dos três turnos de produção (passagem de turno e OEE).'
)
ON CONFLICT (key) DO NOTHING;

COMMIT;
