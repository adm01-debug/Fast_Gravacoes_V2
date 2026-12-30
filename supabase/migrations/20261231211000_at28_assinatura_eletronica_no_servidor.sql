-- Era a 20261219120000, mesmo numero da a23_poda_backup_por_storage_api, que ja esta em
-- producao: esta nunca chegaria ao banco e o deploy pararia em "duplicate key". So o numero
-- mudou. Enquanto ela nao entra, assinar a troca de status de um lote falha.
-- Volta: DROP FUNCTION IF EXISTS public.apply_signed_lot_status_bulk(uuid, uuid[], text, text, inet, text);
--
-- AT.28: a assinatura eletronica (21 CFR Part 11) era so um enfeite de UI.
-- ElectronicSignatureDialog.tsx validava a senha no navegador por um fetch cru a
-- /auth/v1/token e depois chamava onConfirm, que alterava production_lots pelo
-- client. Quem chamasse o banco direto (ou reaproveitasse o JWT em outro lugar)
-- alterava o status de um lote sem assinar nada: o servidor nunca exigia a
-- assinatura. Este arquivo fecha isso: a operacao assinada passa a ser uma RPC
-- que so o service_role executa (ou seja, so a edge function
-- apply-signed-lot-status, que valida a senha no GoTrue antes de chamar).
CREATE OR REPLACE FUNCTION public.apply_signed_lot_status_bulk(
  p_actor uuid,
  p_lot_ids uuid[],
  p_new_status text,
  p_reason text,
  p_ip inet DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_lote record;
  v_novo_status text;
  v_permitidas text[];
  v_aplicados uuid[] := ARRAY[]::uuid[];
  v_abortados uuid[] := ARRAY[]::uuid[];
  v_email text;
  v_id uuid;
BEGIN
  IF p_actor IS NULL THEN
    RAISE EXCEPTION 'ASSINATURA_SEM_AUTOR: operacao assinada exige um usuario identificado'
      USING ERRCODE = '28000';
  END IF;

  -- O papel e conferido sobre p_actor: a RPC e chamada com service_role, onde
  -- auth.uid() e NULL, entao has_any_active_role() nao serviria aqui.
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = p_actor AND is_active = true
  ) THEN
    RAISE EXCEPTION 'ASSINATURA_SEM_PAPEL: usuario sem papel ativo nao assina operacao critica'
      USING ERRCODE = '42501';
  END IF;

  IF p_lot_ids IS NULL OR array_length(p_lot_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'ASSINATURA_SEM_LOTE: nenhum lote informado'
      USING ERRCODE = '22023';
  END IF;

  IF p_reason IS NULL OR length(btrim(p_reason)) < 5 THEN
    RAISE EXCEPTION 'ASSINATURA_SEM_MOTIVO: o motivo da alteracao e obrigatorio para auditoria'
      USING ERRCODE = '22023';
  END IF;

  -- Mesmas transicoes de TraceabilityPage.VALID_TRANSITIONS. Ficam aqui tambem
  -- porque agora quem decide o que vale e o servidor: o cliente so pede.
  FOR v_lote IN
    SELECT id, status, notes
    FROM public.production_lots
    WHERE id = ANY(p_lot_ids)
    ORDER BY lot_number
    FOR UPDATE
  LOOP
    v_permitidas := CASE v_lote.status
      WHEN 'active'     THEN ARRAY['consumed', 'quarantine', 'blocked', 'expired']
      WHEN 'quarantine' THEN ARRAY['active', 'blocked']
      WHEN 'blocked'    THEN ARRAY['quarantine', 'active']
      WHEN 'expired'    THEN ARRAY['blocked']
      ELSE ARRAY[]::text[]
    END;

    IF NOT (p_new_status = ANY(v_permitidas)) THEN
      v_abortados := v_abortados || v_lote.id;
      CONTINUE;
    END IF;

    UPDATE public.production_lots
       SET status = p_new_status,
           notes = CASE
             WHEN p_reason IS NULL THEN notes
             WHEN notes IS NULL OR notes = '' THEN '[Assinado]: ' || p_reason
             ELSE notes || E'\n[Assinado]: ' || p_reason
           END
     WHERE id = v_lote.id
       AND status = v_lote.status;

    v_aplicados := v_aplicados || v_lote.id;
  END LOOP;

  -- Lote que sumiu entre a tela e a assinatura tambem conta como abortado.
  v_abortados := v_abortados || ARRAY(
    SELECT unnest(p_lot_ids) EXCEPT SELECT unnest(v_aplicados) EXCEPT SELECT unnest(v_abortados)
  );

  -- Sem nada aplicado: nada de entrada de auditoria fake, nada mudou.
  IF array_length(v_aplicados, 1) IS NULL THEN
    RETURN jsonb_build_object(
      'applied_ids', to_jsonb(v_aplicados),
      'aborted_ids', to_jsonb(v_abortados)
    );
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = p_actor;

  -- Etapa 218: a assinatura so e registrada depois que a alteracao foi aplicada,
  -- na mesma transacao - ou as duas coisas acontecem, ou nenhuma.
  INSERT INTO public.security_events (event_type, severity, user_id, user_email, ip_address, user_agent, details)
  VALUES (
    'electronic_signature',
    'info',
    p_actor,
    v_email,
    p_ip,
    left(p_user_agent, 500),
    jsonb_build_object(
      'reason', p_reason,
      'status_destino', p_new_status,
      'quantidade_lotes', coalesce(array_length(v_aplicados, 1), 0),
      'lotes_aplicados', to_jsonb(v_aplicados),
      'lotes_abortados', to_jsonb(v_abortados),
      'resultado', 'aplicado',
      'origem', 'edge:apply-signed-lot-status'
    )
  )
  RETURNING id INTO v_id;

  RETURN jsonb_build_object(
    'applied_ids', to_jsonb(v_aplicados),
    'aborted_ids', to_jsonb(v_abortados),
    'security_event_id', v_id
  );
END;
$$;

COMMENT ON FUNCTION public.apply_signed_lot_status_bulk(uuid, uuid[], text, text, inet, text) IS
  'AT.28: aplica a troca de status de lote assinada eletronicamente e grava a trilha de auditoria na mesma transacao. Executavel apenas por service_role (edge apply-signed-lot-status), que valida a senha no GoTrue antes.';

REVOKE ALL ON FUNCTION public.apply_signed_lot_status_bulk(uuid, uuid[], text, text, inet, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_signed_lot_status_bulk(uuid, uuid[], text, text, inet, text) FROM anon;
REVOKE ALL ON FUNCTION public.apply_signed_lot_status_bulk(uuid, uuid[], text, text, inet, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.apply_signed_lot_status_bulk(uuid, uuid[], text, text, inet, text) TO service_role;
