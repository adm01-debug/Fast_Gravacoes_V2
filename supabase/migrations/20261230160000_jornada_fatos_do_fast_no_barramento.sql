-- Jornada do pedido (P31, P32, P33): liga os fatos do Fast ao barramento de eventos.
--
-- POR QUE: em 2026-12-30 medi a producao. O barramento do kit `promo-tarefas`
-- esta instalado inteiro (`outbox`, `outbox_entregas`, `evento_destinos`,
-- `eventos_publicar` e mais 16 funcoes), mas ZERO gatilho publica nele e
-- ZERO cron o despacha. Os gatilhos que existem (`fast_evento_gravacao_concluida`
-- em `jobs`, `fast_evento_manuseio_concluido` em `packaging_tasks`) chamam
-- `enfileirar_webhook`, que grava so em `webhook_endpoints`/`webhook_deliveries`
-- — as duas com 0 linhas. Resultado medido: OS concluida e embalagem concluida
-- nao avisam sistema nenhum. Era exatamente isso que mantinha os passos P31, P32
-- e P33 da Jornada do Pedido em "falta".
--
-- O QUE MUDA: os mesmos dois gatilhos passam a chamar `eventos_publicar`, a
-- funcao do kit. A chamada antiga fica, para quem ja tiver destino de webhook
-- cadastrado nao perder o aviso.
--
--   * `gravacao.concluida` — OS entrou em `finished`, chave `os:<id>:v1`
--     (o Fast nao tem ciclo de OS; `:v1` e o primeiro e unico ciclo).
--   * `manuseio.concluido` — embalagem ganhou `completed_at`, chave
--     `manuseio:<id_da_tarefa>`: a mesma tarefa nao avisa duas vezes, mas duas
--     tarefas do mesmo pedido avisam as duas.
--
-- SEM DESTINO ATIVO nada sai para a rua: `eventos_publicar` registra a tentativa
-- em `evento_publicacao_falha` (motivo `sem_destino`) e devolve
-- `'sem_destino_ativo'` sem gravar na outbox. Ou seja, esta migration NAO liga
-- envio a cliente: cadastrar o destino continua sendo decisao do dono.
--
-- O payload segue o formato que os gatilhos ja montavam; nada de campo novo.
--
-- Tudo `create or replace` + `drop trigger if exists`: seguro reaplicar.

begin;

-- Assinatura de `eventos_publicar` (text, text, jsonb, jsonb, text, int) instalada
-- pelo kit. Se o kit nao estiver no banco, a migration para aqui em vez de criar
-- um chamador orfao.
do $$
begin
  if to_regprocedure('public.eventos_publicar(text,text,jsonb,jsonb,text,integer)') is null then
    raise exception
      'barramento ausente: aplique 20261230120000_barramento_de_eventos.sql antes desta';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- gravacao.concluida
-- ---------------------------------------------------------------------------
create or replace function public.fast_evento_gravacao_concluida()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_dados jsonb;
  v_chave text;
begin
  if NEW.status = 'finished' and OLD.status is distinct from 'finished' then
    v_dados := jsonb_build_object(
      'evento', 'gravacao.concluida',
      'job_id', NEW.id,
      'ordem', NEW.order_number,
      'produto', NEW.product,
      'tecnica_id', NEW.technique_id,
      'quantidade', NEW.quantity,
      'produzido', NEW.produced_quantity,
      'perdido', NEW.lost_pieces,
      'reposicao_de', NEW.parent_job_id,
      'concluido_em', coalesce(NEW.actual_end_time, now())
    );
    -- Barramento do kit: e dele que saem Champions, Estoki e o quadro de Manuseio.
    v_chave := 'os:' || NEW.id::text || ':v1';
    perform public.eventos_publicar('gravacao.concluida', 'fast', v_dados,
                                    jsonb_build_object('fast_job_id', NEW.id), v_chave, 1);
    -- Saida antiga, mantida para quem tem destino em `webhook_endpoints`.
    perform public.enfileirar_webhook('gravacao.concluida', v_dados);
  end if;
  return NEW;
end;
$fn$;

revoke all on function public.fast_evento_gravacao_concluida() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- manuseio.concluido
-- ---------------------------------------------------------------------------
create or replace function public.fast_evento_manuseio_concluido()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_dados jsonb;
  v_chave text;
begin
  if NEW.completed_at is not null and OLD.completed_at is null then
    v_dados := jsonb_build_object(
      'evento', 'manuseio.concluido',
      'job_id', NEW.job_id,
      'status', NEW.status,
      'recebido', NEW.received_quantity,
      'aprovado', NEW.approved_quantity,
      'reprovado', NEW.rejected_quantity,
      'volumes', NEW.packages_count,
      'peso_kg', NEW.total_weight_kg,
      'concluido_em', NEW.completed_at
    );
    v_chave := 'manuseio:' || NEW.id::text;
    perform public.eventos_publicar('manuseio.concluido', 'fast', v_dados,
                                    jsonb_build_object('fast_job_id', NEW.job_id,
                                                       'fast_packaging_task_id', NEW.id),
                                    v_chave, 1);
    perform public.enfileirar_webhook('manuseio.concluido', v_dados);
  end if;
  return NEW;
end;
$fn$;

revoke all on function public.fast_evento_manuseio_concluido() from public, anon, authenticated;

commit;
