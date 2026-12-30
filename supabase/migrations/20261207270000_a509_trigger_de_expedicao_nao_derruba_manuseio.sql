-- ============================================================================
-- A.5.9 (parte que faltava) — a criação automática de expedição podia derrubar
-- o registro do manuseio.
--
-- `on_packaging_ready_create_shipment` (`20260723142509:3-30`) só tinha o guard
-- `EXISTS (SELECT 1 FROM shipments WHERE job_id = ...)`. Isso resolve o caso
-- sequencial, mas não o concorrente: dois manuseios da mesma OS marcados como
-- `ready_to_ship` em transações simultâneas passam os dois pelo EXISTS (nenhum
-- vê o INSERT do outro) e o segundo INSERT bate na unique
-- `shipments_job_id_ativa_key` (criada na `20261204050200_f106_shipments_dominio.sql:66-68`)
-- com `23505`. Como o trigger é part of da transação do manuseio, o erro sobe e
-- o UPDATE de `packaging_tasks` falha inteiro — o operador perde o registro.
--
-- A unique já é a garantia de correção (uma expedição ativa por OS). O que falta
-- é a consequência: perder a corrida NÃO é erro, é "alguém já criou". Aqui o
-- `23505` dessa unique vira um NOTICE e o fluxo do manuseio segue normalmente.
--
-- Só a unique de shipment é silenciada; qualquer outra violação de integridade
-- continua estourando.
--
-- Idempotente: `CREATE OR REPLACE`.
-- Rollback: reaplicar `20260723142509_987d6370-2afd-44a6-b2d8-973a82d92a01.sql`.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.on_packaging_ready_create_shipment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_exists BOOLEAN;
  v_client TEXT;
BEGIN
  IF (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'ready_to_ship') THEN
    -- Evitar duplicidade no caso comum: só cria se o job ainda não tem shipment.
    SELECT EXISTS(SELECT 1 FROM public.shipments WHERE job_id = NEW.job_id) INTO v_exists;
    IF NOT v_exists THEN
      SELECT client INTO v_client FROM public.jobs WHERE id = NEW.job_id;
      BEGIN
        INSERT INTO public.shipments (job_id, status, destination, notes)
        VALUES (
          NEW.job_id,
          'pending',
          v_client,
          'Criado automaticamente após conclusão do manuseio e embalagem'
        );
      EXCEPTION WHEN unique_violation THEN
        -- Outra transação criou a expedição entre o EXISTS e o INSERT. A OS já
        -- está coberta; o manuseio não pode ser perdido por causa disso.
        IF NOT EXISTS (
          SELECT 1 FROM public.shipments
           WHERE job_id = NEW.job_id AND status <> 'cancelled'
        ) THEN
          RAISE;
        END IF;
        RAISE NOTICE 'expedicao da OS % ja existia (corrida resolvida)', NEW.job_id;
      END;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Verificacao: SELECT prosrc FROM pg_proc WHERE proname = 'on_packaging_ready_create_shipment';
