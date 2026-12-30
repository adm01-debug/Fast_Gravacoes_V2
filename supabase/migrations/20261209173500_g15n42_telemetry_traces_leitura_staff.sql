-- G15N42 (auditoria 2026-12-05) — médias de Web Vitals vazias no painel de telemetria.
--
-- O front já grava os Web Vitals em `telemetry_traces` (src/lib/webVitals.ts,
-- name 'web-vital:<METRICA>') e o painel /admin/telemetria os lê com o mesmo
-- filtro (AdminTelemetriaPage.tsx). A rota admite coordinator e manager (e o
-- admin entra pelo bypass do ProtectedRoute), mas a policy de leitura
-- "Apenas administradores veem traces" cita só `manager`: quem abre o painel
-- como admin ou coordinator recebe 0 linhas e vê "-" em LCP/INP/CLS.
--
-- Alinha a leitura ao público da rota (mesmo padrão de error_logs, g20).
-- Nenhuma permissão de escrita muda. Idempotente, forward-only.

DO $g15n42$
BEGIN
  IF to_regclass('public.telemetry_traces') IS NULL THEN
    RAISE NOTICE 'g15n42: public.telemetry_traces nao existe, pulando';
    RETURN;
  END IF;

  DROP POLICY IF EXISTS "Apenas administradores veem traces" ON public.telemetry_traces;
  CREATE POLICY "Apenas administradores veem traces"
    ON public.telemetry_traces
    FOR SELECT
    TO authenticated
    USING (
      app_private.has_role((SELECT auth.uid()), 'admin'::public.app_role)
      OR app_private.has_role((SELECT auth.uid()), 'coordinator'::public.app_role)
      OR app_private.has_role((SELECT auth.uid()), 'manager'::public.app_role)
    );
END;
$g15n42$;
