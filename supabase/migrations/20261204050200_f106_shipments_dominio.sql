-- Etapa 106 — BD-17: `shipments` não tinha unicidade por OS nem domínio de
-- `status`, enquanto o gatilho `on_packaging_ready_create_shipment` cria a
-- expedição sozinho. Sem a restrição, uma reexecução do gatilho (ou dois cliques
-- na tela de logística) gerava duas expedições para o mesmo pedido.
--
-- Domínio de status levantado no código (`useLogistics.ts:19`, `LogisticsPage`):
--   pending, in_transit, delivered, returned, cancelled.
--
-- Unicidade PARCIAL (`WHERE status <> 'cancelled'`), não total: reenvio é
-- operação real — a expedição cancelada é histórico e uma nova precisa poder
-- nascer para a mesma OS. Total bloquearia o reenvio.
--
-- Mesma guarda de dado legado da etapa 105: CHECK entra como NOT VALID quando já
-- existir duplicata/status fora do domínio, e a migration avisa em vez de falhar.
-- Índice único parcial só é criado se não houver duplicata ativa; senão avisa
-- quais OS estão duplicadas para decisão manual.

DO $$
DECLARE
  v_fora text;
  v_dups text;
BEGIN
  IF to_regclass('public.shipments') IS NULL THEN
    RAISE NOTICE 'etapa 106: shipments ausente — nada a fazer';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.shipments'::regclass
       AND conname = 'shipments_status_check'
  ) THEN
    SELECT string_agg(DISTINCT quote_literal(s.status), ', ')
      INTO v_fora
      FROM public.shipments s
     WHERE s.status NOT IN ('pending', 'in_transit', 'delivered', 'returned', 'cancelled');

    ALTER TABLE public.shipments
      ADD CONSTRAINT shipments_status_check
      CHECK (status IN ('pending', 'in_transit', 'delivered', 'returned', 'cancelled')) NOT VALID;

    IF v_fora IS NOT NULL THEN
      RAISE WARNING 'etapa 106: status legados fora do dominio ficaram sem validação: %', v_fora;
    ELSE
      ALTER TABLE public.shipments VALIDATE CONSTRAINT shipments_status_check;
      RAISE NOTICE 'etapa 106: CHECK de status validado para todas as linhas';
    END IF;
  ELSE
    RAISE NOTICE 'etapa 106: CHECK de status ja existe';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class
     WHERE relname = 'shipments_job_id_ativa_key'
       AND relnamespace = 'public'::regnamespace
  ) THEN
    SELECT string_agg(job_id::text, ', ')
      INTO v_dups
      FROM (
        SELECT job_id FROM public.shipments
         WHERE status <> 'cancelled'
         GROUP BY job_id HAVING count(*) > 1
      ) d;

    IF v_dups IS NULL THEN
      CREATE UNIQUE INDEX shipments_job_id_ativa_key
        ON public.shipments (job_id)
        WHERE status <> 'cancelled';
      RAISE NOTICE 'etapa 106: indice unico parcial criado (uma expedicao ativa por OS)';
    ELSE
      RAISE WARNING 'etapa 106: OS com mais de uma expedicao ativa — indice unico NAO criado: %', v_dups;
    END IF;
  ELSE
    RAISE NOTICE 'etapa 106: indice unico parcial ja existe';
  END IF;
END $$;