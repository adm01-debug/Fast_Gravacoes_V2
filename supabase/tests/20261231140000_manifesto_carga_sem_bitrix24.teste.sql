-- Prova do manifesto de carga sem Bitrix24 (20261231140000).
-- Roda em banco descartavel, com a estrutura real. Nao fica em supabase/migrations.
-- Cada caso levanta excecao se a regra quebrar: teste que passa sem conferir e pior que teste nenhum.
DO $$
DECLARE
  v_job_sem_envio uuid;
  v_job_cancelado uuid;
  v_job_dois uuid;
  v_task uuid;
  v_task_cancelada uuid;
  v_task_dois uuid;
  v_endereco text;
  v_tecnica text;
BEGIN
  -- technique_id e obrigatoria em jobs e a tabela nasce sem tecnica: cria uma so para o teste.
  v_tecnica := gen_random_uuid()::text;
  INSERT INTO public.techniques (id, name, short_name) VALUES (v_tecnica, 'Teste manifesto', 'MANIF');

  -- OS sem nenhuma expedicao: endereco tem de vir vazio, nunca 'Consultar Bitrix24'.
  INSERT INTO public.jobs (order_number, client, product, quantity, technique_id)
  VALUES ('TESTE-MANIF-1', 'Cliente Teste', 'Produto Teste', 1, v_tecnica)
  RETURNING id INTO v_job_sem_envio;

  INSERT INTO public.packaging_tasks (job_id) VALUES (v_job_sem_envio) RETURNING id INTO v_task;

  SELECT shipping_address INTO v_endereco FROM public.get_packaging_manifest(ARRAY[v_task]);
  IF v_endereco IS NULL OR v_endereco <> '' THEN
    RAISE EXCEPTION 'OS sem envio deveria devolver vazio, devolveu %', v_endereco;
  END IF;

  -- Expedicao cancelada nao conta: continua vazio.
  INSERT INTO public.jobs (order_number, client, product, quantity, technique_id)
  VALUES ('TESTE-MANIF-2', 'Cliente Teste', 'Produto Teste', 1, v_tecnica)
  RETURNING id INTO v_job_cancelado;
  INSERT INTO public.packaging_tasks (job_id) VALUES (v_job_cancelado) RETURNING id INTO v_task_cancelada;
  INSERT INTO public.shipments (job_id, status, destination)
  VALUES (v_job_cancelado, 'cancelled', 'Rua Cancelada, 100');

  SELECT shipping_address INTO v_endereco FROM public.get_packaging_manifest(ARRAY[v_task_cancelada]);
  IF v_endereco <> '' THEN
    RAISE EXCEPTION 'expedicao cancelada nao deveria preencher o endereco, devolveu %', v_endereco;
  END IF;

  -- So uma expedicao ativa por OS (indice unico): a antiga cancelada nao pode ganhar da ativa.
  INSERT INTO public.jobs (order_number, client, product, quantity, technique_id)
  VALUES ('TESTE-MANIF-3', 'Cliente Teste', 'Produto Teste', 1, v_tecnica)
  RETURNING id INTO v_job_dois;
  INSERT INTO public.packaging_tasks (job_id) VALUES (v_job_dois) RETURNING id INTO v_task_dois;
  INSERT INTO public.shipments (job_id, status, destination, created_at)
  VALUES (v_job_dois, 'cancelled', 'Rua Antiga, 1', now() - interval '2 days');
  INSERT INTO public.shipments (job_id, status, destination, created_at)
  VALUES (v_job_dois, 'in_transit', '  Rua Nova, 2  ', now() - interval '1 hour');

  SELECT shipping_address INTO v_endereco FROM public.get_packaging_manifest(ARRAY[v_task_dois]);
  IF v_endereco <> 'Rua Nova, 2' THEN
    RAISE EXCEPTION 'deveria usar a expedicao ativa mais recente sem espacos, devolveu [%]', v_endereco;
  END IF;

  RAISE NOTICE 'OK: 3 casos do manifesto de carga conferidos';

  DELETE FROM public.shipments WHERE job_id IN (v_job_sem_envio, v_job_cancelado, v_job_dois);
  DELETE FROM public.packaging_tasks WHERE job_id IN (v_job_sem_envio, v_job_cancelado, v_job_dois);
  DELETE FROM public.jobs WHERE id IN (v_job_sem_envio, v_job_cancelado, v_job_dois);
  DELETE FROM public.techniques WHERE id = v_tecnica;
END $$;