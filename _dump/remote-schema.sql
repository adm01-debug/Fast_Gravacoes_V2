


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "app_private";


ALTER SCHEMA "app_private" OWNER TO "postgres";


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE TYPE "public"."app_role" AS ENUM (
    'coordinator',
    'operator',
    'manager',
    'admin'
);


ALTER TYPE "public"."app_role" OWNER TO "postgres";


CREATE TYPE "public"."sheet_status" AS ENUM (
    'draft',
    'published',
    'review_needed'
);


ALTER TYPE "public"."sheet_status" OWNER TO "postgres";


CREATE TYPE "public"."skill_level" AS ENUM (
    'basic',
    'advanced',
    'expert'
);


ALTER TYPE "public"."skill_level" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "app_private"."has_role"("_user_id" "uuid", "_role" "public"."app_role") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
      AND is_active = true
  )
$$;


ALTER FUNCTION "app_private"."has_role"("_user_id" "uuid", "_role" "public"."app_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "app_private"."runtime_config_get"("p_key" "text") RETURNS "text"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  SELECT value FROM app_private.runtime_config WHERE key = p_key;
$$;


ALTER FUNCTION "app_private"."runtime_config_get"("p_key" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."approve_maintenance_record"("p_record_id" "uuid", "p_approver_id" "uuid", "p_next_due" timestamp with time zone, "p_schedule_id" "uuid" DEFAULT NULL::"uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- Guarda atômica: só aprova quem ainda espera decisão.
  UPDATE public.maintenance_records
     SET status = 'approved',
         approver_id = p_approver_id,
         approved_at = now(),
         next_scheduled_date_after_approval = p_next_due
   WHERE id = p_record_id
     AND status = 'completed';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registro já foi processado por outra aprovação/correção';
  END IF;

  IF p_schedule_id IS NOT NULL THEN
    UPDATE public.maintenance_schedules
       SET last_completed_at = now(),
           next_due_at = p_next_due
     WHERE id = p_schedule_id;

    UPDATE public.maintenance_alerts
       SET is_resolved = true,
           resolved_at = now()
     WHERE schedule_id = p_schedule_id
       AND is_resolved = false;
  END IF;
END;
$$;


ALTER FUNCTION "public"."approve_maintenance_record"("p_record_id" "uuid", "p_approver_id" "uuid", "p_next_due" timestamp with time zone, "p_schedule_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."archive_finished_jobs"("p_older_than" timestamp with time zone) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $_$
DECLARE
  v_job public.jobs%ROWTYPE;
  v_fk RECORD;
  v_fk2 RECORD;
  v_children jsonb;
  v_rows jsonb;
  v_archived integer := 0;
  v_skipped integer := 0;
BEGIN
  FOR v_job IN
    SELECT * FROM public.jobs
    WHERE status = 'finished' AND actual_end_time < p_older_than
  LOOP
    BEGIN
      -- 1) Pacote: filhos diretos e netos (tabelas com FK para a filha).
      v_children := '{}'::jsonb;
      FOR v_fk IN
        SELECT kcu.table_name, kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
         AND tc.table_schema = kcu.table_schema
        JOIN information_schema.constraint_column_usage ccu
          ON tc.constraint_name = ccu.constraint_name
         AND tc.table_schema = ccu.table_schema
        WHERE tc.constraint_type = 'FOREIGN KEY'
          AND tc.table_schema = 'public'
          AND ccu.table_name = 'jobs'
          AND ccu.column_name = 'id'
      LOOP
        EXECUTE format(
          'SELECT COALESCE(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) FROM public.%I t WHERE t.%I = $1',
          v_fk.table_name, v_fk.column_name
        ) INTO v_rows USING v_job.id;
        -- Concatena: a mesma tabela pode ser filha direta e neta.
        v_children := jsonb_set(
          v_children, ARRAY[v_fk.table_name],
          COALESCE(v_children -> v_fk.table_name, '[]'::jsonb) || v_rows
        );

        -- Netos: linhas de tabelas que referenciam a tabela filha.
        -- Pulado para a self-FK jobs→jobs: os filhos (retrabalho ativo)
        -- ficam vivos, então seus dependentes não são "netos" a limpar.
        IF v_fk.table_name <> 'jobs' THEN
          FOR v_fk2 IN
            SELECT kcu.table_name, kcu.column_name, ccu.column_name AS ref_column
            FROM information_schema.table_constraints tc
            JOIN information_schema.key_column_usage kcu
              ON tc.constraint_name = kcu.constraint_name
             AND tc.table_schema = kcu.table_schema
            JOIN information_schema.constraint_column_usage ccu
              ON tc.constraint_name = ccu.constraint_name
             AND tc.table_schema = ccu.table_schema
            WHERE tc.constraint_type = 'FOREIGN KEY'
              AND tc.table_schema = 'public'
              AND ccu.table_name = v_fk.table_name
          LOOP
            EXECUTE format(
              'SELECT COALESCE(jsonb_agg(to_jsonb(u)), ''[]''::jsonb) FROM public.%I u WHERE u.%I IN (SELECT t.%I FROM public.%I t WHERE t.%I = $1)',
              v_fk2.table_name, v_fk2.column_name, v_fk2.ref_column, v_fk.table_name, v_fk.column_name
            ) INTO v_rows USING v_job.id;
            v_children := jsonb_set(
              v_children, ARRAY[v_fk2.table_name],
              COALESCE(v_children -> v_fk2.table_name, '[]'::jsonb) || v_rows
            );
          END LOOP;
        END IF;
      END LOOP;

      INSERT INTO public.archived_jobs
        SELECT v_job.*, now(), v_children;

      -- 2) Quebra de ciclos: anula só FKs NULLABLE do job que apontam
      -- para tabelas filhas prestes a serem deletadas (ex.: shipment_id
      -- no ciclo jobs↔shipments). FKs obrigatórias para tabelas de
      -- domínio (technique_id etc.) não são tocadas.
      FOR v_fk2 IN
        SELECT kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
         AND tc.table_schema = kcu.table_schema
        JOIN information_schema.constraint_column_usage ccu
          ON tc.constraint_name = ccu.constraint_name
         AND tc.table_schema = ccu.table_schema
        JOIN information_schema.columns col
          ON col.table_schema = kcu.table_schema
         AND col.table_name = kcu.table_name
         AND col.column_name = kcu.column_name
        WHERE tc.constraint_type = 'FOREIGN KEY'
          AND tc.table_schema = 'public'
          AND tc.table_name = 'jobs'
          AND ccu.table_name <> 'jobs'
          AND col.is_nullable = 'YES'
          AND ccu.table_name IN (
            SELECT kcu2.table_name
            FROM information_schema.table_constraints tc2
            JOIN information_schema.key_column_usage kcu2
              ON tc2.constraint_name = kcu2.constraint_name
             AND tc2.table_schema = kcu2.table_schema
            JOIN information_schema.constraint_column_usage ccu2
              ON tc2.constraint_name = ccu2.constraint_name
             AND tc2.table_schema = ccu2.table_schema
            WHERE tc2.constraint_type = 'FOREIGN KEY'
              AND tc2.table_schema = 'public'
              AND ccu2.table_name = 'jobs'
              AND ccu2.column_name = 'id'
          )
      LOOP
        EXECUTE format('UPDATE public.jobs SET %I = NULL WHERE id = $1', v_fk2.column_name)
        USING v_job.id;
      END LOOP;

      -- 3) Netos antes dos filhos (ordem de dependência).
      FOR v_fk IN
        SELECT kcu.table_name, kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
         AND tc.table_schema = kcu.table_schema
        JOIN information_schema.constraint_column_usage ccu
          ON tc.constraint_name = ccu.constraint_name
         AND tc.table_schema = ccu.table_schema
        WHERE tc.constraint_type = 'FOREIGN KEY'
          AND tc.table_schema = 'public'
          AND ccu.table_name = 'jobs'
          AND ccu.column_name = 'id'
          AND kcu.table_name <> 'jobs'  -- filhos jobs ficam (retrabalho ativo)
      LOOP
        -- Netos bloqueantes: só os que impediriam o delete do filho
        -- (NO ACTION/RESTRICT). SET NULL/CASCADE o banco resolve ao
        -- deletar o pai — ex.: packaging_waste fica com task_id NULL
        -- no livro de desperdícios em vez de ser apagado.
        FOR v_fk2 IN
          SELECT kcu.table_name, kcu.column_name, ccu.column_name AS ref_column
          FROM information_schema.table_constraints tc
          JOIN information_schema.referential_constraints rc
            ON tc.constraint_name = rc.constraint_name
           AND tc.table_schema = rc.constraint_schema
          JOIN information_schema.key_column_usage kcu
            ON tc.constraint_name = kcu.constraint_name
           AND tc.table_schema = kcu.table_schema
          JOIN information_schema.constraint_column_usage ccu
            ON tc.constraint_name = ccu.constraint_name
           AND tc.table_schema = ccu.table_schema
          WHERE tc.constraint_type = 'FOREIGN KEY'
            AND tc.table_schema = 'public'
            AND ccu.table_name = v_fk.table_name
            AND rc.delete_rule IN ('NO ACTION', 'RESTRICT')
        LOOP
          EXECUTE format(
            'DELETE FROM public.%I WHERE %I IN (SELECT t.%I FROM public.%I t WHERE t.%I = $1)',
            v_fk2.table_name, v_fk2.column_name, v_fk2.ref_column, v_fk.table_name, v_fk.column_name
          ) USING v_job.id;
        END LOOP;

        EXECUTE format('DELETE FROM public.%I WHERE %I = $1', v_fk.table_name, v_fk.column_name)
        USING v_job.id;
      END LOOP;

      DELETE FROM public.jobs WHERE id = v_job.id;
      v_archived := v_archived + 1;
    EXCEPTION WHEN OTHERS THEN
      -- Falha num job não compromete o lote; ele permanece em jobs
      -- e entra na contagem de pulados (visível no log do cron).
      v_skipped := v_skipped + 1;
      RAISE WARNING 'archive_finished_jobs: job % pulado — %', v_job.id, SQLERRM;
    END;
  END LOOP;
  RETURN jsonb_build_object('archived', v_archived, 'skipped', v_skipped);
END;
$_$;


ALTER FUNCTION "public"."archive_finished_jobs"("p_older_than" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_job_changes"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    IF (OLD.status IS DISTINCT FROM NEW.status) OR 
       (OLD.produced_quantity IS DISTINCT FROM NEW.produced_quantity) OR
       (OLD.lost_pieces IS DISTINCT FROM NEW.lost_pieces) THEN
        INSERT INTO public.job_status_audit (
            job_id,
            old_status,
            new_status,
            old_produced_quantity,
            new_produced_quantity,
            old_lost_pieces,
            new_lost_pieces,
            changed_by
        ) VALUES (
            NEW.id,
            OLD.status,
            NEW.status,
            OLD.produced_quantity,
            NEW.produced_quantity,
            OLD.lost_pieces,
            NEW.lost_pieces,
            auth.uid()
        );
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."audit_job_changes"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_job_status_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    IF (OLD.status IS DISTINCT FROM NEW.status) THEN
        INSERT INTO public.audit_log (
            entity_type,
            entity_id,
            action,
            actor_id,
            old_values,
            new_values,
            changed_fields,
            metadata
        ) VALUES (
            'job',
            NEW.id,
            'status_change',
            auth.uid(),
            jsonb_build_object('status', OLD.status),
            jsonb_build_object('status', NEW.status),
            ARRAY['status'],
            jsonb_build_object('order_number', NEW.order_number)
        );
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."audit_job_status_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_log_immutable"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only and cannot be modified or deleted (record %)', COALESCE(OLD.id::text, 'unknown')
    USING ERRCODE = '42501';
END;
$$;


ALTER FUNCTION "public"."audit_log_immutable"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_logistics_changes"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_actor_id UUID;
    v_actor_email TEXT;
    v_changed_fields TEXT[];
BEGIN
    -- Try to get the current user ID and email from Supabase context
    v_actor_id := auth.uid();
    -- Email might not be directly available in some contexts, but we'll try to get it
    SELECT email INTO v_actor_email FROM auth.users WHERE id = v_actor_id;

    -- Calculate changed fields for updates
    IF (TG_OP = 'UPDATE') THEN
        v_changed_fields := ARRAY(
            SELECT key 
            FROM jsonb_each(to_jsonb(OLD)) 
            WHERE to_jsonb(OLD)->key IS DISTINCT FROM to_jsonb(NEW)->key
        );
    END IF;

    -- Insert into audit_log
    INSERT INTO public.audit_log (
        entity_type,
        entity_id,
        action,
        actor_id,
        actor_email,
        old_data,
        new_data,
        changed_fields,
        metadata
    ) VALUES (
        TG_TABLE_NAME,
        CASE WHEN TG_OP = 'DELETE' THEN OLD.id::text ELSE NEW.id::text END,
        TG_OP,
        v_actor_id,
        v_actor_email,
        CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END,
        CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END,
        v_changed_fields,
        jsonb_build_object('client_addr', inet_client_addr(), 'user_agent', current_setting('request.headers', true)::jsonb->>'user-agent')
    );

    IF (TG_OP = 'DELETE') THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$;


ALTER FUNCTION "public"."audit_logistics_changes"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_machine_changes"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    IF (OLD.is_active IS DISTINCT FROM NEW.is_active) THEN
        INSERT INTO public.machine_event_audit (
            machine_id,
            event_type,
            old_value,
            new_value,
            performed_by
        ) VALUES (
            NEW.id,
            CASE WHEN NEW.is_active THEN 'activation' ELSE 'deactivation' END,
            OLD.is_active::text,
            NEW.is_active::text,
            auth.uid()
        );
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."audit_machine_changes"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_profile_change"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
    IF OLD.full_name IS DISTINCT FROM NEW.full_name OR OLD.avatar_url IS DISTINCT FROM NEW.avatar_url THEN
        INSERT INTO public.operator_status_audit (operator_id, previous_data, new_data, changed_by, reason)
        VALUES (
            NEW.id, 
            jsonb_build_object('full_name', OLD.full_name, 'avatar_url', OLD.avatar_url),
            jsonb_build_object('full_name', NEW.full_name, 'avatar_url', NEW.avatar_url),
            auth.uid(), 
            'Profile update'
        );
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."audit_profile_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_technical_sheet_changes"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_user_id UUID;
    v_action TEXT;
BEGIN
    v_user_id := auth.uid();
    
    IF (TG_OP = 'INSERT') THEN
        v_action := 'CREATE';
        INSERT INTO public.technical_sheet_audit (technical_sheet_id, user_id, action, new_data)
        VALUES (NEW.id, v_user_id, v_action, to_jsonb(NEW));
    ELSIF (TG_OP = 'UPDATE') THEN
        v_action := 'UPDATE';
        INSERT INTO public.technical_sheet_audit (technical_sheet_id, user_id, action, previous_data, new_data)
        VALUES (NEW.id, v_user_id, v_action, to_jsonb(OLD), to_jsonb(NEW));
    ELSIF (TG_OP = 'DELETE') THEN
        v_action := 'DELETE';
        INSERT INTO public.technical_sheet_audit (technical_sheet_id, user_id, action, previous_data)
        VALUES (OLD.id, v_user_id, v_action, to_jsonb(OLD));
    END IF;
    
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."audit_technical_sheet_changes"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_tpm_execution_changes"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    IF (OLD.notes IS DISTINCT FROM NEW.notes) THEN
        INSERT INTO public.tpm_execution_audit_logs (execution_id, changed_by, field_name, old_value, new_value)
        VALUES (NEW.id, auth.uid(), 'notes', OLD.notes, NEW.notes);
    END IF;
    IF (OLD.status IS DISTINCT FROM NEW.status) THEN
        INSERT INTO public.tpm_execution_audit_logs (execution_id, changed_by, field_name, old_value, new_value)
        VALUES (NEW.id, auth.uid(), 'status', OLD.status, NEW.status);
    END IF;
    -- Adicionar outros campos conforme necessário
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."audit_tpm_execution_changes"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_trigger_func"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  _entity_type TEXT := TG_TABLE_NAME;
  _entity_id TEXT;
  _action TEXT := TG_OP;
  _actor_id UUID := auth.uid();
  _actor_email TEXT;
  _old_data JSONB;
  _new_data JSONB;
  _changed TEXT[];
  _prev_hash TEXT;
  _created TIMESTAMPTZ := now();
  _hash TEXT;
BEGIN
  -- Resolve id
  IF TG_OP = 'DELETE' THEN
    _entity_id := COALESCE((row_to_json(OLD)->>'id'), 'unknown');
    _old_data := to_jsonb(OLD);
    _new_data := NULL;
  ELSIF TG_OP = 'UPDATE' THEN
    _entity_id := COALESCE((row_to_json(NEW)->>'id'), 'unknown');
    _old_data := to_jsonb(OLD);
    _new_data := to_jsonb(NEW);
    SELECT array_agg(key) INTO _changed
    FROM jsonb_each(_new_data) k(key, val)
    WHERE _old_data->key IS DISTINCT FROM val;
  ELSE
    _entity_id := COALESCE((row_to_json(NEW)->>'id'), 'unknown');
    _old_data := NULL;
    _new_data := to_jsonb(NEW);
  END IF;

  -- Email do actor (se disponível)
  IF _actor_id IS NOT NULL THEN
    SELECT email INTO _actor_email FROM auth.users WHERE id = _actor_id LIMIT 1;
  END IF;

  -- Hash anterior global (chain única)
  SELECT hash INTO _prev_hash
  FROM public.audit_log
  ORDER BY created_at DESC, id DESC
  LIMIT 1;

  _hash := public.compute_audit_hash(
    _entity_type, _entity_id, _action, _actor_id,
    _old_data, _new_data, _prev_hash, _created
  );

  INSERT INTO public.audit_log (
    entity_type, entity_id, action, actor_id, actor_email,
    old_data, new_data, changed_fields, hash, previous_hash, created_at
  ) VALUES (
    _entity_type, _entity_id, _action, _actor_id, _actor_email,
    _old_data, _new_data, _changed, _hash, _prev_hash, _created
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."audit_trigger_func"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."auto_reassign_stale_packaging_tasks"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  UPDATE public.packaging_tasks
  SET assigned_to = NULL, updated_at = now()
  WHERE status IN ('pending', 'in_triage')
    AND assigned_to IS NOT NULL
    AND updated_at < now() - interval '30 minutes';
END;
$$;


ALTER FUNCTION "public"."auto_reassign_stale_packaging_tasks"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."audit_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "entity_type" "text" NOT NULL,
    "entity_id" "text" NOT NULL,
    "action" "text" NOT NULL,
    "actor_id" "uuid",
    "actor_email" "text",
    "old_data" "jsonb",
    "new_data" "jsonb",
    "changed_fields" "text"[],
    "hash" "text",
    "previous_hash" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "audit_log_action_check" CHECK (("action" = ANY (ARRAY['INSERT'::"text", 'UPDATE'::"text", 'DELETE'::"text", 'CREATE'::"text"])))
);


ALTER TABLE "public"."audit_log" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."calculate_audit_hash"("rec" "public"."audit_log") RETURNS "text"
    LANGUAGE "plpgsql" IMMUTABLE
    AS $$
BEGIN
  RETURN md5(
    COALESCE(rec.previous_hash, '') ||
    rec.entity_type ||
    rec.entity_id ||
    rec.action ||
    rec.actor_id::text ||
    COALESCE(rec.old_data::text, '') ||
    COALESCE(rec.new_data::text, '') ||
    rec.created_at::text
  );
END;
$$;


ALTER FUNCTION "public"."calculate_audit_hash"("rec" "public"."audit_log") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."calculate_days_of_supply"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
    IF NEW.daily_usage_avg > 0 THEN
        NEW.days_of_supply = FLOOR(NEW.current_stock / NEW.daily_usage_avg);
    ELSE
        NEW.days_of_supply = 999; -- Infinito ou não aplicável
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."calculate_days_of_supply"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_and_notify_kpi_alert"("p_machine_id" "uuid", "p_metric_name" "text", "p_metric_value" double precision, "p_threshold" double precision, "p_severity" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    INSERT INTO public.kpi_alerts (machine_id, metric_name, metric_value, threshold, severity)
    VALUES (p_machine_id, p_metric_name, p_metric_value, p_threshold, p_severity);
END;
$$;


ALTER FUNCTION "public"."check_and_notify_kpi_alert"("p_machine_id" "uuid", "p_metric_name" "text", "p_metric_value" double precision, "p_threshold" double precision, "p_severity" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_job_overlap"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    overlap_count INTEGER;
    machine_name TEXT;
BEGIN
    -- Update que nao altera o agendamento nem o estado de cancelamento nao pode
    -- ser barrado por um conflito que ja existia antes dele.
    IF TG_OP = 'UPDATE'
       AND NEW.machine_id IS NOT DISTINCT FROM OLD.machine_id
       AND NEW.scheduled_date IS NOT DISTINCT FROM OLD.scheduled_date
       AND NEW.start_time IS NOT DISTINCT FROM OLD.start_time
       AND NEW.end_time IS NOT DISTINCT FROM OLD.end_time
       AND (NEW.status = 'cancelled') IS NOT DISTINCT FROM (OLD.status = 'cancelled') THEN
        RETURN NEW;
    END IF;

    -- Only check for jobs with machine, date, and times assigned
    IF NEW.machine_id IS NULL OR NEW.scheduled_date IS NULL OR NEW.start_time IS NULL OR NEW.end_time IS NULL THEN
        RETURN NEW;
    END IF;

    -- Skip check if status is 'cancelled'
    IF NEW.status = 'cancelled' THEN
        RETURN NEW;
    END IF;

    -- Check for overlaps
    -- Assuming start_time and end_time are in 'HH:mm' format (text comparison works)
    SELECT COUNT(*)
    INTO overlap_count
    FROM public.jobs
    WHERE machine_id = NEW.machine_id
      AND scheduled_date = NEW.scheduled_date
      AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
      AND status != 'cancelled'
      AND (
        (NEW.start_time < end_time AND NEW.end_time > start_time)
      );

    IF overlap_count > 0 THEN
        -- Try to get machine name for better error message
        SELECT name INTO machine_name FROM public.machines WHERE id = NEW.machine_id;
        RAISE EXCEPTION 'Conflito de agendamento: A maquina % ja possui um job agendado entre % e % nesta data.',
            COALESCE(machine_name, NEW.machine_id::text),
            NEW.start_time,
            NEW.end_time;
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."check_job_overlap"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_tpm_schedules_notifications"() RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
    -- Esta função seria chamada por um cron job a cada X horas
    -- Ela verificaria schedules atrasados ou prestes a vencer e inseriria alertas
    -- que por sua vez disparariam as notificações via hooks/functions
END;
$$;


ALTER FUNCTION "public"."check_tpm_schedules_notifications"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."complete_maintenance_record"("payload" "jsonb") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_record_id uuid := (payload->>'record_id')::uuid;
  v_update jsonb := coalesce(payload->'update', '{}'::jsonb);
BEGIN
  IF v_record_id IS NULL THEN
    RAISE EXCEPTION 'record_id ausente no payload';
  END IF;

  UPDATE public.maintenance_records SET
    status = 'completed',
    completed_at = now(),
    notes = CASE WHEN v_update ? 'notes' THEN v_update->>'notes' ELSE notes END,
    total_cost = CASE WHEN v_update ? 'total_cost' THEN coalesce((v_update->>'total_cost')::numeric, 0) ELSE total_cost END,
    downtime_minutes = CASE WHEN v_update ? 'downtime_minutes' THEN coalesce((v_update->>'downtime_minutes')::integer, 0) ELSE downtime_minutes END,
    signature_url = CASE WHEN v_update ? 'signature' THEN v_update->>'signature' ELSE signature_url END,
    checklist_version = CASE WHEN v_update ? 'checklist_version' THEN (v_update->>'checklist_version')::integer ELSE checklist_version END,
    checklist_snapshot = CASE WHEN v_update ? 'checklist_snapshot' THEN v_update->'checklist_snapshot' ELSE checklist_snapshot END,
    technical_sheet_id = CASE WHEN v_update ? 'technical_sheet_id' THEN nullif(v_update->>'technical_sheet_id', '')::uuid ELSE technical_sheet_id END,
    technical_sheet_version = CASE WHEN v_update ? 'technical_sheet_version' THEN (v_update->>'technical_sheet_version')::integer ELSE technical_sheet_version END,
    adjustment_parameters = CASE WHEN v_update ? 'adjustment_parameters' THEN v_update->'adjustment_parameters' ELSE adjustment_parameters END
  -- status NOT IN ('approved','completed'): aprovado é terminal e um
  -- registro já concluído não pode ser reconcluído (senão os INSERTs
  -- auxiliares abaixo duplicam).
  WHERE id = v_record_id AND status NOT IN ('approved', 'completed');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registro de manutenção não encontrado, já concluído ou já aprovado.';
  END IF;

  INSERT INTO public.tpm_execution_alerts
    (execution_id, alert_type, parameter_name, expected_range, actual_value, severity, description, evidence_urls)
  SELECT
    v_record_id,
    a->>'alert_type',
    a->>'parameter_name',
    a->>'expected_range',
    a->>'actual_value',
    coalesce(a->>'severity', 'warning'),
    a->>'description',
    CASE WHEN a ? 'evidence_urls' AND jsonb_typeof(a->'evidence_urls') = 'array'
         THEN ARRAY(SELECT jsonb_array_elements_text(a->'evidence_urls'))
         ELSE '{}'::text[] END
  FROM jsonb_array_elements(coalesce(payload->'execution_alerts', '[]'::jsonb)) AS a;

  INSERT INTO public.tpm_execution_supplies
    (execution_id, name, quantity, alternative_used, original_recommended_id)
  SELECT
    v_record_id,
    s->>'name',
    s->>'quantity',
    coalesce(nullif(s->>'alternative_used', '')::boolean, false),
    nullif(s->>'original_recommended_id', '') -- coluna é TEXT: ids textuais quebrariam ::uuid
  FROM jsonb_array_elements(coalesce(payload->'supplies', '[]'::jsonb)) AS s;

  INSERT INTO public.tpm_parameter_alerts
    (execution_id, parameter_name, recorded_value, recommended_range, severity)
  SELECT
    v_record_id,
    p->>'parameter_name',
    p->>'recorded_value',
    p->>'recommended_range',
    coalesce(p->>'severity', 'warning')
  FROM jsonb_array_elements(coalesce(payload->'parameter_alerts', '[]'::jsonb)) AS p;

  INSERT INTO public.maintenance_item_responses
    (record_id, checklist_item_id, is_checked, measurement_value, notes, photo_url)
  SELECT
    v_record_id,
    nullif(r->>'checklist_item_id', '')::uuid,
    nullif(r->>'is_checked', '')::boolean,
    nullif(r->>'measurement_value', '')::numeric,
    r->>'notes',
    r->>'photo_url'
  FROM jsonb_array_elements(coalesce(payload->'responses', '[]'::jsonb)) AS r;

  INSERT INTO public.tpm_execution_parts
    (execution_id, part_name, part_code, quantity, cost)
  SELECT
    v_record_id,
    p->>'part_name',
    p->>'part_code',
    coalesce(nullif(p->>'quantity', '')::numeric, 1),
    nullif(p->>'cost', '')::numeric
  FROM jsonb_array_elements(coalesce(payload->'parts', '[]'::jsonb)) AS p;
END;
$$;


ALTER FUNCTION "public"."complete_maintenance_record"("payload" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."compute_audit_hash"("_entity_type" "text", "_entity_id" "text", "_action" "text", "_actor_id" "uuid", "_old_data" "jsonb", "_new_data" "jsonb", "_prev_hash" "text", "_created" timestamp with time zone) RETURNS "text"
    LANGUAGE "plpgsql" IMMUTABLE
    AS $$
DECLARE
  _payload text;
BEGIN
  _payload := concat_ws(
    '|',
    coalesce(_entity_type, ''),
    coalesce(_entity_id, ''),
    coalesce(_action, ''),
    coalesce(_actor_id::text, ''),
    coalesce(_old_data::text, ''),
    coalesce(_new_data::text, ''),
    coalesce(_prev_hash, ''),
    coalesce(_created::text, '')
  );
  RETURN md5(_payload);
END;
$$;


ALTER FUNCTION "public"."compute_audit_hash"("_entity_type" "text", "_entity_id" "text", "_action" "text", "_actor_id" "uuid", "_old_data" "jsonb", "_new_data" "jsonb", "_prev_hash" "text", "_created" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_operator"("_email" "text", "_password" "text", "_full_name" "text", "_phone" "text" DEFAULT NULL::"text", "_role" "text" DEFAULT 'operator'::"text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions', 'auth'
    AS $$
DECLARE
  _user_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users (
    instance_id, id, aud, role,
    email, encrypted_password,
    email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) VALUES (
    '00000000-0000-0000-0000-000000000000',
    _user_id,
    'authenticated',
    'authenticated',
    _email,
    crypt(_password, extensions.gen_salt('bf', 10)),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', _full_name, 'phone', _phone, 'role', _role),
    now(), now(),
    '', '', '', ''
  );

  IF _role <> 'operator' THEN
    UPDATE public.user_roles SET role = _role::public.app_role
      WHERE user_id = _user_id;
  END IF;

  RETURN _user_id;
END;
$$;


ALTER FUNCTION "public"."create_operator"("_email" "text", "_password" "text", "_full_name" "text", "_phone" "text", "_role" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_technical_sheet_version"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_count INTEGER;
BEGIN
    SELECT count(*) INTO v_count FROM public.technical_sheet_versions WHERE sheet_id = NEW.id;
    
    INSERT INTO public.technical_sheet_versions (sheet_id, version_number, data, created_by)
    VALUES (NEW.id, v_count + 1, row_to_json(NEW)::jsonb, auth.uid());
    
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."create_technical_sheet_version"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cron_expected_interval_minutes"("_schedule" "text") RETURNS integer
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO 'public'
    AS $_$
DECLARE
  m TEXT;
  h TEXT;
  n INTEGER;
BEGIN
  IF _schedule IS NULL THEN RETURN NULL; END IF;

  IF _schedule ~ '^@hourly' THEN RETURN 60; END IF;
  IF _schedule ~ '^@daily|^@midnight' THEN RETURN 1440; END IF;
  IF _schedule ~ '^@weekly' THEN RETURN 10080; END IF;

  m := split_part(_schedule, ' ', 1);
  h := split_part(_schedule, ' ', 2);

  -- */N * * * *  -> a cada N minutos
  IF m ~ '^\*/[0-9]+$' THEN
    n := substring(m from 3)::int;
    RETURN GREATEST(n, 1);
  END IF;

  -- * * * * * -> a cada minuto
  IF m = '*' THEN RETURN 1; END IF;

  -- N */H * * * -> a cada H horas
  IF h ~ '^\*/[0-9]+$' THEN
    n := substring(h from 3)::int;
    RETURN GREATEST(n, 1) * 60;
  END IF;

  -- N * * * * -> de hora em hora
  IF h = '*' THEN RETURN 60; END IF;

  -- caso geral: diário
  RETURN 1440;
END;
$_$;


ALTER FUNCTION "public"."cron_expected_interval_minutes"("_schedule" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."enforce_packaging_checklist_before_ship"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_missing INTEGER;
  v_required INTEGER;
BEGIN
  IF NEW.status = 'ready_to_ship' AND OLD.status IS DISTINCT FROM NEW.status THEN
    SELECT COUNT(*) INTO v_required
    FROM public.packaging_checklist_items
    WHERE is_active = true AND is_required = true;

    IF v_required = 0 THEN
      RETURN NEW;
    END IF;

    SELECT COUNT(*) INTO v_missing
    FROM public.packaging_checklist_items ci
    LEFT JOIN public.packaging_task_checklist tc
      ON tc.item_id = ci.id AND tc.packaging_task_id = NEW.id
    WHERE ci.is_active = true
      AND ci.is_required = true
      AND (tc.is_checked IS NULL OR tc.is_checked = false);

    IF v_missing > 0 THEN
      RAISE EXCEPTION 'Existem % item(ns) obrigatório(s) do checklist de conferência ainda não marcados. Conclua o checklist antes de liberar para envio.', v_missing
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."enforce_packaging_checklist_before_ship"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."exec_sql"("query" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions', 'pg_catalog'
    SET "statement_timeout" TO '28s'
    SET "lock_timeout" TO '5s'
    AS $$
DECLARE
  result     jsonb;
  trimmed    text;
  normalized text;
  first_word text;
  affected   bigint := 0;
  row_limit  int    := 5000;
  _plan_rec  RECORD;
BEGIN
  trimmed    := btrim(query);
  normalized := upper(btrim(regexp_replace(trimmed, '(/\*.*?\*/|--[^\n]*)', ' ', 'g')));
  first_word := split_part(normalized, ' ', 1);

  IF first_word = 'EXPLAIN' THEN
    result := '[]'::jsonb;
    FOR _plan_rec IN EXECUTE trimmed LOOP
      result := result || jsonb_build_array(to_jsonb(_plan_rec));
    END LOOP;
    result := coalesce((SELECT jsonb_agg(x) FROM jsonb_array_elements(result) x), '[]'::jsonb);

  ELSIF first_word IN ('SELECT','WITH','TABLE','VALUES','SHOW') THEN
    EXECUTE format(
      'SELECT coalesce(jsonb_agg(row_to_json(_q)::jsonb), ''[]''::jsonb) FROM (SELECT * FROM (%s) _outer LIMIT %s) _q',
      trimmed, row_limit
    ) INTO result;

  ELSIF first_word IN ('INSERT','UPDATE','DELETE','MERGE') AND position('RETURNING' IN normalized) > 0 THEN
    EXECUTE format(
      'WITH _dml AS (%s) SELECT coalesce(jsonb_agg(row_to_json(_q)::jsonb), ''[]''::jsonb) FROM _dml _q',
      trimmed
    ) INTO result;

  ELSIF first_word IN ('INSERT','UPDATE','DELETE','MERGE') THEN
    EXECUTE trimmed;
    GET DIAGNOSTICS affected = ROW_COUNT;
    result := jsonb_build_array(jsonb_build_object('command', first_word, 'rows_affected', affected, 'success', true));

  ELSE
    EXECUTE trimmed;
    GET DIAGNOSTICS affected = ROW_COUNT;
    result := jsonb_build_array(jsonb_build_object('command', first_word, 'rows_affected', NULLIF(affected,0), 'success', true));
  END IF;

  RETURN result;
EXCEPTION WHEN others THEN RAISE;
END;
$$;


ALTER FUNCTION "public"."exec_sql"("query" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."exec_sql"("query" "text") IS 'v2.2: EXPLAIN/FOR-loop | SELECT+limit | DML+CTE | DML rowcount | DDL. PG17.';



CREATE OR REPLACE FUNCTION "public"."get_cron_health"() RETURNS TABLE("jobid" bigint, "jobname" "text", "schedule" "text", "active" boolean, "last_status" "text", "last_run" timestamp with time zone, "last_duration_ms" integer, "consecutive_failures" integer, "last_error" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'cron'
    AS $$
DECLARE
  j RECORD;
  r RECORD;
  fails INTEGER;
BEGIN
  IF NOT (public.has_role(auth.uid(), 'coordinator') OR public.has_role(auth.uid(), 'manager')) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  FOR j IN SELECT c.jobid, c.jobname, c.schedule, c.active FROM cron.job c LOOP
    jobid := j.jobid;
    jobname := j.jobname;
    schedule := j.schedule;
    active := j.active;
    last_status := NULL;
    last_run := NULL;
    last_duration_ms := NULL;
    last_error := NULL;
    fails := 0;

    SELECT d.status, d.start_time, d.end_time, d.return_message
      INTO r
      FROM cron.job_run_details d
     WHERE d.jobid = j.jobid
     ORDER BY d.start_time DESC
     LIMIT 1;

    IF FOUND THEN
      last_status := r.status;
      last_run := r.start_time;
      last_duration_ms := GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(r.end_time, now()) - r.start_time)) * 1000)::int;
      IF r.status <> 'succeeded' THEN
        last_error := left(COALESCE(r.return_message, ''), 500);
      END IF;
    END IF;

    SELECT COUNT(*) INTO fails
      FROM (
        SELECT d.status,
               SUM(CASE WHEN d.status = 'succeeded' THEN 1 ELSE 0 END)
                 OVER (ORDER BY d.start_time DESC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS ok_seen
          FROM cron.job_run_details d
         WHERE d.jobid = j.jobid
         ORDER BY d.start_time DESC
         LIMIT 50
      ) s
     WHERE s.ok_seen = 0 AND s.status <> 'succeeded';

    consecutive_failures := COALESCE(fails, 0);
    RETURN NEXT;
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."get_cron_health"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_packaging_leaderboard"() RETURNS TABLE("operator_name" "text", "tasks_completed" bigint, "avg_time_minutes" integer, "quality_rate" numeric)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    RETURN QUERY
    SELECT 
        p.full_name as operator_name,
        count(t.id) as tasks_completed,
        round(avg(extract(epoch from (t.completed_at - t.started_at))/60))::integer as avg_time_minutes,
        round((sum(t.approved_quantity)::numeric / nullif(sum(t.received_quantity), 0) * 100), 1) as quality_rate
    FROM public.packaging_tasks t
    JOIN public.profiles p ON t.assigned_to = p.id
    WHERE t.status = 'ready_to_ship'
      AND t.completed_at >= current_date
    GROUP BY p.id, p.full_name
    ORDER BY tasks_completed DESC, quality_rate DESC;
END;
$$;


ALTER FUNCTION "public"."get_packaging_leaderboard"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_packaging_manifest"("p_task_ids" "uuid"[]) RETURNS TABLE("order_number" "text", "client_name" "text", "package_type" "text", "packages_count" integer, "total_weight" numeric, "shipping_address" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    RETURN QUERY
    SELECT 
        j.order_number,
        j.client,
        t.package_type,
        t.packages_count,
        t.total_weight_kg,
        'Consultar Bitrix24'::text
    FROM public.packaging_tasks t
    JOIN public.jobs j ON t.job_id = j.id
    WHERE t.id = ANY(p_task_ids);
END;
$$;


ALTER FUNCTION "public"."get_packaging_manifest"("p_task_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_system_status_summary"() RETURNS TABLE("total_jobs" integer, "healthy_jobs" integer, "failing_jobs" integer, "stale_jobs" integer, "last_capture" timestamp with time zone, "edge_status" "text", "edge_last_check" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_edge_status TEXT := 'unknown';
  v_edge_last TIMESTAMPTZ;
  v_last_status TEXT;
BEGIN
  IF NOT public.has_any_active_role() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  SELECT h.status, h.captured_at
    INTO v_last_status, v_edge_last
    FROM public.edge_health_history h
   ORDER BY h.captured_at DESC
   LIMIT 1;

  IF v_edge_last IS NULL OR v_edge_last < now() - INTERVAL '60 minutes' THEN
    v_edge_status := 'unknown';
  ELSIF v_last_status = 'pass' THEN
    v_edge_status := 'operational';
  ELSIF v_last_status = 'warn' THEN
    v_edge_status := 'degraded';
  ELSE
    v_edge_status := 'outage';
  END IF;

  RETURN QUERY
  WITH latest AS (
    SELECT DISTINCT ON (h.jobid)
           h.jobid, h.consecutive_failures, h.is_stale, h.active, h.captured_at
      FROM public.cron_health_history h
     WHERE h.captured_at > now() - INTERVAL '24 hours'
     ORDER BY h.jobid, h.captured_at DESC
  )
  SELECT
    COUNT(*)::int,
    COUNT(*) FILTER (WHERE COALESCE(l.consecutive_failures,0) = 0 AND NOT COALESCE(l.is_stale,false))::int,
    COUNT(*) FILTER (WHERE COALESCE(l.consecutive_failures,0) >= 3)::int,
    COUNT(*) FILTER (WHERE COALESCE(l.is_stale,false))::int,
    MAX(l.captured_at),
    v_edge_status,
    v_edge_last
  FROM latest l;
END;
$$;


ALTER FUNCTION "public"."get_system_status_summary"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_user_role"("_user_id" "uuid") RETURNS "public"."app_role"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT role
  FROM public.user_roles
  WHERE user_id = _user_id
  LIMIT 1
$$;


ALTER FUNCTION "public"."get_user_role"("_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_maintenance_correction_notification"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  var_machine_name TEXT;
BEGIN
  IF (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'correction_requested') THEN
    SELECT name INTO var_machine_name FROM machines WHERE id = NEW.machine_id;
    
    -- Notify the technician
    INSERT INTO push_notifications (user_id, title, body, data)
    VALUES (
      NEW.performed_by,
      'Correção Solicitada: ' || COALESCE(var_machine_name, 'Máquina'),
      'O supervisor solicitou uma correção para a manutenção realizada. Motivo: ' || COALESCE(NEW.correction_notes, 'N/A'),
      jsonb_build_object('record_id', NEW.id, 'type', 'correction_requested')
    );
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_maintenance_correction_notification"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  BEGIN
    INSERT INTO public.profiles (id, full_name)
    VALUES (NEW.id, NEW.raw_user_meta_data ->> 'full_name');
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user: falha ao criar profile de % (%)', NEW.id, SQLERRM;
  END;

  BEGIN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'operator');
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user: falha ao criar role de % (%)', NEW.id, SQLERRM;
  END;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_parameter_alert_notification"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  rec_user RECORD;
  var_machine_id UUID;
  var_machine_name TEXT;
  var_machine_code TEXT;
  var_email TEXT;
BEGIN
  SELECT mr.machine_id, m.name, m.code INTO var_machine_id, var_machine_name, var_machine_code
  FROM maintenance_records mr
  JOIN machines m ON m.id = mr.machine_id
  WHERE mr.id = NEW.execution_id;

  FOR rec_user IN
    SELECT user_id, email_enabled, push_enabled
    FROM user_notification_settings
    WHERE 'tpm_alerts' = ANY(notification_types)
  LOOP
    IF rec_user.push_enabled THEN
      INSERT INTO push_notifications (user_id, title, body, data)
      VALUES (
        rec_user.user_id,
        'Desvio de Parâmetro: ' || var_machine_code,
        'A máquina ' || var_machine_name || ' apresentou desvio no parâmetro ' || NEW.parameter_name || '. Valor: ' || NEW.recorded_value,
        jsonb_build_object('execution_id', NEW.execution_id, 'type', 'parameter_alert')
      );
    END IF;

    IF rec_user.email_enabled THEN
      SELECT email INTO var_email FROM auth.users WHERE id = rec_user.user_id;

      IF var_email IS NOT NULL THEN
        INSERT INTO tpm_notification_queue (machine_id, channel, severity, recipient, payload)
        VALUES (
          var_machine_id,
          'email',
          NEW.severity,
          var_email,
          jsonb_build_object(
            'type', 'parameter_deviation',
            'execution_id', NEW.execution_id,
            'parameter', NEW.parameter_name,
            'recorded_value', NEW.recorded_value,
            'recommended_range', NEW.recommended_range,
            'machine_name', var_machine_name,
            'machine_code', var_machine_code
          )
        );
      END IF;
    END IF;
  END LOOP;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_parameter_alert_notification: falha ao notificar (%)', SQLERRM;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_parameter_alert_notification"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_tpm_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_tpm_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."has_any_active_role"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND is_active = true
  );
$$;


ALTER FUNCTION "public"."has_any_active_role"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
      AND is_active = true
  )
$$;


ALTER FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_sheet_view_count"("sheet_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    UPDATE public.technical_sheets 
    SET view_count = view_count + 1 
    WHERE id = sheet_id;
END;
$$;


ALTER FUNCTION "public"."increment_sheet_view_count"("sheet_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_technical_sheet_version"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF (
    OLD.title IS DISTINCT FROM NEW.title OR 
    OLD.machine_settings IS DISTINCT FROM NEW.machine_settings OR
    OLD.settings_ranges IS DISTINCT FROM NEW.settings_ranges OR
    OLD.ink_specifications IS DISTINCT FROM NEW.ink_specifications OR
    OLD.tooling_specifications IS DISTINCT FROM NEW.tooling_specifications OR
    OLD.gap_specifications IS DISTINCT FROM NEW.gap_specifications OR
    OLD.challenges_notes IS DISTINCT FROM NEW.challenges_notes OR
    OLD.failure_scenarios IS DISTINCT FROM NEW.failure_scenarios OR
    OLD.quality_requirements IS DISTINCT FROM NEW.quality_requirements
  ) THEN
    NEW.version = OLD.version + 1;
    NEW.updated_at = now();
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."increment_technical_sheet_version"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."insert_csp_report_dedup"("p_document_uri" "text", "p_referrer" "text", "p_violated_directive" "text", "p_effective_directive" "text", "p_original_policy" "text", "p_blocked_uri" "text", "p_source_file" "text", "p_line_number" integer, "p_column_number" integer, "p_status_code" integer, "p_disposition" "text", "p_user_agent" "text", "p_raw" "jsonb") RETURNS boolean
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    -- Serializa só inserts da MESMA assinatura; relatórios distintos não se
    -- bloqueiam. Lock de transação: libera sozinho no fim da chamada RPC.
    PERFORM pg_advisory_xact_lock(hashtextextended(concat_ws('|',
        coalesce(p_document_uri, ''),
        coalesce(p_violated_directive, ''),
        coalesce(p_blocked_uri, ''),
        coalesce(p_source_file, ''),
        coalesce(p_disposition, '')
    ), 0));

    IF EXISTS (
        SELECT 1 FROM public.csp_violation_reports
        WHERE document_uri IS NOT DISTINCT FROM p_document_uri
          AND violated_directive IS NOT DISTINCT FROM p_violated_directive
          AND blocked_uri IS NOT DISTINCT FROM p_blocked_uri
          AND source_file IS NOT DISTINCT FROM p_source_file
          AND disposition IS NOT DISTINCT FROM p_disposition
          AND created_at > now() - INTERVAL '1 hour'
    ) THEN
        RETURN FALSE;
    END IF;

    INSERT INTO public.csp_violation_reports (
        document_uri, referrer, violated_directive, effective_directive,
        original_policy, blocked_uri, source_file, line_number,
        column_number, status_code, disposition, user_agent, raw
    ) VALUES (
        p_document_uri, p_referrer, p_violated_directive, p_effective_directive,
        p_original_policy, p_blocked_uri, p_source_file, p_line_number,
        p_column_number, p_status_code, p_disposition, p_user_agent, p_raw
    );
    RETURN TRUE;
END;
$$;


ALTER FUNCTION "public"."insert_csp_report_dedup"("p_document_uri" "text", "p_referrer" "text", "p_violated_directive" "text", "p_effective_directive" "text", "p_original_policy" "text", "p_blocked_uri" "text", "p_source_file" "text", "p_line_number" integer, "p_column_number" integer, "p_status_code" integer, "p_disposition" "text", "p_user_agent" "text", "p_raw" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_staff"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role IN ('coordinator','manager','admin')
  );
$$;


ALTER FUNCTION "public"."is_staff"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."log_job_status_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    actor_id UUID;
BEGIN
    -- Try to get current user ID from metadata or auth.uid()
    actor_id := auth.uid();

    IF (OLD.status IS DISTINCT FROM NEW.status) THEN
        INSERT INTO public.audit_log (
            entity_type,
            entity_id,
            action,
            old_values,
            new_values,
            actor_id,
            metadata
        ) VALUES (
            'job',
            NEW.id,
            'status_change',
            jsonb_build_object('status', OLD.status),
            jsonb_build_object('status', NEW.status),
            actor_id,
            jsonb_build_object(
                'job_code', NEW.code,
                'client', NEW.client,
                'product', NEW.product
            )
        );

        -- Also create a notification for relevant users (this is a simple version, 
        -- usually we would target specific roles or the job creator)
        -- For now, we notify the actor if they are not the one who changed it (realtime sync)
        -- Or just create a system notification record
        INSERT INTO public.push_notifications (
            user_id,
            title,
            body,
            status,
            data
        )
        SELECT 
            p.user_id,
            'Status de Job Alterado',
            format('O job %s (%s) mudou de %s para %s', NEW.code, NEW.client, OLD.status, NEW.status),
            'pending',
            jsonb_build_object(
                'type', 'job_status_update',
                'job_id', NEW.id,
                'old_status', OLD.status,
                'new_status', NEW.status,
                'severity', 'info'
            )
        FROM public.user_roles p -- Simple way to broadcast to admins/managers
        WHERE p.role IN ('admin', 'manager');
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."log_job_status_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."log_role_changes"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    actor_id uuid;
    actor_email text;
BEGIN
    actor_id := auth.uid();
    SELECT email INTO actor_email FROM auth.users WHERE id = actor_id;
    
    INSERT INTO public.audit_log (
        entity_type,
        entity_id,
        action,
        actor_id,
        actor_email,
        old_data,
        new_data,
        changed_fields
    ) VALUES (
        'user_role',
        NEW.user_id::text,
        CASE WHEN TG_OP = 'INSERT' THEN 'CREATE' ELSE 'UPDATE' END,
        actor_id,
        actor_email,
        CASE WHEN TG_OP = 'UPDATE' THEN row_to_json(OLD)::jsonb ELSE NULL END,
        row_to_json(NEW)::jsonb,
        CASE WHEN TG_OP = 'UPDATE' THEN ARRAY['role', 'is_active'] ELSE ARRAY['all'] END
    );
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."log_role_changes"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."log_security_violation"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    INSERT INTO public.security_events (event_type, description, metadata)
    VALUES ('RLS_VIOLATION', 'Tentativa de operação não autorizada na tabela ' || TG_TABLE_NAME, 
            jsonb_build_object('user_id', auth.uid(), 'operation', TG_OP));
    RETURN NULL;
END;
$$;


ALTER FUNCTION "public"."log_security_violation"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."log_technical_sheet_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    INSERT INTO public.technical_sheet_audit_logs (technical_sheet_id, user_id, action, changes)
    VALUES (
        COALESCE(NEW.id, OLD.id),
        auth.uid(),
        TG_OP,
        jsonb_build_object(
            'old', to_jsonb(OLD),
            'new', to_jsonb(NEW)
        )
    );
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."log_technical_sheet_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_loss_risk"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  v_base_url text := app_private.runtime_config_get('functions_base_url');
BEGIN
  IF (NEW.severity = 'critical' OR NEW.alert_type = 'out_of_range') THEN
    IF coalesce(v_base_url, '') = '' THEN
      RAISE WARNING 'runtime_config.functions_base_url não configurado — alerta de risco de perda não notificado';
    ELSE
      BEGIN
        PERFORM
          net.http_post(
            url := v_base_url || '/send-loss-risk-alert',
            headers := jsonb_build_object(
              'Content-Type', 'application/json',
              'x-cron-secret', coalesce(app_private.runtime_config_get('cron_secret'), ''),
              'Authorization', 'Bearer ' || coalesce(app_private.runtime_config_get('service_role_key'), '')
            ),
            body := jsonb_build_object(
              'record', row_to_json(NEW),
              'event_type', 'INSERT'
            )
          );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'notify_loss_risk: falha ao notificar (%)', SQLERRM;
      END;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_loss_risk"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_packaging_defect_critical"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_task RECORD;
  v_order TEXT;
  v_client TEXT;
BEGIN
  IF NEW.severity NOT IN ('critical', 'high') AND NEW.decision <> 'rework' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_task FROM public.packaging_tasks WHERE id = NEW.packaging_task_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  SELECT order_number, client INTO v_order, v_client
    FROM public.jobs WHERE id = v_task.job_id;

  INSERT INTO public.push_notifications (user_id, title, body, status, data)
  SELECT DISTINCT ur.user_id,
         CASE WHEN NEW.decision = 'rework'
              THEN 'Retrabalho gerado pela embalagem'
              ELSE 'Defeito crítico na triagem' END,
         format('Pedido %s (%s) · %s · %s peça(s) · severidade: %s',
                COALESCE(v_order, '—'), COALESCE(v_client, '—'),
                NEW.defect_type, NEW.quantity, NEW.severity),
         'pending',
         jsonb_build_object(
           'type', 'packaging_defect',
           'task_id', NEW.packaging_task_id,
           'defect_id', NEW.id,
           'decision', NEW.decision,
           'severity', NEW.severity,
           'route', '/packaging?task=' || NEW.packaging_task_id::text,
           'severity_ui', CASE WHEN NEW.severity = 'critical' THEN 'critical' ELSE 'warning' END
         )
  FROM public.user_roles ur
  WHERE ur.role IN ('coordinator', 'manager')
    AND ur.is_active = true;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_packaging_defect_critical"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_packaging_task_created"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_order TEXT;
  v_client TEXT;
BEGIN
  SELECT order_number, client INTO v_order, v_client
    FROM public.jobs WHERE id = NEW.job_id;

  INSERT INTO public.push_notifications (user_id, title, body, status, data)
  SELECT DISTINCT ur.user_id,
         'Nova tarefa de embalagem',
         format('Pedido %s (%s) chegou ao setor de manuseio · %s peça(s)',
                COALESCE(v_order, '—'), COALESCE(v_client, '—'), COALESCE(NEW.received_quantity, 0)),
         'pending',
         jsonb_build_object(
           'type', 'packaging_task_created',
           'task_id', NEW.id,
           'job_id', NEW.job_id,
           'route', '/packaging?task=' || NEW.id::text,
           'severity', 'info'
         )
  FROM public.user_roles ur
  WHERE ur.role IN ('coordinator', 'manager')
    AND ur.is_active = true;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_packaging_task_created"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_tpm_email"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  payload JSONB;
BEGIN
  payload := jsonb_build_object(
    'event_type', TG_OP,
    'record', row_to_json(NEW)
  );
  
  -- Use net.http_post if extension is available, otherwise this is just for reference
  -- In Lovable/Supabase environments, we typically use Database Webhooks in the UI
  -- but we can also set up a trigger if we have the net extension.
  -- For this project, I'll assume standard webhook setup or standard trigger logic.
  
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_tpm_email"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."on_job_cancelled_hold_packaging"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
    UPDATE public.packaging_tasks
    SET status = 'on_hold', updated_at = now()
    WHERE job_id = NEW.id
      AND status NOT IN ('ready_to_ship');
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."on_job_cancelled_hold_packaging"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."on_job_finished_create_packaging_task"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'finished') THEN
    INSERT INTO public.packaging_tasks (job_id, status, received_quantity)
    VALUES (
      NEW.id,
      'pending',
      COALESCE(NEW.produced_quantity, NEW.quantity, 0)
    )
    ON CONFLICT (job_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."on_job_finished_create_packaging_task"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."on_packaging_defect_create_rework_job"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_task RECORD;
  v_job RECORD;
  v_new_order_number TEXT;
  v_reason TEXT;
BEGIN
  IF NEW.decision <> 'rework' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_task FROM public.packaging_tasks WHERE id = NEW.packaging_task_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  SELECT * INTO v_job FROM public.jobs WHERE id = v_task.job_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  -- Evitar duplicidade: se já existe um job filho para esta task+defeito, não recria
  IF EXISTS (
    SELECT 1 FROM public.jobs
    WHERE parent_job_id = v_job.id
      AND rework_reason LIKE 'RETRABALHO-EMB:' || NEW.id::text || '%'
  ) THEN
    RETURN NEW;
  END IF;

  v_new_order_number := v_job.order_number || '-RW-' || substr(NEW.id::text, 1, 6);
  v_reason := 'RETRABALHO-EMB:' || NEW.id::text
    || ' | Defeito: ' || NEW.defect_type
    || ' | Severidade: ' || NEW.severity
    || COALESCE(' | Obs: ' || NEW.notes, '');

  INSERT INTO public.jobs (
    order_number, client, product, quantity, technique_id,
    machine_id, estimated_duration, status, priority,
    gravure_color, product_category_id, parent_job_id, rework_reason, notes
  ) VALUES (
    v_new_order_number,
    v_job.client,
    v_job.product,
    NEW.quantity,
    v_job.technique_id,
    v_job.machine_id,
    GREATEST(30, COALESCE(v_job.estimated_duration, 60) * NEW.quantity / NULLIF(v_job.quantity, 0)),
    'queue',
    'high',
    v_job.gravure_color,
    v_job.product_category_id,
    v_job.id,
    v_reason,
    'Gerado automaticamente pelo setor de Manuseio e Embalagem'
  );

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."on_packaging_defect_create_rework_job"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."on_packaging_ready_create_shipment"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_exists BOOLEAN;
  v_client TEXT;
BEGIN
  IF (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'ready_to_ship') THEN
    -- Evitar duplicidade: só cria se o job ainda não tem shipment
    SELECT EXISTS(SELECT 1 FROM public.shipments WHERE job_id = NEW.job_id) INTO v_exists;
    IF NOT v_exists THEN
      SELECT client INTO v_client FROM public.jobs WHERE id = NEW.job_id;
      INSERT INTO public.shipments (job_id, status, destination, notes)
      VALUES (
        NEW.job_id,
        'pending',
        v_client,
        'Criado automaticamente após conclusão do manuseio e embalagem'
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."on_packaging_ready_create_shipment"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."packaging_task_sla_status"("_created_at" timestamp with time zone, "_started_at" timestamp with time zone, "_status" "text", "_sla_triage" numeric, "_sla_packaging" numeric, "_sla_total" numeric, "_warn_pct" numeric) RETURNS TABLE("elapsed_hours" numeric, "sla_hours" numeric, "progress_pct" numeric, "level" "text")
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_elapsed NUMERIC;
  v_sla NUMERIC;
  v_pct NUMERIC;
BEGIN
  -- SLA por estágio
  IF _status = 'pending' THEN
    v_sla := _sla_triage;
    v_elapsed := EXTRACT(EPOCH FROM (now() - _created_at)) / 3600.0;
  ELSIF _status = 'in_triage' THEN
    v_sla := _sla_triage;
    v_elapsed := EXTRACT(EPOCH FROM (now() - COALESCE(_started_at, _created_at))) / 3600.0;
  ELSIF _status = 'packaging' THEN
    v_sla := _sla_packaging;
    v_elapsed := EXTRACT(EPOCH FROM (now() - COALESCE(_started_at, _created_at))) / 3600.0;
  ELSE
    v_sla := _sla_total;
    v_elapsed := EXTRACT(EPOCH FROM (now() - _created_at)) / 3600.0;
  END IF;

  v_pct := CASE WHEN v_sla > 0 THEN (v_elapsed / v_sla) * 100 ELSE 0 END;

  elapsed_hours := ROUND(v_elapsed::numeric, 2);
  sla_hours := v_sla;
  progress_pct := ROUND(v_pct::numeric, 1);
  level := CASE
    WHEN _status IN ('ready_to_ship','on_hold') THEN 'ok'
    WHEN v_pct >= 100 THEN 'overdue'
    WHEN v_pct >= _warn_pct THEN 'warning'
    ELSE 'ok'
  END;
  RETURN NEXT;
END;
$$;


ALTER FUNCTION "public"."packaging_task_sla_status"("_created_at" timestamp with time zone, "_started_at" timestamp with time zone, "_status" "text", "_sla_triage" numeric, "_sla_packaging" numeric, "_sla_total" numeric, "_warn_pct" numeric) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."process_audit_log_hashing"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
    last_hash text;
BEGIN
    -- Obter o hash do registro anterior para encadeamento
    SELECT hash INTO last_hash 
    FROM public.audit_log 
    ORDER BY created_at DESC, id DESC 
    LIMIT 1;
    
    NEW.previous_hash := COALESCE(last_hash, 'GENESIS');
    NEW.hash := public.calculate_audit_hash(NEW);
    
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."process_audit_log_hashing"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."process_tpm_notifications_cron"() RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
    notif RECORD;
BEGIN
    -- Esta função seria chamada pelo pg_cron ou via Edge Function
    -- Por simplicidade e segurança no Lovable, usaremos uma Edge Function
    -- que é disparada por um cron externo ou agendador interno.
    NULL;
END;
$$;


ALTER FUNCTION "public"."process_tpm_notifications_cron"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."purge_old_logs"() RETURNS TABLE("table_name" "text", "deleted_count" bigint)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_deleted BIGINT;
BEGIN
  DELETE FROM public.rate_limit_logs WHERE created_at < now() - INTERVAL '7 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  table_name := 'rate_limit_logs'; deleted_count := v_deleted; RETURN NEXT;

  DELETE FROM public.login_audit WHERE created_at < now() - INTERVAL '90 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  table_name := 'login_audit'; deleted_count := v_deleted; RETURN NEXT;

  DELETE FROM public.security_events WHERE created_at < now() - INTERVAL '180 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  table_name := 'security_events'; deleted_count := v_deleted; RETURN NEXT;

  DELETE FROM public.webhook_logs WHERE created_at < now() - INTERVAL '30 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  table_name := 'webhook_logs'; deleted_count := v_deleted; RETURN NEXT;

  DELETE FROM public.error_logs WHERE created_at < now() - INTERVAL '30 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  table_name := 'error_logs'; deleted_count := v_deleted; RETURN NEXT;

  DELETE FROM public.geo_blocking_logs WHERE created_at < now() - INTERVAL '60 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  table_name := 'geo_blocking_logs'; deleted_count := v_deleted; RETURN NEXT;

  DELETE FROM public.push_notifications
    WHERE created_at < now() - INTERVAL '60 days'
      AND status IN ('sent', 'delivered', 'failed');
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  table_name := 'push_notifications'; deleted_count := v_deleted; RETURN NEXT;

  DELETE FROM public.query_telemetry WHERE created_at < now() - INTERVAL '14 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  table_name := 'query_telemetry'; deleted_count := v_deleted; RETURN NEXT;

  DELETE FROM public.telemetry_traces WHERE created_at < now() - INTERVAL '14 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  table_name := 'telemetry_traces'; deleted_count := v_deleted; RETURN NEXT;

  DELETE FROM public.edge_health_history WHERE captured_at < now() - INTERVAL '30 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  table_name := 'edge_health_history'; deleted_count := v_deleted; RETURN NEXT;

  -- tabela pode não existir em ambientes onde 20261001152000 ainda não rodou
  IF to_regclass('public.csp_violation_reports') IS NOT NULL THEN
    DELETE FROM public.csp_violation_reports WHERE created_at < now() - INTERVAL '14 days';
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    table_name := 'csp_violation_reports'; deleted_count := v_deleted; RETURN NEXT;
  END IF;

  RETURN;
END;
$$;


ALTER FUNCTION "public"."purge_old_logs"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rate_limit_check_and_record"("p_endpoint" "text", "p_user_id" "uuid", "p_user_email" "text", "p_ip" "inet", "p_max" integer, "p_window_seconds" integer) RETURNS integer
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_key text;
  v_count int;
  v_window_start timestamptz := now() - make_interval(secs => p_window_seconds);
BEGIN
  -- Serializa a seção crítica por identidade dentro do endpoint.
  IF p_user_id IS NOT NULL THEN
    v_key := 'user_id:' || p_user_id::text;
  ELSIF p_user_email IS NOT NULL THEN
    v_key := 'user_email:' || p_user_email;
  ELSE
    v_key := 'ip:' || coalesce(p_ip::text, '0.0.0.0');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_endpoint || '|' || v_key));

  SELECT count(*) INTO v_count
  FROM public.rate_limit_logs
  WHERE endpoint = p_endpoint
    AND created_at >= v_window_start
    AND (
      (p_user_id IS NOT NULL AND user_id = p_user_id)
      OR (p_user_id IS NULL AND p_user_email IS NOT NULL AND user_email = p_user_email)
      OR (p_user_id IS NULL AND p_user_email IS NULL AND ip_address = coalesce(p_ip, '0.0.0.0'::inet))
    );

  IF v_count >= p_max THEN
    RETURN -1;
  END IF;

  INSERT INTO public.rate_limit_logs (
    endpoint, ip_address, user_id, user_email,
    request_count, window_start, window_end, is_blocked
  ) VALUES (
    p_endpoint,
    coalesce(p_ip, '0.0.0.0'::inet), -- coluna é NOT NULL
    p_user_id,
    p_user_email,
    1,
    v_window_start,
    now(),
    false
  );

  RETURN v_count;
END;
$$;


ALTER FUNCTION "public"."rate_limit_check_and_record"("p_endpoint" "text", "p_user_id" "uuid", "p_user_email" "text", "p_ip" "inet", "p_max" integer, "p_window_seconds" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rate_limit_check_and_record_pair"("p_per_ip_endpoint" "text", "p_ip" "inet", "p_per_ip_max" integer, "p_global_endpoint" "text", "p_global_max" integer, "p_window_seconds" integer) RETURNS integer
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_window_start timestamptz := now() - make_interval(secs => p_window_seconds);
  v_per_ip_count int;
  v_global_count int;
BEGIN
  -- Ordem de locks fixa (per-IP → global) para todos os callers.
  PERFORM pg_advisory_xact_lock(hashtext(
    p_per_ip_endpoint || '|ip:' || coalesce(p_ip::text, '0.0.0.0')));
  PERFORM pg_advisory_xact_lock(hashtext(
    p_global_endpoint || '|ip:0.0.0.0'));

  SELECT count(*) INTO v_per_ip_count
  FROM public.rate_limit_logs
  WHERE endpoint = p_per_ip_endpoint
    AND created_at >= v_window_start
    AND user_id IS NULL
    AND user_email IS NULL
    AND ip_address = coalesce(p_ip, '0.0.0.0'::inet);
  IF v_per_ip_count >= p_per_ip_max THEN
    RETURN 1;
  END IF;

  SELECT count(*) INTO v_global_count
  FROM public.rate_limit_logs
  WHERE endpoint = p_global_endpoint
    AND created_at >= v_window_start
    AND user_id IS NULL
    AND user_email IS NULL
    AND ip_address = '0.0.0.0'::inet;
  IF v_global_count >= p_global_max THEN
    RETURN 2;
  END IF;

  INSERT INTO public.rate_limit_logs (
    endpoint, ip_address, request_count, window_start, window_end, is_blocked
  ) VALUES
    (p_per_ip_endpoint, coalesce(p_ip, '0.0.0.0'::inet), 1, v_window_start, now(), false),
    (p_global_endpoint, '0.0.0.0'::inet, 1, v_window_start, now(), false);

  RETURN 0;
END;
$$;


ALTER FUNCTION "public"."rate_limit_check_and_record_pair"("p_per_ip_endpoint" "text", "p_ip" "inet", "p_per_ip_max" integer, "p_global_endpoint" "text", "p_global_max" integer, "p_window_seconds" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."refresh_operator_rankings"("p_type" "text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
    -- Lógica para calcular e inserir/atualizar rankings baseada em logs de produção
END;
$$;


ALTER FUNCTION "public"."refresh_operator_rankings"("p_type" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rollback_inventory_stock"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
    IF (OLD.type = 'IN') THEN
        UPDATE public.inventory_items 
        SET current_stock = current_stock - OLD.quantity,
            updated_at = now()
        WHERE id = OLD.item_id;
    ELSIF (OLD.type = 'OUT') THEN
        UPDATE public.inventory_items 
        SET current_stock = current_stock + OLD.quantity,
            updated_at = now()
        WHERE id = OLD.item_id;
    -- ADJUST não tem rollback automático óbvio pois mudou para um valor absoluto
    END IF;
    RETURN OLD;
END;
$$;


ALTER FUNCTION "public"."rollback_inventory_stock"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rollup_cron_p95_daily"("_days" integer DEFAULT 2) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_rows INTEGER := 0;
  r RECORD;
  v_baseline NUMERIC;
  v_drift NUMERIC;
  v_days INTEGER;
  v_already BOOLEAN;
BEGIN
  INSERT INTO public.cron_p95_daily (day, jobid, jobname, samples, p95_ms, avg_ms, max_ms, failure_rate_pct)
  SELECT
    (h.captured_at AT TIME ZONE 'UTC')::date AS day,
    h.jobid,
    MAX(h.jobname) AS jobname,
    COUNT(*)::int AS samples,
    ROUND(percentile_cont(0.95) WITHIN GROUP (ORDER BY h.last_duration_ms))::int AS p95_ms,
    ROUND(AVG(h.last_duration_ms))::int AS avg_ms,
    MAX(h.last_duration_ms)::int AS max_ms,
    ROUND(
      100.0 * COUNT(*) FILTER (WHERE COALESCE(h.consecutive_failures, 0) > 0) / NULLIF(COUNT(*), 0),
      2
    ) AS failure_rate_pct
  FROM public.cron_health_history h
  WHERE h.captured_at >= (now() - make_interval(days => GREATEST(_days, 1)))
  GROUP BY 1, 2
  ON CONFLICT (jobid, day) DO UPDATE SET
    jobname = EXCLUDED.jobname,
    samples = EXCLUDED.samples,
    p95_ms = EXCLUDED.p95_ms,
    avg_ms = EXCLUDED.avg_ms,
    max_ms = EXCLUDED.max_ms,
    failure_rate_pct = EXCLUDED.failure_rate_pct,
    updated_at = now();

  GET DIAGNOSTICS v_rows = ROW_COUNT;

  DELETE FROM public.cron_p95_daily WHERE day < (now() - INTERVAL '365 days')::date;

  -- Detecção de degradação sustentada: p95 do dia corrente vs. mediana histórica.
  FOR r IN
    SELECT * FROM public.cron_p95_daily
    WHERE day = (now() AT TIME ZONE 'UTC')::date
      AND p95_ms IS NOT NULL
      AND samples >= 3
  LOOP
    SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY p95_ms), COUNT(*)
      INTO v_baseline, v_days
      FROM public.cron_p95_daily
     WHERE jobid = r.jobid
       AND day < r.day
       AND p95_ms IS NOT NULL;

    CONTINUE WHEN v_days IS NULL OR v_days < 3 OR v_baseline IS NULL OR v_baseline <= 0;

    v_drift := ROUND(((r.p95_ms - v_baseline) / v_baseline) * 100, 0);
    CONTINUE WHEN v_drift < 50;

    SELECT EXISTS (
      SELECT 1 FROM public.push_notifications pn
      WHERE pn.created_at > now() - INTERVAL '24 hours'
        AND pn.data->>'type' = 'cron_p95_degradation'
        AND pn.data->>'jobid' = r.jobid::text
    ) INTO v_already;

    CONTINUE WHEN v_already;

    INSERT INTO public.push_notifications (user_id, title, body, status, data)
    SELECT DISTINCT ur.user_id,
           'Rotina automática mais lenta que o normal',
           format('%s está %s%% mais lenta hoje (p95 %sms vs. mediana histórica %sms).',
                  COALESCE(r.jobname, 'job ' || r.jobid::text),
                  v_drift::int, r.p95_ms, ROUND(v_baseline)::int),
           'pending',
           jsonb_build_object(
             'type', 'cron_p95_degradation',
             'jobid', r.jobid,
             'jobname', r.jobname,
             'drift_pct', v_drift,
             'p95_ms', r.p95_ms,
             'baseline_ms', ROUND(v_baseline)::int,
             'route', '/admin/monitoring',
             'severity', 'warning'
           )
    FROM public.user_roles ur
    WHERE ur.role IN ('coordinator', 'manager')
      AND ur.is_active = true;
  END LOOP;

  RETURN v_rows;
END;
$$;


ALTER FUNCTION "public"."rollup_cron_p95_daily"("_days" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_tpm_checklist_snapshot"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
    checklist_data JSONB;
BEGIN
    -- Se o snapshot já existir, não sobrescrevemos para manter a versão original da execução
    IF NEW.checklist_snapshot IS NULL THEN
        SELECT jsonb_agg(items) INTO checklist_data
        FROM (
            SELECT description, is_critical, requires_photo, requires_measurement, measurement_unit, min_value, max_value
            FROM public.maintenance_checklist_items
            WHERE checklist_id = (
                SELECT id FROM public.maintenance_checklists 
                WHERE maintenance_type_id = NEW.maintenance_type_id 
                LIMIT 1
            )
            ORDER BY item_order
        ) items;
        
        NEW.checklist_snapshot = checklist_data;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."save_tpm_checklist_snapshot"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."snapshot_cron_health"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron'
    AS $$
DECLARE
  j RECORD;
  r RECORD;
  fails INTEGER;
  inserted INTEGER := 0;
  already_alerted BOOLEAN;
  v_expected INTEGER;
  v_stale BOOLEAN;
BEGIN
  FOR j IN SELECT c.jobid, c.jobname, c.schedule, c.active FROM cron.job c LOOP
    SELECT d.status, d.start_time, d.end_time, d.return_message
      INTO r
      FROM cron.job_run_details d
     WHERE d.jobid = j.jobid
     ORDER BY d.start_time DESC
     LIMIT 1;

    SELECT COUNT(*) INTO fails
      FROM (
        SELECT d.status,
               SUM(CASE WHEN d.status = 'succeeded' THEN 1 ELSE 0 END)
                 OVER (ORDER BY d.start_time DESC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS ok_seen
          FROM cron.job_run_details d
         WHERE d.jobid = j.jobid
         ORDER BY d.start_time DESC
         LIMIT 50
      ) s
     WHERE s.ok_seen = 0 AND s.status <> 'succeeded';

    v_expected := public.cron_expected_interval_minutes(j.schedule);

    -- Silenciosa: rotina ativa que não executa há mais de 3x o intervalo esperado
    -- (mínimo de 30 min de tolerância para evitar falsos positivos).
    v_stale := COALESCE(j.active, false)
      AND v_expected IS NOT NULL
      AND (
        r.start_time IS NULL
        OR r.start_time < now() - make_interval(mins => GREATEST(v_expected * 3, 30))
      );

    INSERT INTO public.cron_health_history (
      jobid, jobname, schedule, active, last_status, last_run,
      last_duration_ms, consecutive_failures, last_error,
      is_stale, expected_interval_minutes
    ) VALUES (
      j.jobid, j.jobname, j.schedule, j.active,
      r.status,
      r.start_time,
      CASE WHEN r.start_time IS NULL THEN NULL
           ELSE GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(r.end_time, now()) - r.start_time)) * 1000)::int END,
      COALESCE(fails, 0),
      CASE WHEN r.status IS DISTINCT FROM 'succeeded' THEN left(COALESCE(r.return_message, ''), 500) ELSE NULL END,
      COALESCE(v_stale, false),
      v_expected
    );
    inserted := inserted + 1;

    IF COALESCE(fails, 0) >= 3 THEN
      SELECT EXISTS (
        SELECT 1 FROM public.push_notifications pn
        WHERE pn.created_at > now() - INTERVAL '6 hours'
          AND pn.data->>'type' = 'cron_failure'
          AND pn.data->>'jobid' = j.jobid::text
      ) INTO already_alerted;

      IF NOT already_alerted THEN
        INSERT INTO public.push_notifications (user_id, title, body, status, data)
        SELECT DISTINCT ur.user_id,
               'Rotina automática falhando',
               format('%s falhou %s ciclos consecutivos. Último erro: %s',
                      COALESCE(j.jobname, 'job ' || j.jobid::text),
                      COALESCE(fails, 0),
                      COALESCE(left(r.return_message, 160), 'sem detalhes')),
               'pending',
               jsonb_build_object(
                 'type', 'cron_failure',
                 'jobid', j.jobid,
                 'jobname', j.jobname,
                 'consecutive_failures', COALESCE(fails, 0),
                 'route', '/admin/monitoring',
                 'severity', 'critical'
               )
        FROM public.user_roles ur
        WHERE ur.role IN ('coordinator', 'manager')
          AND ur.is_active = true;
      END IF;
    END IF;

    IF v_stale THEN
      SELECT EXISTS (
        SELECT 1 FROM public.push_notifications pn
        WHERE pn.created_at > now() - INTERVAL '12 hours'
          AND pn.data->>'type' = 'cron_stale'
          AND pn.data->>'jobid' = j.jobid::text
      ) INTO already_alerted;

      IF NOT already_alerted THEN
        INSERT INTO public.push_notifications (user_id, title, body, status, data)
        SELECT DISTINCT ur.user_id,
               'Rotina automática silenciosa',
               format('%s não executa desde %s (esperado a cada %s min).',
                      COALESCE(j.jobname, 'job ' || j.jobid::text),
                      COALESCE(to_char(r.start_time, 'DD/MM HH24:MI'), 'nunca'),
                      v_expected),
               'pending',
               jsonb_build_object(
                 'type', 'cron_stale',
                 'jobid', j.jobid,
                 'jobname', j.jobname,
                 'expected_interval_minutes', v_expected,
                 'route', '/admin/monitoring',
                 'severity', 'warning'
               )
        FROM public.user_roles ur
        WHERE ur.role IN ('coordinator', 'manager')
          AND ur.is_active = true;
      END IF;
    END IF;
  END LOOP;

  DELETE FROM public.cron_health_history WHERE captured_at < now() - INTERVAL '90 days';

  RETURN inserted;
END;
$$;


ALTER FUNCTION "public"."snapshot_cron_health"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trigger_auto_promotion"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  v_base_url text := app_private.runtime_config_get('functions_base_url');
BEGIN
  IF coalesce(v_base_url, '') = '' THEN
    RAISE WARNING 'runtime_config.functions_base_url não configurado — auto-promotion imediato ignorado';
    RETURN NEW;
  END IF;
  BEGIN
    PERFORM net.http_post(
      url := v_base_url || '/auto-promote-jobs',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', coalesce(app_private.runtime_config_get('cron_secret'), ''),
        'Authorization', 'Bearer ' || coalesce(app_private.runtime_config_get('service_role_key'), '')
      ),
      body := '{}'::jsonb
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'trigger_auto_promotion: falha ao notificar (%)', SQLERRM;
  END;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."trigger_auto_promotion"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trigger_send_tpm_email"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  v_base_url text := app_private.runtime_config_get('functions_base_url');
BEGIN
  IF coalesce(v_base_url, '') = '' THEN
    RAISE WARNING 'runtime_config.functions_base_url não configurado — webhook TPM ignorado neste ambiente';
    RETURN NEW;
  END IF;
  BEGIN
    PERFORM
      net.http_post(
        url := v_base_url || '/send-tpm-email',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', coalesce(app_private.runtime_config_get('cron_secret'), ''),
          'Authorization', 'Bearer ' || coalesce(app_private.runtime_config_get('service_role_key'), '')
        ),
        body := jsonb_build_object(
          'event_type', 'INSERT',
          'record', row_to_json(NEW)
        )::jsonb
      );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'trigger_send_tpm_email: falha ao notificar (%)', SQLERRM;
  END;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."trigger_send_tpm_email"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_inventory_stock"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    IF (NEW.type = 'IN') THEN
        UPDATE public.inventory_items 
        SET current_stock = current_stock + NEW.quantity,
            updated_at = now()
        WHERE id = NEW.item_id;
    ELSIF (NEW.type = 'OUT') THEN
        UPDATE public.inventory_items 
        SET current_stock = current_stock - NEW.quantity,
            updated_at = now()
        WHERE id = NEW.item_id;
    ELSIF (NEW.type = 'ADJUST') THEN
        UPDATE public.inventory_items 
        SET current_stock = NEW.quantity, -- In ADJUST, we set the absolute value
            updated_at = now()
        WHERE id = NEW.item_id;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_inventory_stock"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
NEW.updated_at = now();
RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_inventory_stock"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_current_stock NUMERIC;
    v_item_name TEXT;
BEGIN
    IF (NEW.type = 'OUT') THEN
        SELECT current_stock, name INTO v_current_stock, v_item_name
        FROM public.inventory_items
        WHERE id = NEW.item_id;

        IF v_current_stock < NEW.quantity THEN
            RAISE EXCEPTION 'Estoque insuficiente para o item %: solicitado %, disponível %', v_item_name, NEW.quantity, v_current_stock;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."validate_inventory_stock"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_job_cancel_reason"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF NEW.status = 'cancelled' AND (NEW.cancel_reason IS NULL OR trim(NEW.cancel_reason) = '') THEN
    RAISE EXCEPTION 'cancel_reason é obrigatório ao cancelar um job';
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."validate_job_cancel_reason"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_job_rework_depth"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
DECLARE
  parent_parent_id UUID;
BEGIN
  IF NEW.parent_job_id IS NOT NULL THEN
    SELECT parent_job_id INTO parent_parent_id
    FROM public.jobs
    WHERE id = NEW.parent_job_id;
    IF parent_parent_id IS NOT NULL THEN
      RAISE EXCEPTION 'Cadeia de rework não pode ter mais de 2 níveis (pai já tem pai)';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."validate_job_rework_depth"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_packaging_loss_reason"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF NEW.received_quantity > 0
     AND NEW.rejected_quantity IS NOT NULL
     AND NEW.rejected_quantity::numeric / NEW.received_quantity::numeric > 0.05
     AND (NEW.loss_reason IS NULL OR trim(NEW.loss_reason) = '')
  THEN
    RAISE EXCEPTION 'loss_reason é obrigatório quando rejeição supera 5%% da quantidade recebida';
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."validate_packaging_loss_reason"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_stock_before_movement"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    IF NEW.quantity < 0 THEN
        IF (SELECT current_stock FROM public.inventory_items WHERE id = NEW.item_id) < ABS(NEW.quantity) THEN
            RAISE EXCEPTION 'Saldo insuficiente em estoque para o item %', NEW.item_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."validate_stock_before_movement"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."verify_audit_chain"() RETURNS TABLE("total_records" bigint, "verified_count" bigint, "broken_count" bigint, "is_integral" boolean)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    rec RECORD;
    prev_h text := 'GENESIS';
    v_total bigint := 0;
    v_verified bigint := 0;
    v_broken bigint := 0;
    calc_h text;
BEGIN
    FOR rec IN SELECT * FROM public.audit_log ORDER BY created_at ASC, id ASC LOOP
        v_total := v_total + 1;
        
        -- Verificar se o previous_hash bate com o hash calculado do anterior
        IF rec.previous_hash != prev_h THEN
            v_broken := v_broken + 1;
        ELSE
            -- Re-calcular o hash do registro atual e comparar
            calc_h := public.calculate_audit_hash(rec);
            IF rec.hash != calc_h THEN
                v_broken := v_broken + 1;
            ELSE
                v_verified := v_verified + 1;
            END IF;
        END IF;
        
        prev_h := rec.hash;
    END LOOP;
    
    RETURN QUERY SELECT v_total, v_verified, v_broken, (v_broken = 0);
END;
$$;


ALTER FUNCTION "public"."verify_audit_chain"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."verify_audit_chain"("_limit" integer DEFAULT 1000) RETURNS TABLE("total_records" bigint, "verified" bigint, "broken" bigint, "first_broken_id" "uuid")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  _rec RECORD;
  _expected TEXT;
  _total BIGINT := 0;
  _ok BIGINT := 0;
  _bad BIGINT := 0;
  _first_bad UUID := NULL;
BEGIN
  IF NOT (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator') OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager')) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  FOR _rec IN
    SELECT * FROM public.audit_log
    ORDER BY created_at ASC, id ASC
    LIMIT _limit
  LOOP
    _total := _total + 1;
    _expected := public.compute_audit_hash(
      _rec.entity_type, _rec.entity_id, _rec.action, _rec.actor_id,
      _rec.old_data, _rec.new_data, _rec.previous_hash, _rec.created_at
    );
    IF _expected = _rec.hash THEN
      _ok := _ok + 1;
    ELSE
      _bad := _bad + 1;
      IF _first_bad IS NULL THEN _first_bad := _rec.id; END IF;
    END IF;
  END LOOP;

  RETURN QUERY SELECT _total, _ok, _bad, _first_bad;
END;
$$;


ALTER FUNCTION "public"."verify_audit_chain"("_limit" integer) OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "app_private"."runtime_config" (
    "key" "text" NOT NULL,
    "value" "text" NOT NULL
);


ALTER TABLE "app_private"."runtime_config" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."abc_activities" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "cost_driver" "text" NOT NULL,
    "technique_id" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."abc_activities" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."abc_activity_rates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "activity_id" "uuid" NOT NULL,
    "cost_pool_id" "uuid" NOT NULL,
    "rate_per_unit" numeric(10,4) DEFAULT 0 NOT NULL,
    "period_start" "date" NOT NULL,
    "period_end" "date" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."abc_activity_rates" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."abc_cost_pools" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "pool_type" "text" NOT NULL,
    "monthly_budget" numeric(12,2) DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."abc_cost_pools" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."abc_job_costs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "job_id" "uuid" NOT NULL,
    "activity_id" "uuid" NOT NULL,
    "cost_pool_id" "uuid" NOT NULL,
    "driver_quantity" numeric(10,2) DEFAULT 0 NOT NULL,
    "unit_rate" numeric(10,4) DEFAULT 0 NOT NULL,
    "total_cost" numeric(12,2) DEFAULT 0 NOT NULL,
    "calculated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."abc_job_costs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."archived_jobs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_number" "text" NOT NULL,
    "client" "text" NOT NULL,
    "product" "text" NOT NULL,
    "quantity" integer NOT NULL,
    "technique_id" "text" NOT NULL,
    "machine_id" "uuid",
    "scheduled_date" "date",
    "start_time" time without time zone,
    "end_time" time without time zone,
    "estimated_duration" integer DEFAULT 60 NOT NULL,
    "status" "text" DEFAULT 'queue'::"text" NOT NULL,
    "gravure_color" "text",
    "notes" "text",
    "actual_start_time" timestamp with time zone,
    "actual_end_time" timestamp with time zone,
    "lost_pieces" integer DEFAULT 0,
    "priority" "text" DEFAULT 'medium'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "production_photos" "text"[] DEFAULT '{}'::"text"[],
    "produced_quantity" integer DEFAULT 0,
    "product_category_id" "uuid",
    "delay_reason" "text",
    "rework_reason" "text",
    "loss_category" "text",
    "sort_order" integer DEFAULT 0,
    "operator_id" "uuid",
    "shipment_id" "uuid",
    "shipping_status" "text",
    "parent_job_id" "uuid",
    "archived_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "children" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    CONSTRAINT "check_job_times" CHECK (("end_time" >= "start_time")),
    CONSTRAINT "jobs_priority_check" CHECK (("priority" = ANY (ARRAY['low'::"text", 'medium'::"text", 'high'::"text", 'urgent'::"text"]))),
    CONSTRAINT "jobs_quantity_positive" CHECK (("quantity" >= 0)),
    CONSTRAINT "jobs_status_check" CHECK (("status" = ANY (ARRAY['queue'::"text", 'ready'::"text", 'scheduled'::"text", 'production'::"text", 'finished'::"text", 'paused'::"text", 'cancelled'::"text", 'delayed'::"text", 'rework'::"text", 'buffer'::"text", 'packaging'::"text"]))),
    CONSTRAINT "lost_pieces_non_negative" CHECK (("lost_pieces" >= 0)),
    CONSTRAINT "produced_quantity_non_negative" CHECK (("produced_quantity" >= 0)),
    CONSTRAINT "quantity_non_negative" CHECK (("quantity" >= 0))
);


ALTER TABLE "public"."archived_jobs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."backup_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "backup_id" "text" NOT NULL,
    "tables_backed_up" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."backup_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."bitrix24_field_mappings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "mapping_type" "text" NOT NULL,
    "source_key" "text" NOT NULL,
    "target_key" "text" NOT NULL,
    "priority" integer DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."bitrix24_field_mappings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."bitrix24_oauth_states" (
    "state" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."bitrix24_oauth_states" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."bitrix24_oauth_tokens" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "access_token" "text" NOT NULL,
    "refresh_token" "text" NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."bitrix24_oauth_tokens" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."bitrix24_sync_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "sync_type" "text" NOT NULL,
    "status" "text" NOT NULL,
    "jobs_synced" integer DEFAULT 0,
    "jobs_failed" integer DEFAULT 0,
    "error_message" "text",
    "details" "jsonb" DEFAULT '{}'::"jsonb",
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completed_at" timestamp with time zone,
    "triggered_by" "text" DEFAULT 'manual'::"text",
    CONSTRAINT "bitrix24_sync_history_status_check" CHECK (("status" = ANY (ARRAY['success'::"text", 'partial'::"text", 'error'::"text"]))),
    CONSTRAINT "bitrix24_sync_history_sync_type_check" CHECK (("sync_type" = ANY (ARRAY['pull'::"text", 'push'::"text", 'webhook'::"text"])))
);


ALTER TABLE "public"."bitrix24_sync_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."blocked_ips" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ip_address" "inet" NOT NULL,
    "reason" "text" NOT NULL,
    "blocked_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone,
    "is_permanent" boolean DEFAULT false NOT NULL,
    "blocked_by" "uuid",
    "unblocked_at" timestamp with time zone,
    "unblocked_by" "uuid",
    "request_count_at_block" integer,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."blocked_ips" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."business_config" (
    "key" "text" NOT NULL,
    "value" "jsonb" NOT NULL,
    "description" "text",
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "updated_by" "uuid"
);


ALTER TABLE "public"."business_config" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."chat_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "sender_id" "uuid" NOT NULL,
    "sender_name" "text" NOT NULL,
    "message" "text" NOT NULL,
    "channel" "text" DEFAULT 'general'::"text" NOT NULL,
    "is_read" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."chat_messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cron_health_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "jobid" bigint NOT NULL,
    "jobname" "text",
    "schedule" "text",
    "active" boolean,
    "last_status" "text",
    "last_run" timestamp with time zone,
    "last_duration_ms" integer,
    "consecutive_failures" integer DEFAULT 0 NOT NULL,
    "last_error" "text",
    "captured_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_stale" boolean DEFAULT false NOT NULL,
    "expected_interval_minutes" integer
);


ALTER TABLE "public"."cron_health_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cron_p95_daily" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "day" "date" NOT NULL,
    "jobid" bigint NOT NULL,
    "jobname" "text",
    "samples" integer DEFAULT 0 NOT NULL,
    "p95_ms" integer,
    "avg_ms" integer,
    "max_ms" integer,
    "failure_rate_pct" numeric(5,2) DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."cron_p95_daily" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."csp_violation_reports" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "document_uri" "text",
    "referrer" "text",
    "violated_directive" "text",
    "effective_directive" "text",
    "original_policy" "text",
    "blocked_uri" "text",
    "source_file" "text",
    "line_number" integer,
    "column_number" integer,
    "status_code" integer,
    "disposition" "text",
    "user_agent" "text",
    "raw" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."csp_violation_reports" OWNER TO "postgres";


COMMENT ON TABLE "public"."csp_violation_reports" IS 'Relatórios de violação de CSP coletados pela edge function csp-report (report-uri). Sem policy de INSERT: apenas service role grava.';



CREATE TABLE IF NOT EXISTS "public"."daily_summaries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "date" "date" NOT NULL,
    "summary_type" "text" NOT NULL,
    "data" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."daily_summaries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."dashboard_layouts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "layout" "jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."dashboard_layouts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."dashboard_presets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "dashboard_id" "text" NOT NULL,
    "filters" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "is_default" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."dashboard_presets" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."document_versions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "document_id" "uuid" NOT NULL,
    "version" integer NOT NULL,
    "file_url" "text" NOT NULL,
    "file_name" "text" NOT NULL,
    "file_size" integer DEFAULT 0 NOT NULL,
    "change_notes" "text",
    "uploaded_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."document_versions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."edge_health_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "status" "text" NOT NULL,
    "checks" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "latency_ms" integer,
    "source" "text" DEFAULT 'health-monitor'::"text" NOT NULL,
    "captured_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "edge_health_history_status_check" CHECK (("status" = ANY (ARRAY['pass'::"text", 'warn'::"text", 'fail'::"text"])))
);


ALTER TABLE "public"."edge_health_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."efficiency_alert_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "alert_type" "text" NOT NULL,
    "severity" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text" NOT NULL,
    "technique_id" "text",
    "machine_id" "uuid",
    "detected_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "resolved_at" timestamp with time zone,
    "resolved_by" "uuid",
    "resolution_notes" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."efficiency_alert_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."energy_alerts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "machine_id" "uuid",
    "alert_type" "text" NOT NULL,
    "threshold_value" numeric NOT NULL,
    "current_value" numeric NOT NULL,
    "severity" "text" DEFAULT 'warning'::"text" NOT NULL,
    "message" "text" NOT NULL,
    "is_resolved" boolean DEFAULT false NOT NULL,
    "resolved_at" timestamp with time zone,
    "resolved_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."energy_alerts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."energy_consumption" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "machine_id" "uuid",
    "recorded_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "consumption_kwh" numeric DEFAULT 0 NOT NULL,
    "power_factor" numeric,
    "voltage" numeric,
    "current_amps" numeric,
    "peak_demand_kw" numeric,
    "cost_per_kwh" numeric DEFAULT 0.65,
    "total_cost" numeric,
    "reading_type" "text" DEFAULT 'automatic'::"text" NOT NULL,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."energy_consumption" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."energy_targets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "machine_id" "uuid",
    "technique_id" "text",
    "target_type" "text" NOT NULL,
    "target_value" numeric NOT NULL,
    "period_start" "date" NOT NULL,
    "period_end" "date" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."energy_targets" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."error_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "message" "text" NOT NULL,
    "stack" "text",
    "component_name" "text",
    "url" "text",
    "user_id" "uuid",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."error_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."feature_flags" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "is_enabled" boolean DEFAULT false,
    "rules" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."feature_flags" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."gamification_rewards" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "cost_points" integer NOT NULL,
    "icon" "text" DEFAULT 'star'::"text",
    "color_class" "text",
    "stock" integer DEFAULT '-1'::integer,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."gamification_rewards" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."geo_blocking_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ip_address" "inet" NOT NULL,
    "country_code" "text",
    "country_name" "text",
    "action" "text" NOT NULL,
    "user_agent" "text",
    "request_path" "text",
    "user_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "geo_blocking_logs_action_check" CHECK (("action" = ANY (ARRAY['blocked'::"text", 'allowed'::"text"])))
);


ALTER TABLE "public"."geo_blocking_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."geo_blocking_rules" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "country_code" "text" NOT NULL,
    "country_name" "text" NOT NULL,
    "is_blocked" boolean DEFAULT true NOT NULL,
    "block_type" "text" DEFAULT 'block'::"text" NOT NULL,
    "reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    CONSTRAINT "geo_blocking_rules_block_type_check" CHECK (("block_type" = ANY (ARRAY['block'::"text", 'allow'::"text"])))
);


ALTER TABLE "public"."geo_blocking_rules" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."geo_blocking_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "is_enabled" boolean DEFAULT false NOT NULL,
    "mode" "text" DEFAULT 'blocklist'::"text" NOT NULL,
    "log_blocked_attempts" boolean DEFAULT true NOT NULL,
    "block_unknown_countries" boolean DEFAULT false NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    CONSTRAINT "geo_blocking_settings_mode_check" CHECK (("mode" = ANY (ARRAY['blocklist'::"text", 'allowlist'::"text"]))),
    CONSTRAINT "geo_blocking_settings_mode_chk" CHECK (("mode" = ANY (ARRAY['blocklist'::"text", 'allowlist'::"text"])))
);


ALTER TABLE "public"."geo_blocking_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."inventory_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "category" "text" NOT NULL,
    "current_stock" numeric DEFAULT 0 NOT NULL,
    "unit" "text" NOT NULL,
    "min_stock_level" numeric DEFAULT 0 NOT NULL,
    "location" "text",
    "specification" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "price_per_unit" numeric DEFAULT 0,
    "daily_usage_avg" numeric DEFAULT 0,
    "days_of_supply" integer DEFAULT 0,
    CONSTRAINT "check_positive_stock" CHECK (("current_stock" >= (0)::numeric)),
    CONSTRAINT "inventory_stock_positive" CHECK (("current_stock" >= (0)::numeric)),
    CONSTRAINT "stock_non_negative" CHECK (("current_stock" >= (0)::numeric))
);


ALTER TABLE "public"."inventory_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."inventory_movements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "item_id" "uuid",
    "user_id" "uuid",
    "type" "text" NOT NULL,
    "quantity" numeric NOT NULL,
    "reason" "text",
    "job_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "from_location" "text",
    "to_location" "text"
);


ALTER TABLE "public"."inventory_movements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ip_allowlist" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ip_address" "inet" NOT NULL,
    "description" "text",
    "is_global" boolean DEFAULT false NOT NULL,
    "user_id" "uuid",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone,
    "is_active" boolean DEFAULT true NOT NULL,
    CONSTRAINT "ip_or_global" CHECK ((("is_global" = true) OR ("user_id" IS NOT NULL)))
);


ALTER TABLE "public"."ip_allowlist" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."job_status_audit" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "job_id" "uuid" NOT NULL,
    "old_status" "text",
    "new_status" "text",
    "old_produced_quantity" integer,
    "new_produced_quantity" integer,
    "old_lost_pieces" integer,
    "new_lost_pieces" integer,
    "changed_by" "uuid",
    "changed_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."job_status_audit" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."job_status_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "job_id" "uuid" NOT NULL,
    "previous_status" "text",
    "new_status" "text" NOT NULL,
    "changed_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."job_status_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."jobs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_number" "text" NOT NULL,
    "client" "text" NOT NULL,
    "product" "text" NOT NULL,
    "quantity" integer NOT NULL,
    "technique_id" "text" NOT NULL,
    "machine_id" "uuid",
    "scheduled_date" "date",
    "start_time" time without time zone,
    "end_time" time without time zone,
    "estimated_duration" integer DEFAULT 60 NOT NULL,
    "status" "text" DEFAULT 'queue'::"text" NOT NULL,
    "gravure_color" "text",
    "notes" "text",
    "actual_start_time" timestamp with time zone,
    "actual_end_time" timestamp with time zone,
    "lost_pieces" integer DEFAULT 0,
    "priority" "text" DEFAULT 'medium'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "production_photos" "text"[] DEFAULT '{}'::"text"[],
    "produced_quantity" integer DEFAULT 0,
    "product_category_id" "uuid",
    "delay_reason" "text",
    "rework_reason" "text",
    "loss_category" "text",
    "sort_order" integer DEFAULT 0,
    "operator_id" "uuid",
    "shipment_id" "uuid",
    "shipping_status" "text",
    "parent_job_id" "uuid",
    "cancel_reason" "text",
    CONSTRAINT "check_job_times" CHECK (("end_time" >= "start_time")),
    CONSTRAINT "jobs_priority_check" CHECK (("priority" = ANY (ARRAY['low'::"text", 'medium'::"text", 'high'::"text", 'urgent'::"text"]))),
    CONSTRAINT "jobs_quantity_positive" CHECK (("quantity" >= 0)),
    CONSTRAINT "jobs_status_check" CHECK (("status" = ANY (ARRAY['queue'::"text", 'ready'::"text", 'scheduled'::"text", 'production'::"text", 'finished'::"text", 'paused'::"text", 'cancelled'::"text", 'delayed'::"text", 'rework'::"text", 'buffer'::"text", 'packaging'::"text"]))),
    CONSTRAINT "lost_pieces_non_negative" CHECK (("lost_pieces" >= 0)),
    CONSTRAINT "produced_quantity_non_negative" CHECK (("produced_quantity" >= 0)),
    CONSTRAINT "quantity_non_negative" CHECK (("quantity" >= 0))
);


ALTER TABLE "public"."jobs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."kpi_alerts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "machine_id" "uuid",
    "metric_name" "text" NOT NULL,
    "metric_value" double precision NOT NULL,
    "threshold" double precision NOT NULL,
    "severity" "text",
    "is_resolved" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "kpi_alerts_severity_check" CHECK (("severity" = ANY (ARRAY['WARNING'::"text", 'CRITICAL'::"text"])))
);


ALTER TABLE "public"."kpi_alerts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."login_audit" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "user_email" "text" NOT NULL,
    "ip_address" "inet",
    "user_agent" "text",
    "login_status" "text" NOT NULL,
    "failure_reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."login_audit" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."login_lockouts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "identifier" "text" NOT NULL,
    "identifier_type" "text" NOT NULL,
    "failed_attempts" integer DEFAULT 0 NOT NULL,
    "last_failed_at" timestamp with time zone,
    "locked_until" timestamp with time zone,
    "lockout_count" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "login_lockouts_identifier_type_check" CHECK (("identifier_type" = ANY (ARRAY['email'::"text", 'ip'::"text"])))
);


ALTER TABLE "public"."login_lockouts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."lot_components" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "lot_id" "uuid" NOT NULL,
    "component_lot_id" "uuid",
    "material_id" "uuid",
    "component_name" "text" NOT NULL,
    "quantity_used" numeric DEFAULT 0 NOT NULL,
    "unit" "text" DEFAULT 'un'::"text",
    "supplier" "text",
    "batch_number" "text",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."lot_components" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."lot_movements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "lot_id" "uuid" NOT NULL,
    "movement_type" "text" NOT NULL,
    "quantity" integer NOT NULL,
    "from_location" "text",
    "to_location" "text",
    "job_id" "uuid",
    "performed_by" "uuid",
    "performed_by_name" "text",
    "reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."lot_movements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."lot_quality_inspections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "lot_id" "uuid" NOT NULL,
    "inspection_type" "text" NOT NULL,
    "result" "text" NOT NULL,
    "inspector_id" "uuid",
    "inspector_name" "text",
    "sample_size" integer,
    "defects_found" integer DEFAULT 0,
    "notes" "text",
    "photos" "text"[] DEFAULT '{}'::"text"[],
    "inspected_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."lot_quality_inspections" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."machine_downtime" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "machine_id" "uuid" NOT NULL,
    "job_id" "uuid",
    "downtime_type" "text" NOT NULL,
    "start_time" timestamp with time zone DEFAULT "now"() NOT NULL,
    "end_time" timestamp with time zone,
    "reason" "text",
    "operator_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "machine_downtime_downtime_type_check" CHECK (("downtime_type" = ANY (ARRAY['setup'::"text", 'maintenance'::"text", 'breakdown'::"text", 'idle'::"text", 'other'::"text"])))
);


ALTER TABLE "public"."machine_downtime" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."machine_event_audit" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "machine_id" "uuid" NOT NULL,
    "event_type" "text" NOT NULL,
    "old_value" "text",
    "new_value" "text",
    "performed_by" "uuid",
    "performed_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."machine_event_audit" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."machine_health_metrics" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "machine_id" "uuid" NOT NULL,
    "period_start" "date" NOT NULL,
    "period_end" "date" NOT NULL,
    "total_jobs" integer DEFAULT 0 NOT NULL,
    "total_produced" integer DEFAULT 0 NOT NULL,
    "total_losses" integer DEFAULT 0 NOT NULL,
    "total_production_hours" numeric(10,2) DEFAULT 0 NOT NULL,
    "maintenance_count" integer DEFAULT 0 NOT NULL,
    "corrective_maintenance_count" integer DEFAULT 0 NOT NULL,
    "avg_time_between_failures" numeric(10,2),
    "avg_repair_time" numeric(10,2),
    "oee_score" numeric(5,2),
    "calculated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."machine_health_metrics" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."machine_predictions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "machine_id" "uuid" NOT NULL,
    "prediction_type" "text" NOT NULL,
    "risk_score" numeric(5,2) NOT NULL,
    "confidence" numeric(5,2) NOT NULL,
    "predicted_failure_date" "date",
    "factors" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "recommendations" "text"[],
    "model_version" "text" DEFAULT 'v1.0'::"text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "acknowledged_by" "uuid",
    "acknowledged_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '7 days'::interval) NOT NULL
);


ALTER TABLE "public"."machine_predictions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."machines" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" "text" NOT NULL,
    "name" "text" NOT NULL,
    "technique_id" "text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."machines" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."maintenance_alerts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "schedule_id" "uuid" NOT NULL,
    "machine_id" "uuid" NOT NULL,
    "alert_type" "text" NOT NULL,
    "message" "text" NOT NULL,
    "is_read" boolean DEFAULT false NOT NULL,
    "is_resolved" boolean DEFAULT false NOT NULL,
    "resolved_by" "uuid",
    "resolved_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."maintenance_alerts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."maintenance_checklist_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "checklist_id" "uuid" NOT NULL,
    "item_order" integer DEFAULT 0 NOT NULL,
    "description" "text" NOT NULL,
    "is_critical" boolean DEFAULT false NOT NULL,
    "requires_photo" boolean DEFAULT false NOT NULL,
    "requires_measurement" boolean DEFAULT false NOT NULL,
    "measurement_unit" "text",
    "min_value" numeric,
    "max_value" numeric,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."maintenance_checklist_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."maintenance_checklists" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "maintenance_type_id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "machine_category" "text",
    "version" integer DEFAULT 1,
    "technique_id" "text"
);


ALTER TABLE "public"."maintenance_checklists" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."maintenance_item_responses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "record_id" "uuid" NOT NULL,
    "checklist_item_id" "uuid" NOT NULL,
    "is_checked" boolean DEFAULT false NOT NULL,
    "measurement_value" numeric,
    "notes" "text",
    "photo_url" "text",
    "responded_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."maintenance_item_responses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."maintenance_records" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "schedule_id" "uuid" NOT NULL,
    "machine_id" "uuid" NOT NULL,
    "maintenance_type_id" "text" NOT NULL,
    "performed_by" "uuid",
    "performed_by_name" "text",
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completed_at" timestamp with time zone,
    "status" "text" DEFAULT 'in_progress'::"text" NOT NULL,
    "notes" "text",
    "photos" "text"[] DEFAULT '{}'::"text"[],
    "total_cost" numeric(10,2) DEFAULT 0,
    "downtime_minutes" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "approver_id" "uuid",
    "approved_at" timestamp with time zone,
    "signature_url" "text",
    "next_scheduled_date_after_approval" timestamp with time zone,
    "correction_notes" "text",
    "correction_deadline" timestamp with time zone,
    "checklist_snapshot" "jsonb",
    "technical_sheet_id" "uuid",
    "adjustment_parameters" "jsonb" DEFAULT '{}'::"jsonb",
    "checklist_version" integer,
    "technical_sheet_version" integer,
    "quality_responses" "jsonb" DEFAULT '[]'::"jsonb",
    "justification" "text",
    "override_justification" "text",
    "override_by" "uuid"
);


ALTER TABLE "public"."maintenance_records" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."maintenance_schedules" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "machine_id" "uuid" NOT NULL,
    "maintenance_type_id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "interval_days" integer DEFAULT 30 NOT NULL,
    "last_completed_at" timestamp with time zone,
    "next_due_at" timestamp with time zone NOT NULL,
    "estimated_duration_minutes" integer DEFAULT 60 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "maintenance_schedule_dates_valid" CHECK (("next_due_at" >= "created_at"))
);


ALTER TABLE "public"."maintenance_schedules" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."maintenance_types" (
    "id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "default_interval_days" integer DEFAULT 30 NOT NULL,
    "color" "text" DEFAULT '#3b82f6'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."maintenance_types" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."materials" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."materials" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."new_device_alerts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "device_id" "uuid",
    "ip_address" "inet",
    "user_agent" "text",
    "email_sent" boolean DEFAULT false NOT NULL,
    "email_sent_at" timestamp with time zone,
    "acknowledged" boolean DEFAULT false NOT NULL,
    "acknowledged_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."new_device_alerts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."operator_achievements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "operator_id" "uuid" NOT NULL,
    "achievement_type" "text" NOT NULL,
    "achievement_name" "text" NOT NULL,
    "description" "text",
    "icon" "text" DEFAULT 'trophy'::"text" NOT NULL,
    "points" integer DEFAULT 0 NOT NULL,
    "achieved_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "period_start" "date",
    "period_end" "date",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."operator_achievements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."operator_goals" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "operator_id" "uuid" NOT NULL,
    "goal_type" "text" NOT NULL,
    "target_value" numeric NOT NULL,
    "period_start" "date" NOT NULL,
    "period_end" "date" NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "valid_goal_type" CHECK (("goal_type" = ANY (ARRAY['efficiency'::"text", 'jobs_completed'::"text", 'pieces_produced'::"text", 'loss_rate'::"text"]))),
    CONSTRAINT "valid_period" CHECK (("period_end" >= "period_start"))
);


ALTER TABLE "public"."operator_goals" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."operator_machines" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "operator_id" "uuid" NOT NULL,
    "machine_id" "uuid" NOT NULL,
    "assigned_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "assigned_by" "uuid"
);


ALTER TABLE "public"."operator_machines" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."operator_rankings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "operator_id" "uuid" NOT NULL,
    "ranking_type" "text" NOT NULL,
    "period_start" "date" NOT NULL,
    "period_end" "date" NOT NULL,
    "position" integer NOT NULL,
    "total_points" integer DEFAULT 0 NOT NULL,
    "total_produced" integer DEFAULT 0 NOT NULL,
    "efficiency_rate" numeric DEFAULT 0,
    "quality_rate" numeric DEFAULT 0,
    "calculated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."operator_rankings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."operator_skills" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "operator_id" "uuid" NOT NULL,
    "technique_id" "text" NOT NULL,
    "skill_level" "public"."skill_level" DEFAULT 'basic'::"public"."skill_level" NOT NULL,
    "certified_at" timestamp with time zone DEFAULT "now"(),
    "expires_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."operator_skills" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."operator_status_audit" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "operator_id" "uuid" NOT NULL,
    "operator_name" "text",
    "action" "text" NOT NULL,
    "performed_by" "uuid" NOT NULL,
    "performed_by_name" "text",
    "reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "operator_status_audit_action_check" CHECK (("action" = ANY (ARRAY['activated'::"text", 'deactivated'::"text", 'removed'::"text"])))
);


ALTER TABLE "public"."operator_status_audit" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."packaging_checklist_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "label" "text" NOT NULL,
    "description" "text",
    "is_required" boolean DEFAULT true NOT NULL,
    "item_order" integer DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."packaging_checklist_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."packaging_defects" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "packaging_task_id" "uuid" NOT NULL,
    "quantity" integer NOT NULL,
    "defect_type" "text" NOT NULL,
    "severity" "text" DEFAULT 'minor'::"text" NOT NULL,
    "decision" "text" DEFAULT 'discard'::"text" NOT NULL,
    "photo_url" "text",
    "reported_by" "uuid",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "packaging_defects_decision_check" CHECK (("decision" = ANY (ARRAY['rework'::"text", 'discard'::"text", 'accept_with_note'::"text"]))),
    CONSTRAINT "packaging_defects_defect_type_check" CHECK (("defect_type" = ANY (ARRAY['print_misalignment'::"text", 'color_deviation'::"text", 'scratch'::"text", 'contamination'::"text", 'wrong_material'::"text", 'dimensional'::"text", 'other'::"text"]))),
    CONSTRAINT "packaging_defects_quantity_check" CHECK (("quantity" > 0)),
    CONSTRAINT "packaging_defects_severity_check" CHECK (("severity" = ANY (ARRAY['minor'::"text", 'major'::"text", 'critical'::"text"])))
);


ALTER TABLE "public"."packaging_defects" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."packaging_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "package_types" "text"[] DEFAULT ARRAY['caixa'::"text", 'saco'::"text", 'envelope'::"text", 'pallet'::"text"] NOT NULL,
    "defect_reasons" "text"[] DEFAULT ARRAY['print_misalignment'::"text", 'color_deviation'::"text", 'scratch'::"text", 'contamination'::"text", 'wrong_material'::"text", 'dimensional'::"text", 'other'::"text"] NOT NULL,
    "weight_unit" "text" DEFAULT 'kg'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "sla_triage_hours" numeric DEFAULT 4 NOT NULL,
    "sla_packaging_hours" numeric DEFAULT 8 NOT NULL,
    "sla_total_hours" numeric DEFAULT 24 NOT NULL,
    "warning_threshold_pct" numeric DEFAULT 75 NOT NULL,
    CONSTRAINT "packaging_settings_weight_unit_check" CHECK (("weight_unit" = ANY (ARRAY['kg'::"text", 'g'::"text", 'lb'::"text"])))
);


ALTER TABLE "public"."packaging_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."packaging_sla_overrides" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "technique_id" "text",
    "client" "text",
    "sla_triage_hours" numeric DEFAULT 4 NOT NULL,
    "sla_packaging_hours" numeric DEFAULT 8 NOT NULL,
    "sla_total_hours" numeric DEFAULT 24 NOT NULL,
    "warning_threshold_pct" numeric DEFAULT 75 NOT NULL,
    "notes" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "packaging_sla_overrides_scope_check" CHECK ((("technique_id" IS NOT NULL) OR ("client" IS NOT NULL)))
);


ALTER TABLE "public"."packaging_sla_overrides" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."packaging_task_checklist" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "packaging_task_id" "uuid" NOT NULL,
    "item_id" "uuid" NOT NULL,
    "is_checked" boolean DEFAULT false NOT NULL,
    "notes" "text",
    "checked_by" "uuid",
    "checked_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."packaging_task_checklist" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."packaging_tasks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "job_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "assigned_to" "uuid",
    "received_quantity" integer DEFAULT 0 NOT NULL,
    "approved_quantity" integer DEFAULT 0 NOT NULL,
    "rejected_quantity" integer DEFAULT 0 NOT NULL,
    "package_type" "text",
    "packages_count" integer,
    "total_weight_kg" numeric(10,3),
    "started_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "delay_reason" "text",
    "delay_category" "text",
    "was_overdue_on_complete" boolean DEFAULT false NOT NULL,
    "loss_reason" "text",
    CONSTRAINT "packaging_tasks_approved_quantity_check" CHECK (("approved_quantity" >= 0)),
    CONSTRAINT "packaging_tasks_packages_count_check" CHECK ((("packages_count" IS NULL) OR (("packages_count" >= 0) AND ("packages_count" <= 500)))),
    CONSTRAINT "packaging_tasks_qty_sum" CHECK ((("approved_quantity" + "rejected_quantity") <= "received_quantity")),
    CONSTRAINT "packaging_tasks_received_quantity_check" CHECK (("received_quantity" >= 0)),
    CONSTRAINT "packaging_tasks_rejected_quantity_check" CHECK (("rejected_quantity" >= 0)),
    CONSTRAINT "packaging_tasks_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'in_triage'::"text", 'packaging'::"text", 'ready_to_ship'::"text", 'on_hold'::"text"]))),
    CONSTRAINT "packaging_tasks_total_weight_kg_check" CHECK ((("total_weight_kg" IS NULL) OR ("total_weight_kg" >= (0)::numeric))),
    CONSTRAINT "packaging_tasks_weight_per_package_check" CHECK ((("total_weight_kg" IS NULL) OR ("packages_count" IS NULL) OR ("packages_count" = 0) OR (("total_weight_kg" / ("packages_count")::numeric) <= (30)::numeric)))
);


ALTER TABLE "public"."packaging_tasks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."password_reset_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_email" "text" NOT NULL,
    "requested_by_name" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "reviewed_by" "uuid",
    "reviewed_by_name" "text",
    "reviewed_at" timestamp with time zone,
    "rejection_reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '24:00:00'::interval) NOT NULL,
    CONSTRAINT "password_reset_requests_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."password_reset_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pre_production_checklists" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "job_id" "uuid" NOT NULL,
    "checked_by" "uuid",
    "checked_by_name" "text",
    "material_verified" boolean DEFAULT false NOT NULL,
    "color_verified" boolean DEFAULT false NOT NULL,
    "machine_clean" boolean DEFAULT false NOT NULL,
    "tools_ready" boolean DEFAULT false NOT NULL,
    "notes" "text",
    "completed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "squeegee_passes" "text",
    "pressure" "text",
    "speed" "text",
    "temperature" "text",
    "technical_sheet_version" integer,
    "consumables_confirmed" "jsonb" DEFAULT '[]'::"jsonb"
);


ALTER TABLE "public"."pre_production_checklists" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."prediction_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "prediction_id" "uuid" NOT NULL,
    "machine_id" "uuid" NOT NULL,
    "predicted_risk_score" numeric(5,2) NOT NULL,
    "predicted_failure_date" "date",
    "actual_failure_date" "date",
    "was_accurate" boolean,
    "accuracy_notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "resolved_at" timestamp with time zone
);


ALTER TABLE "public"."prediction_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."product_categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."product_categories" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."production_losses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "job_id" "uuid" NOT NULL,
    "quantity" integer DEFAULT 1 NOT NULL,
    "operator_id" "uuid",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "shift" "text",
    "loss_type" "text" DEFAULT 'availability'::"text",
    CONSTRAINT "production_losses_loss_type_check" CHECK (("loss_type" = ANY (ARRAY['availability'::"text", 'performance'::"text", 'quality'::"text"]))),
    CONSTRAINT "production_losses_quantity_positive" CHECK (("quantity" >= 0))
);


ALTER TABLE "public"."production_losses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."production_lots" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "lot_number" "text" NOT NULL,
    "job_id" "uuid",
    "product_name" "text" NOT NULL,
    "quantity" integer DEFAULT 0 NOT NULL,
    "produced_quantity" integer DEFAULT 0 NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "production_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "expiration_date" "date",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."production_lots" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "full_name" "text",
    "avatar_url" "text",
    "phone" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."push_notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "title" "text" NOT NULL,
    "body" "text" NOT NULL,
    "icon" "text",
    "data" "jsonb" DEFAULT '{}'::"jsonb",
    "sent_at" timestamp with time zone,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."push_notifications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."push_subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "endpoint" "text" NOT NULL,
    "p256dh" "text" NOT NULL,
    "auth" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."push_subscriptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."qr_scan_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "job_id" "uuid" NOT NULL,
    "operator_id" "uuid" NOT NULL,
    "action" "text" NOT NULL,
    "scanned_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "device_info" "text",
    "notes" "text"
);


ALTER TABLE "public"."qr_scan_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."query_telemetry" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "operation" "text" NOT NULL,
    "table_name" "text",
    "rpc_name" "text",
    "duration_ms" integer DEFAULT 0 NOT NULL,
    "record_count" integer,
    "query_limit" integer,
    "query_offset" integer,
    "count_mode" "text",
    "severity" "text" DEFAULT 'normal'::"text" NOT NULL,
    "error_message" "text",
    "user_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."query_telemetry" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."rate_limit_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ip_address" "inet" NOT NULL,
    "endpoint" "text" NOT NULL,
    "user_id" "uuid",
    "user_email" "text",
    "request_count" integer DEFAULT 1 NOT NULL,
    "window_start" timestamp with time zone DEFAULT "now"() NOT NULL,
    "window_end" timestamp with time zone DEFAULT ("now"() + '00:01:00'::interval) NOT NULL,
    "is_blocked" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."rate_limit_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."rate_limit_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "endpoint_pattern" "text" NOT NULL,
    "max_requests" integer DEFAULT 100 NOT NULL,
    "window_seconds" integer DEFAULT 60 NOT NULL,
    "block_duration_minutes" integer DEFAULT 15 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."rate_limit_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."report_templates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "table_name" "text" NOT NULL,
    "columns" "text"[] NOT NULL,
    "filters" "jsonb" DEFAULT '{}'::"jsonb",
    "format_type" "text" DEFAULT 'pdf'::"text",
    "is_public" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."report_templates" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."reward_redemptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "reward_id" "uuid" NOT NULL,
    "points_spent" integer NOT NULL,
    "status" "text" DEFAULT 'pending'::"text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."reward_redemptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."rls_test_results" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "test_name" "text" NOT NULL,
    "table_name" "text" NOT NULL,
    "role" "text" NOT NULL,
    "operation" "text" NOT NULL,
    "passed" boolean NOT NULL,
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."rls_test_results" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."role_permissions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "role" "public"."app_role" NOT NULL,
    "permission" "text" NOT NULL,
    "resource" "text" NOT NULL,
    "action" "text" NOT NULL,
    "is_granted" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid"
);


ALTER TABLE "public"."role_permissions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."security_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_type" "text" NOT NULL,
    "severity" "text" DEFAULT 'info'::"text" NOT NULL,
    "user_id" "uuid",
    "user_email" "text",
    "ip_address" "inet",
    "user_agent" "text",
    "details" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."security_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."shift_checklist_templates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "items" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "machine_id" "uuid",
    "technique_id" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."shift_checklist_templates" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."shift_handover_checklist" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "handover_id" "uuid" NOT NULL,
    "item_description" "text" NOT NULL,
    "is_checked" boolean DEFAULT false NOT NULL,
    "checked_at" timestamp with time zone,
    "notes" "text",
    "item_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."shift_handover_checklist" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."shift_handovers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "shift_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "shift_type" "text" NOT NULL,
    "outgoing_operator_id" "uuid" NOT NULL,
    "incoming_operator_id" "uuid",
    "machine_id" "uuid",
    "status" "text" DEFAULT 'open'::"text" NOT NULL,
    "general_notes" "text",
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completed_at" timestamp with time zone,
    "accepted_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "shift_handovers_shift_type_check" CHECK (("shift_type" = ANY (ARRAY['morning'::"text", 'afternoon'::"text", 'night'::"text"]))),
    CONSTRAINT "shift_handovers_status_check" CHECK (("status" = ANY (ARRAY['open'::"text", 'pending_acceptance'::"text", 'completed'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."shift_handovers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."shift_occurrences" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "handover_id" "uuid" NOT NULL,
    "occurrence_type" "text" NOT NULL,
    "severity" "text" DEFAULT 'info'::"text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text" NOT NULL,
    "machine_id" "uuid",
    "job_id" "uuid",
    "occurred_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "resolution" "text",
    "resolved_at" timestamp with time zone,
    "resolved_by" "uuid",
    "photos" "text"[] DEFAULT '{}'::"text"[],
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "shift_occurrences_occurrence_type_check" CHECK (("occurrence_type" = ANY (ARRAY['incident'::"text", 'maintenance'::"text", 'quality'::"text", 'safety'::"text", 'production'::"text", 'other'::"text"]))),
    CONSTRAINT "shift_occurrences_severity_check" CHECK (("severity" = ANY (ARRAY['info'::"text", 'warning'::"text", 'error'::"text", 'critical'::"text"])))
);


ALTER TABLE "public"."shift_occurrences" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."shift_pending_tasks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "handover_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "priority" "text" DEFAULT 'medium'::"text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "machine_id" "uuid",
    "job_id" "uuid",
    "due_date" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "completed_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "shift_pending_tasks_priority_check" CHECK (("priority" = ANY (ARRAY['low'::"text", 'medium'::"text", 'high'::"text", 'critical'::"text"]))),
    CONSTRAINT "shift_pending_tasks_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'in_progress'::"text", 'completed'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."shift_pending_tasks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."shipments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "job_id" "uuid",
    "provider_id" "uuid",
    "tracking_code" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "origin" "text",
    "destination" "text",
    "estimated_delivery" timestamp with time zone,
    "actual_delivery" timestamp with time zone,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "freight_cost" numeric(10,2) DEFAULT 0,
    "insurance_cost" numeric(10,2) DEFAULT 0,
    "tax_cost" numeric(10,2) DEFAULT 0,
    "cost_currency" "text" DEFAULT 'BRL'::"text"
);


ALTER TABLE "public"."shipments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."shipping_providers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "contact_info" "text",
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."shipping_providers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."spc_alerts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "parameter_id" "uuid" NOT NULL,
    "measurement_id" "uuid",
    "alert_type" "text" NOT NULL,
    "severity" "text" DEFAULT 'warning'::"text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text" NOT NULL,
    "value" numeric,
    "is_acknowledged" boolean DEFAULT false NOT NULL,
    "acknowledged_by" "uuid",
    "acknowledged_at" timestamp with time zone,
    "resolution" "text",
    "resolved_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."spc_alerts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."spc_capability_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "parameter_id" "uuid" NOT NULL,
    "period_start" "date" NOT NULL,
    "period_end" "date" NOT NULL,
    "sample_count" integer NOT NULL,
    "mean" numeric NOT NULL,
    "std_deviation" numeric NOT NULL,
    "cp" numeric,
    "cpk" numeric,
    "pp" numeric,
    "ppk" numeric,
    "calculated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."spc_capability_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."spc_control_parameters" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "product_name" "text",
    "technique_id" "text",
    "machine_id" "uuid",
    "measurement_type" "text" NOT NULL,
    "unit" "text" DEFAULT 'mm'::"text" NOT NULL,
    "target_value" numeric NOT NULL,
    "upper_spec_limit" numeric NOT NULL,
    "lower_spec_limit" numeric NOT NULL,
    "upper_control_limit" numeric,
    "lower_control_limit" numeric,
    "sample_size" integer DEFAULT 5 NOT NULL,
    "frequency_minutes" integer DEFAULT 60 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."spc_control_parameters" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."spc_measurements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "parameter_id" "uuid" NOT NULL,
    "job_id" "uuid",
    "lot_id" "uuid",
    "sample_number" integer NOT NULL,
    "values" numeric[] NOT NULL,
    "mean_value" numeric NOT NULL,
    "range_value" numeric NOT NULL,
    "std_deviation" numeric,
    "is_in_control" boolean DEFAULT true NOT NULL,
    "out_of_control_type" "text",
    "operator_id" "uuid",
    "operator_name" "text",
    "notes" "text",
    "measured_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."spc_measurements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."system_metrics" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "collected_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "metrics" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL
);


ALTER TABLE "public"."system_metrics" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."technical_conversations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "title" "text" DEFAULT 'Nova conversa'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."technical_conversations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."technical_documents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "technical_sheet_id" "uuid",
    "title" "text" NOT NULL,
    "description" "text",
    "file_url" "text" NOT NULL,
    "file_name" "text" NOT NULL,
    "file_size" integer DEFAULT 0 NOT NULL,
    "file_type" "text" DEFAULT 'application/pdf'::"text" NOT NULL,
    "version" integer DEFAULT 1 NOT NULL,
    "is_current" boolean DEFAULT true NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "approved_by" "uuid",
    "approved_at" timestamp with time zone,
    "rejection_reason" "text",
    "uploaded_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "technical_documents_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."technical_documents" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."technical_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "conversation_id" "uuid" NOT NULL,
    "role" "text" NOT NULL,
    "content" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "technical_messages_role_check" CHECK (("role" = ANY (ARRAY['user'::"text", 'assistant'::"text"])))
);


ALTER TABLE "public"."technical_messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."technical_sheet_audit" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "technical_sheet_id" "uuid",
    "user_id" "uuid",
    "action" "text" NOT NULL,
    "previous_data" "jsonb",
    "new_data" "jsonb",
    "change_summary" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."technical_sheet_audit" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."technical_sheet_audit_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "technical_sheet_id" "uuid",
    "user_id" "uuid",
    "action" "text" NOT NULL,
    "changes" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."technical_sheet_audit_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."technical_sheet_favorites" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "technical_sheet_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."technical_sheet_favorites" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."technical_sheet_materials" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "technical_sheet_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "specification" "text",
    "quantity" "text",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "inventory_item_id" "uuid"
);


ALTER TABLE "public"."technical_sheet_materials" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."technical_sheet_steps" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "technical_sheet_id" "uuid" NOT NULL,
    "step_number" integer NOT NULL,
    "title" "text" NOT NULL,
    "description" "text" NOT NULL,
    "tips" "text",
    "warnings" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."technical_sheet_steps" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."technical_sheet_tips" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "technical_sheet_id" "uuid" NOT NULL,
    "tip_type" "text" DEFAULT 'tip'::"text" NOT NULL,
    "content" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."technical_sheet_tips" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."technical_sheet_versions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "sheet_id" "uuid" NOT NULL,
    "version_number" integer NOT NULL,
    "data" "jsonb" NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."technical_sheet_versions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."technical_sheets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "technique_id" "text" NOT NULL,
    "product_category_id" "uuid",
    "material_id" "uuid",
    "title" "text" NOT NULL,
    "description" "text",
    "estimated_time_minutes" integer,
    "recommended_machine_id" "uuid",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_by" "uuid",
    "updated_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "machine_settings" "jsonb" DEFAULT '{}'::"jsonb",
    "ink_specifications" "text",
    "tooling_specifications" "text",
    "version" integer DEFAULT 1,
    "settings_ranges" "jsonb" DEFAULT '{}'::"jsonb",
    "gap_specifications" "text",
    "challenges_notes" "text",
    "failure_scenarios" "text",
    "quality_requirements" "text",
    "quality_checklist" "jsonb" DEFAULT '[]'::"jsonb",
    "setup_instructions" "text",
    "consumables" "jsonb" DEFAULT '[]'::"jsonb",
    "status" "public"."sheet_status" DEFAULT 'draft'::"public"."sheet_status",
    "gold_standard_image_url" "text",
    "failure_standard_image_url" "text",
    "view_count" integer DEFAULT 0
);


ALTER TABLE "public"."technical_sheets" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."techniques" (
    "id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "short_name" "text" NOT NULL,
    "color" "text" DEFAULT '#3b82f6'::"text" NOT NULL,
    "setup_time" integer DEFAULT 10 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "low_threshold" integer DEFAULT 30,
    "medium_threshold" integer DEFAULT 70,
    "high_threshold" integer DEFAULT 90
);


ALTER TABLE "public"."techniques" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."telemetry_traces" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trace_id" "text" NOT NULL,
    "span_id" "text" NOT NULL,
    "parent_span_id" "text",
    "name" "text" NOT NULL,
    "service_name" "text" NOT NULL,
    "duration_ms" numeric,
    "status" "text",
    "attributes" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."telemetry_traces" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tpm_execution_alerts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "execution_id" "uuid" NOT NULL,
    "alert_type" "text" NOT NULL,
    "parameter_name" "text",
    "expected_range" "text",
    "actual_value" "text",
    "severity" "text" DEFAULT 'warning'::"text",
    "description" "text",
    "evidence_urls" "text"[] DEFAULT '{}'::"text"[],
    "resolved" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "is_critical" boolean DEFAULT false
);


ALTER TABLE "public"."tpm_execution_alerts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tpm_execution_audit_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "execution_id" "uuid" NOT NULL,
    "changed_by" "uuid",
    "field_name" "text" NOT NULL,
    "old_value" "text",
    "new_value" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."tpm_execution_audit_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tpm_execution_parts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "execution_id" "uuid",
    "part_name" "text" NOT NULL,
    "part_code" "text",
    "quantity" numeric DEFAULT 1,
    "unit" "text" DEFAULT 'un'::"text",
    "cost" numeric,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."tpm_execution_parts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tpm_execution_supplies" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "execution_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "quantity" "text" NOT NULL,
    "alternative_used" boolean DEFAULT false,
    "original_recommended_id" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."tpm_execution_supplies" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tpm_executions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "schedule_id" "uuid",
    "machine_id" "uuid",
    "technician_id" "uuid",
    "started_at" timestamp with time zone DEFAULT "now"(),
    "finished_at" timestamp with time zone,
    "duration_minutes" integer,
    "status" "text" DEFAULT 'in_progress'::"text",
    "notes" "text",
    "signature_url" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "checklist_version" integer,
    "checklist_snapshot" "jsonb",
    "technical_sheet_id" "uuid",
    "adjustment_parameters" "jsonb" DEFAULT '{}'::"jsonb",
    "technical_sheet_version" integer,
    "quality_checklist_results" "jsonb" DEFAULT '[]'::"jsonb",
    "failure_risk_detected" boolean DEFAULT false
);


ALTER TABLE "public"."tpm_executions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tpm_notification_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "machine_id" "uuid",
    "user_id" "uuid",
    "channel" "text" NOT NULL,
    "severity" "text" NOT NULL,
    "recipient" "text",
    "status" "text" NOT NULL,
    "error_message" "text",
    "payload" "jsonb",
    "sent_at" timestamp with time zone DEFAULT "now"(),
    "retry_attempts" integer DEFAULT 0,
    "last_retry_at" timestamp with time zone,
    "idempotency_key" "text",
    CONSTRAINT "tpm_notification_logs_status_check" CHECK (("status" = ANY (ARRAY['success'::"text", 'failure'::"text"])))
);


ALTER TABLE "public"."tpm_notification_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tpm_notification_queue" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "machine_id" "uuid",
    "template_id" "uuid",
    "channel" "text" NOT NULL,
    "severity" "text" NOT NULL,
    "recipient" "text" NOT NULL,
    "payload" "jsonb" DEFAULT '{}'::"jsonb",
    "status" "text" DEFAULT 'pending'::"text",
    "retry_count" integer DEFAULT 0,
    "max_retries" integer DEFAULT 3,
    "next_retry_at" timestamp with time zone DEFAULT "now"(),
    "error_log" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "processed_at" timestamp with time zone
);


ALTER TABLE "public"."tpm_notification_queue" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tpm_notification_templates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "channel" "text" NOT NULL,
    "severity" "text" NOT NULL,
    "subject" "text",
    "template_body" "text" NOT NULL,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "status" "text" DEFAULT 'published'::"text",
    "last_published_at" timestamp with time zone,
    CONSTRAINT "tpm_notification_templates_channel_check" CHECK (("channel" = ANY (ARRAY['email'::"text", 'whatsapp'::"text", 'push'::"text"]))),
    CONSTRAINT "tpm_notification_templates_severity_check" CHECK (("severity" = ANY (ARRAY['upcoming'::"text", 'due'::"text", 'overdue'::"text", 'critical'::"text"]))),
    CONSTRAINT "tpm_notification_templates_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'published'::"text"])))
);


ALTER TABLE "public"."tpm_notification_templates" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tpm_notification_templates_published" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "template_id" "uuid",
    "channel" "text" NOT NULL,
    "severity" "text" NOT NULL,
    "subject" "text",
    "template_body" "text" NOT NULL,
    "published_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."tpm_notification_templates_published" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tpm_parameter_alerts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "execution_id" "uuid",
    "parameter_name" "text" NOT NULL,
    "recorded_value" "text",
    "recommended_range" "text",
    "severity" "text" DEFAULT 'warning'::"text",
    "is_resolved" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "evidence_url" "text",
    "evidence_notes" "text",
    "evidence_files" "text"[],
    "risk_level" "text" DEFAULT 'medium'::"text",
    "is_critical" boolean DEFAULT false
);


ALTER TABLE "public"."tpm_parameter_alerts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tpm_severity_configs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "machine_id" "uuid",
    "severity" "text" NOT NULL,
    "days_threshold" integer DEFAULT 0,
    "message_override" "text",
    "is_enabled" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "tpm_severity_configs_severity_check" CHECK (("severity" = ANY (ARRAY['upcoming'::"text", 'due'::"text", 'overdue'::"text", 'critical'::"text"])))
);


ALTER TABLE "public"."tpm_severity_configs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_devices" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "device_fingerprint" "text" NOT NULL,
    "ip_address" "inet",
    "user_agent" "text",
    "browser_name" "text",
    "os_name" "text",
    "device_type" "text" DEFAULT 'desktop'::"text",
    "city" "text",
    "country" "text",
    "is_trusted" boolean DEFAULT false NOT NULL,
    "first_seen_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_seen_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."user_devices" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_favorites" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "favorites" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."user_favorites" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_mfa_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "totp_enabled" boolean DEFAULT false NOT NULL,
    "totp_verified_at" timestamp with time zone,
    "backup_codes_generated_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."user_mfa_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_notification_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "email_enabled" boolean DEFAULT true,
    "push_enabled" boolean DEFAULT true,
    "whatsapp_enabled" boolean DEFAULT false,
    "whatsapp_number" "text",
    "notification_types" "text"[] DEFAULT ARRAY['upcoming'::"text", 'due'::"text", 'overdue'::"text", 'critical'::"text"],
    "machine_filters" "uuid"[] DEFAULT ARRAY[]::"uuid"[],
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "event_configs" "jsonb" DEFAULT '{"awaiting_correction": {"email": true, "in_app": true}, "critical_item_approved": {"email": false, "in_app": true}}'::"jsonb"
);


ALTER TABLE "public"."user_notification_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "public"."app_role" DEFAULT 'operator'::"public"."app_role" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL
);


ALTER TABLE "public"."user_roles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."webhook_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "source" "text" NOT NULL,
    "event" "text" NOT NULL,
    "payload" "jsonb",
    "status_code" integer,
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."webhook_logs" OWNER TO "postgres";


ALTER TABLE ONLY "app_private"."runtime_config"
    ADD CONSTRAINT "runtime_config_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "public"."abc_activities"
    ADD CONSTRAINT "abc_activities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."abc_activity_rates"
    ADD CONSTRAINT "abc_activity_rates_activity_id_cost_pool_id_period_start_key" UNIQUE ("activity_id", "cost_pool_id", "period_start");



ALTER TABLE ONLY "public"."abc_activity_rates"
    ADD CONSTRAINT "abc_activity_rates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."abc_cost_pools"
    ADD CONSTRAINT "abc_cost_pools_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."abc_job_costs"
    ADD CONSTRAINT "abc_job_costs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."archived_jobs"
    ADD CONSTRAINT "archived_jobs_order_number_key" UNIQUE ("order_number");



ALTER TABLE ONLY "public"."archived_jobs"
    ADD CONSTRAINT "archived_jobs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."audit_log"
    ADD CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."backup_logs"
    ADD CONSTRAINT "backup_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."bitrix24_field_mappings"
    ADD CONSTRAINT "bitrix24_field_mappings_mapping_type_source_key_target_key_key" UNIQUE ("mapping_type", "source_key", "target_key");



ALTER TABLE ONLY "public"."bitrix24_field_mappings"
    ADD CONSTRAINT "bitrix24_field_mappings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."bitrix24_oauth_states"
    ADD CONSTRAINT "bitrix24_oauth_states_pkey" PRIMARY KEY ("state");



ALTER TABLE ONLY "public"."bitrix24_oauth_tokens"
    ADD CONSTRAINT "bitrix24_oauth_tokens_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."bitrix24_sync_history"
    ADD CONSTRAINT "bitrix24_sync_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."blocked_ips"
    ADD CONSTRAINT "blocked_ips_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."business_config"
    ADD CONSTRAINT "business_config_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "public"."chat_messages"
    ADD CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cron_health_history"
    ADD CONSTRAINT "cron_health_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cron_p95_daily"
    ADD CONSTRAINT "cron_p95_daily_jobid_day_key" UNIQUE ("jobid", "day");



ALTER TABLE ONLY "public"."cron_p95_daily"
    ADD CONSTRAINT "cron_p95_daily_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."csp_violation_reports"
    ADD CONSTRAINT "csp_violation_reports_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."daily_summaries"
    ADD CONSTRAINT "daily_summaries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."dashboard_layouts"
    ADD CONSTRAINT "dashboard_layouts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."dashboard_layouts"
    ADD CONSTRAINT "dashboard_layouts_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."dashboard_presets"
    ADD CONSTRAINT "dashboard_presets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."document_versions"
    ADD CONSTRAINT "document_versions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."edge_health_history"
    ADD CONSTRAINT "edge_health_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."efficiency_alert_history"
    ADD CONSTRAINT "efficiency_alert_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."energy_alerts"
    ADD CONSTRAINT "energy_alerts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."energy_consumption"
    ADD CONSTRAINT "energy_consumption_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."energy_targets"
    ADD CONSTRAINT "energy_targets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."error_logs"
    ADD CONSTRAINT "error_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."feature_flags"
    ADD CONSTRAINT "feature_flags_name_key" UNIQUE ("name");



ALTER TABLE ONLY "public"."feature_flags"
    ADD CONSTRAINT "feature_flags_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."gamification_rewards"
    ADD CONSTRAINT "gamification_rewards_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."geo_blocking_logs"
    ADD CONSTRAINT "geo_blocking_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."geo_blocking_rules"
    ADD CONSTRAINT "geo_blocking_rules_country_code_key" UNIQUE ("country_code");



ALTER TABLE ONLY "public"."geo_blocking_rules"
    ADD CONSTRAINT "geo_blocking_rules_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."geo_blocking_settings"
    ADD CONSTRAINT "geo_blocking_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inventory_items"
    ADD CONSTRAINT "inventory_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ip_allowlist"
    ADD CONSTRAINT "ip_allowlist_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."job_status_audit"
    ADD CONSTRAINT "job_status_audit_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."job_status_history"
    ADD CONSTRAINT "job_status_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."jobs"
    ADD CONSTRAINT "jobs_order_number_key" UNIQUE ("order_number");



ALTER TABLE ONLY "public"."jobs"
    ADD CONSTRAINT "jobs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."kpi_alerts"
    ADD CONSTRAINT "kpi_alerts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."login_audit"
    ADD CONSTRAINT "login_audit_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."login_lockouts"
    ADD CONSTRAINT "login_lockouts_identifier_identifier_type_key" UNIQUE ("identifier", "identifier_type");



ALTER TABLE ONLY "public"."login_lockouts"
    ADD CONSTRAINT "login_lockouts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."lot_components"
    ADD CONSTRAINT "lot_components_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."lot_movements"
    ADD CONSTRAINT "lot_movements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."lot_quality_inspections"
    ADD CONSTRAINT "lot_quality_inspections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."machine_downtime"
    ADD CONSTRAINT "machine_downtime_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."machine_event_audit"
    ADD CONSTRAINT "machine_event_audit_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."machine_health_metrics"
    ADD CONSTRAINT "machine_health_metrics_machine_id_period_start_period_end_key" UNIQUE ("machine_id", "period_start", "period_end");



ALTER TABLE ONLY "public"."machine_health_metrics"
    ADD CONSTRAINT "machine_health_metrics_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."machine_predictions"
    ADD CONSTRAINT "machine_predictions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."machines"
    ADD CONSTRAINT "machines_code_key" UNIQUE ("code");



ALTER TABLE ONLY "public"."machines"
    ADD CONSTRAINT "machines_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."maintenance_alerts"
    ADD CONSTRAINT "maintenance_alerts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."maintenance_checklist_items"
    ADD CONSTRAINT "maintenance_checklist_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."maintenance_checklists"
    ADD CONSTRAINT "maintenance_checklists_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."maintenance_item_responses"
    ADD CONSTRAINT "maintenance_item_responses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."maintenance_records"
    ADD CONSTRAINT "maintenance_records_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."maintenance_schedules"
    ADD CONSTRAINT "maintenance_schedules_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."maintenance_types"
    ADD CONSTRAINT "maintenance_types_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."materials"
    ADD CONSTRAINT "materials_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."new_device_alerts"
    ADD CONSTRAINT "new_device_alerts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."operator_achievements"
    ADD CONSTRAINT "operator_achievements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."operator_goals"
    ADD CONSTRAINT "operator_goals_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."operator_machines"
    ADD CONSTRAINT "operator_machines_operator_id_machine_id_key" UNIQUE ("operator_id", "machine_id");



ALTER TABLE ONLY "public"."operator_machines"
    ADD CONSTRAINT "operator_machines_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."operator_rankings"
    ADD CONSTRAINT "operator_rankings_operator_id_ranking_type_period_start_per_key" UNIQUE ("operator_id", "ranking_type", "period_start", "period_end");



ALTER TABLE ONLY "public"."operator_rankings"
    ADD CONSTRAINT "operator_rankings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."operator_skills"
    ADD CONSTRAINT "operator_skills_operator_id_technique_id_key" UNIQUE ("operator_id", "technique_id");



ALTER TABLE ONLY "public"."operator_skills"
    ADD CONSTRAINT "operator_skills_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."operator_status_audit"
    ADD CONSTRAINT "operator_status_audit_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."packaging_checklist_items"
    ADD CONSTRAINT "packaging_checklist_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."packaging_defects"
    ADD CONSTRAINT "packaging_defects_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."packaging_settings"
    ADD CONSTRAINT "packaging_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."packaging_sla_overrides"
    ADD CONSTRAINT "packaging_sla_overrides_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."packaging_task_checklist"
    ADD CONSTRAINT "packaging_task_checklist_packaging_task_id_item_id_key" UNIQUE ("packaging_task_id", "item_id");



ALTER TABLE ONLY "public"."packaging_task_checklist"
    ADD CONSTRAINT "packaging_task_checklist_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."packaging_tasks"
    ADD CONSTRAINT "packaging_tasks_job_id_key" UNIQUE ("job_id");



ALTER TABLE ONLY "public"."packaging_tasks"
    ADD CONSTRAINT "packaging_tasks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."password_reset_requests"
    ADD CONSTRAINT "password_reset_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pre_production_checklists"
    ADD CONSTRAINT "pre_production_checklists_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."prediction_history"
    ADD CONSTRAINT "prediction_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_categories"
    ADD CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."production_losses"
    ADD CONSTRAINT "production_losses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."production_lots"
    ADD CONSTRAINT "production_lots_lot_number_key" UNIQUE ("lot_number");



ALTER TABLE ONLY "public"."production_lots"
    ADD CONSTRAINT "production_lots_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."push_notifications"
    ADD CONSTRAINT "push_notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_user_id_endpoint_key" UNIQUE ("user_id", "endpoint");



ALTER TABLE ONLY "public"."qr_scan_history"
    ADD CONSTRAINT "qr_scan_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."query_telemetry"
    ADD CONSTRAINT "query_telemetry_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."rate_limit_logs"
    ADD CONSTRAINT "rate_limit_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."rate_limit_settings"
    ADD CONSTRAINT "rate_limit_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."report_templates"
    ADD CONSTRAINT "report_templates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."reward_redemptions"
    ADD CONSTRAINT "reward_redemptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."rls_test_results"
    ADD CONSTRAINT "rls_test_results_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."role_permissions"
    ADD CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."role_permissions"
    ADD CONSTRAINT "role_permissions_role_permission_key" UNIQUE ("role", "permission");



ALTER TABLE ONLY "public"."security_events"
    ADD CONSTRAINT "security_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."shift_checklist_templates"
    ADD CONSTRAINT "shift_checklist_templates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."shift_handover_checklist"
    ADD CONSTRAINT "shift_handover_checklist_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."shift_handovers"
    ADD CONSTRAINT "shift_handovers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."shift_occurrences"
    ADD CONSTRAINT "shift_occurrences_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."shift_pending_tasks"
    ADD CONSTRAINT "shift_pending_tasks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."shipments"
    ADD CONSTRAINT "shipments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."shipping_providers"
    ADD CONSTRAINT "shipping_providers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."spc_alerts"
    ADD CONSTRAINT "spc_alerts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."spc_capability_history"
    ADD CONSTRAINT "spc_capability_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."spc_control_parameters"
    ADD CONSTRAINT "spc_control_parameters_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."spc_measurements"
    ADD CONSTRAINT "spc_measurements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."system_metrics"
    ADD CONSTRAINT "system_metrics_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."technical_conversations"
    ADD CONSTRAINT "technical_conversations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."technical_documents"
    ADD CONSTRAINT "technical_documents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."technical_messages"
    ADD CONSTRAINT "technical_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."technical_sheet_audit_logs"
    ADD CONSTRAINT "technical_sheet_audit_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."technical_sheet_audit"
    ADD CONSTRAINT "technical_sheet_audit_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."technical_sheet_favorites"
    ADD CONSTRAINT "technical_sheet_favorites_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."technical_sheet_favorites"
    ADD CONSTRAINT "technical_sheet_favorites_user_id_technical_sheet_id_key" UNIQUE ("user_id", "technical_sheet_id");



ALTER TABLE ONLY "public"."technical_sheet_materials"
    ADD CONSTRAINT "technical_sheet_materials_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."technical_sheet_steps"
    ADD CONSTRAINT "technical_sheet_steps_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."technical_sheet_tips"
    ADD CONSTRAINT "technical_sheet_tips_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."technical_sheet_versions"
    ADD CONSTRAINT "technical_sheet_versions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."technical_sheets"
    ADD CONSTRAINT "technical_sheets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."techniques"
    ADD CONSTRAINT "techniques_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."telemetry_traces"
    ADD CONSTRAINT "telemetry_traces_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tpm_execution_alerts"
    ADD CONSTRAINT "tpm_execution_alerts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tpm_execution_audit_logs"
    ADD CONSTRAINT "tpm_execution_audit_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tpm_execution_parts"
    ADD CONSTRAINT "tpm_execution_parts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tpm_execution_supplies"
    ADD CONSTRAINT "tpm_execution_supplies_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tpm_executions"
    ADD CONSTRAINT "tpm_executions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tpm_notification_logs"
    ADD CONSTRAINT "tpm_notification_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tpm_notification_queue"
    ADD CONSTRAINT "tpm_notification_queue_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tpm_notification_templates"
    ADD CONSTRAINT "tpm_notification_templates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tpm_notification_templates_published"
    ADD CONSTRAINT "tpm_notification_templates_published_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tpm_parameter_alerts"
    ADD CONSTRAINT "tpm_parameter_alerts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tpm_severity_configs"
    ADD CONSTRAINT "tpm_severity_configs_machine_id_severity_key" UNIQUE ("machine_id", "severity");



ALTER TABLE ONLY "public"."tpm_severity_configs"
    ADD CONSTRAINT "tpm_severity_configs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_devices"
    ADD CONSTRAINT "user_devices_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_favorites"
    ADD CONSTRAINT "user_favorites_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_favorites"
    ADD CONSTRAINT "user_favorites_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."user_mfa_settings"
    ADD CONSTRAINT "user_mfa_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_mfa_settings"
    ADD CONSTRAINT "user_mfa_settings_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."user_notification_settings"
    ADD CONSTRAINT "user_notification_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_notification_settings"
    ADD CONSTRAINT "user_notification_settings_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_role_key" UNIQUE ("user_id", "role");



ALTER TABLE ONLY "public"."webhook_logs"
    ADD CONSTRAINT "webhook_logs_pkey" PRIMARY KEY ("id");



CREATE INDEX "archived_jobs_created_at_idx" ON "public"."archived_jobs" USING "btree" ("created_at" DESC);



CREATE INDEX "archived_jobs_machine_id_idx" ON "public"."archived_jobs" USING "btree" ("machine_id");



CREATE INDEX "archived_jobs_operator_id_idx" ON "public"."archived_jobs" USING "btree" ("operator_id");



CREATE INDEX "archived_jobs_parent_job_id_idx" ON "public"."archived_jobs" USING "btree" ("parent_job_id");



CREATE INDEX "archived_jobs_product_category_id_idx" ON "public"."archived_jobs" USING "btree" ("product_category_id");



CREATE INDEX "archived_jobs_scheduled_date_status_idx" ON "public"."archived_jobs" USING "btree" ("scheduled_date", "status");



CREATE INDEX "archived_jobs_shipment_id_idx" ON "public"."archived_jobs" USING "btree" ("shipment_id");



CREATE INDEX "archived_jobs_status_machine_id_idx" ON "public"."archived_jobs" USING "btree" ("status", "machine_id");



CREATE INDEX "archived_jobs_status_scheduled_date_idx" ON "public"."archived_jobs" USING "btree" ("status", "scheduled_date");



CREATE INDEX "archived_jobs_status_sort_order_idx" ON "public"."archived_jobs" USING "btree" ("status", "sort_order");



CREATE INDEX "archived_jobs_status_technique_id_priority_created_at_idx" ON "public"."archived_jobs" USING "btree" ("status", "technique_id", "priority", "created_at");



CREATE INDEX "archived_jobs_status_updated_at_idx" ON "public"."archived_jobs" USING "btree" ("status", "updated_at");



CREATE INDEX "archived_jobs_technique_id_idx" ON "public"."archived_jobs" USING "btree" ("technique_id");



CREATE INDEX "audit_log_actor_idx" ON "public"."audit_log" USING "btree" ("actor_id", "created_at" DESC);



CREATE INDEX "audit_log_created_idx" ON "public"."audit_log" USING "btree" ("created_at" DESC);



CREATE INDEX "audit_log_entity_idx" ON "public"."audit_log" USING "btree" ("entity_type", "entity_id", "created_at" DESC);



CREATE UNIQUE INDEX "geo_blocking_settings_singleton" ON "public"."geo_blocking_settings" USING "btree" ((true));



CREATE INDEX "idx_abc_activities_technique_id" ON "public"."abc_activities" USING "btree" ("technique_id");



CREATE INDEX "idx_abc_activity_rates_cost_pool_id" ON "public"."abc_activity_rates" USING "btree" ("cost_pool_id");



CREATE INDEX "idx_abc_job_costs_activity_id" ON "public"."abc_job_costs" USING "btree" ("activity_id");



CREATE INDEX "idx_abc_job_costs_cost_pool_id" ON "public"."abc_job_costs" USING "btree" ("cost_pool_id");



CREATE INDEX "idx_abc_job_costs_job_id" ON "public"."abc_job_costs" USING "btree" ("job_id");



CREATE INDEX "idx_audit_log_entity" ON "public"."audit_log" USING "btree" ("entity_type", "entity_id", "created_at" DESC);



CREATE INDEX "idx_audit_log_entity_created" ON "public"."audit_log" USING "btree" ("entity_type", "entity_id", "created_at" DESC);



CREATE INDEX "idx_blocked_ips_active" ON "public"."blocked_ips" USING "btree" ("ip_address") WHERE ("unblocked_at" IS NULL);



CREATE INDEX "idx_blocked_ips_blocked_by" ON "public"."blocked_ips" USING "btree" ("blocked_by");



CREATE INDEX "idx_blocked_ips_ip" ON "public"."blocked_ips" USING "btree" ("ip_address");



CREATE INDEX "idx_blocked_ips_unblocked_by" ON "public"."blocked_ips" USING "btree" ("unblocked_by");



CREATE INDEX "idx_business_config_updated_by" ON "public"."business_config" USING "btree" ("updated_by");



CREATE INDEX "idx_checklists_technique" ON "public"."maintenance_checklists" USING "btree" ("technique_id");



CREATE INDEX "idx_cron_health_history_captured_at" ON "public"."cron_health_history" USING "btree" ("captured_at" DESC);



CREATE INDEX "idx_cron_health_history_job_time" ON "public"."cron_health_history" USING "btree" ("jobid", "captured_at" DESC);



CREATE INDEX "idx_cron_p95_daily_day" ON "public"."cron_p95_daily" USING "btree" ("day" DESC);



CREATE INDEX "idx_csp_violation_reports_created_at" ON "public"."csp_violation_reports" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_csp_violation_reports_directive" ON "public"."csp_violation_reports" USING "btree" ("violated_directive");



CREATE UNIQUE INDEX "idx_daily_summaries_date_type" ON "public"."daily_summaries" USING "btree" ("date", "summary_type");



CREATE INDEX "idx_dashboard_presets_user_id" ON "public"."dashboard_presets" USING "btree" ("user_id");



CREATE INDEX "idx_document_versions_document_id" ON "public"."document_versions" USING "btree" ("document_id");



CREATE INDEX "idx_edge_health_history_captured_at" ON "public"."edge_health_history" USING "btree" ("captured_at" DESC);



CREATE INDEX "idx_efficiency_alert_history_machine_id" ON "public"."efficiency_alert_history" USING "btree" ("machine_id");



CREATE INDEX "idx_efficiency_alerts_detected" ON "public"."efficiency_alert_history" USING "btree" ("detected_at" DESC);



CREATE INDEX "idx_efficiency_alerts_resolved" ON "public"."efficiency_alert_history" USING "btree" ("resolved_at");



CREATE INDEX "idx_efficiency_alerts_type" ON "public"."efficiency_alert_history" USING "btree" ("alert_type");



CREATE INDEX "idx_energy_alerts_machine" ON "public"."energy_alerts" USING "btree" ("machine_id");



CREATE INDEX "idx_energy_alerts_resolved" ON "public"."energy_alerts" USING "btree" ("is_resolved");



CREATE INDEX "idx_energy_consumption_machine" ON "public"."energy_consumption" USING "btree" ("machine_id");



CREATE INDEX "idx_energy_consumption_recorded_at" ON "public"."energy_consumption" USING "btree" ("recorded_at");



CREATE INDEX "idx_energy_targets_machine_id" ON "public"."energy_targets" USING "btree" ("machine_id");



CREATE INDEX "idx_error_logs_created_at_desc" ON "public"."error_logs" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_geo_blocking_logs_country" ON "public"."geo_blocking_logs" USING "btree" ("country_code");



CREATE INDEX "idx_geo_blocking_logs_created" ON "public"."geo_blocking_logs" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_geo_blocking_rules_created_by" ON "public"."geo_blocking_rules" USING "btree" ("created_by");



CREATE INDEX "idx_geo_blocking_settings_updated_by" ON "public"."geo_blocking_settings" USING "btree" ("updated_by");



CREATE INDEX "idx_inventory_movements_item_id" ON "public"."inventory_movements" USING "btree" ("item_id");



CREATE INDEX "idx_inventory_movements_job_id" ON "public"."inventory_movements" USING "btree" ("job_id");



CREATE INDEX "idx_inventory_movements_user_id" ON "public"."inventory_movements" USING "btree" ("user_id");



CREATE INDEX "idx_ip_allowlist_ip" ON "public"."ip_allowlist" USING "btree" ("ip_address");



CREATE INDEX "idx_ip_allowlist_user" ON "public"."ip_allowlist" USING "btree" ("user_id") WHERE ("user_id" IS NOT NULL);



CREATE INDEX "idx_job_status_audit_changed_by" ON "public"."job_status_audit" USING "btree" ("changed_by");



CREATE INDEX "idx_job_status_audit_job_id" ON "public"."job_status_audit" USING "btree" ("job_id");



CREATE INDEX "idx_job_status_history_changed_by" ON "public"."job_status_history" USING "btree" ("changed_by");



CREATE INDEX "idx_job_status_history_job_id" ON "public"."job_status_history" USING "btree" ("job_id");



CREATE INDEX "idx_jobs_created_at_desc" ON "public"."jobs" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_jobs_machine_id" ON "public"."jobs" USING "btree" ("machine_id");



CREATE INDEX "idx_jobs_operator_id" ON "public"."jobs" USING "btree" ("operator_id");



CREATE INDEX "idx_jobs_parent_job_id" ON "public"."jobs" USING "btree" ("parent_job_id");



CREATE INDEX "idx_jobs_product_category_id" ON "public"."jobs" USING "btree" ("product_category_id");



CREATE INDEX "idx_jobs_scheduled_date_status" ON "public"."jobs" USING "btree" ("scheduled_date", "status");



CREATE INDEX "idx_jobs_shipment_id" ON "public"."jobs" USING "btree" ("shipment_id");



CREATE INDEX "idx_jobs_status_machine" ON "public"."jobs" USING "btree" ("status", "machine_id");



CREATE INDEX "idx_jobs_status_scheduled" ON "public"."jobs" USING "btree" ("status", "scheduled_date");



CREATE INDEX "idx_jobs_status_sort_order" ON "public"."jobs" USING "btree" ("status", "sort_order");



CREATE INDEX "idx_jobs_status_technique_priority" ON "public"."jobs" USING "btree" ("status", "technique_id", "priority", "created_at");



CREATE INDEX "idx_jobs_status_updated_at" ON "public"."jobs" USING "btree" ("status", "updated_at");



CREATE INDEX "idx_jobs_technique_id" ON "public"."jobs" USING "btree" ("technique_id");



CREATE INDEX "idx_kpi_alerts_machine_id" ON "public"."kpi_alerts" USING "btree" ("machine_id");



CREATE INDEX "idx_login_audit_created" ON "public"."login_audit" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_login_audit_user" ON "public"."login_audit" USING "btree" ("user_id");



CREATE INDEX "idx_login_lockouts_locked_until" ON "public"."login_lockouts" USING "btree" ("locked_until") WHERE ("locked_until" IS NOT NULL);



CREATE INDEX "idx_lot_components_component_lot_id" ON "public"."lot_components" USING "btree" ("component_lot_id");



CREATE INDEX "idx_lot_components_lot_id" ON "public"."lot_components" USING "btree" ("lot_id");



CREATE INDEX "idx_lot_components_material_id" ON "public"."lot_components" USING "btree" ("material_id");



CREATE INDEX "idx_lot_movements_job_id" ON "public"."lot_movements" USING "btree" ("job_id");



CREATE INDEX "idx_lot_movements_lot_id" ON "public"."lot_movements" USING "btree" ("lot_id");



CREATE INDEX "idx_lot_quality_inspections_lot_id" ON "public"."lot_quality_inspections" USING "btree" ("lot_id");



CREATE INDEX "idx_machine_downtime_job_id" ON "public"."machine_downtime" USING "btree" ("job_id");



CREATE INDEX "idx_machine_downtime_machine_id" ON "public"."machine_downtime" USING "btree" ("machine_id");



CREATE INDEX "idx_machine_downtime_operator_id" ON "public"."machine_downtime" USING "btree" ("operator_id");



CREATE INDEX "idx_machine_event_audit_machine_id" ON "public"."machine_event_audit" USING "btree" ("machine_id");



CREATE INDEX "idx_machine_event_audit_performed_by" ON "public"."machine_event_audit" USING "btree" ("performed_by");



CREATE INDEX "idx_machine_health_calc_at" ON "public"."machine_health_metrics" USING "btree" ("calculated_at" DESC);



CREATE INDEX "idx_machine_predictions_machine_id" ON "public"."machine_predictions" USING "btree" ("machine_id");



CREATE INDEX "idx_machines_technique_id" ON "public"."machines" USING "btree" ("technique_id");



CREATE INDEX "idx_maintenance_alerts_machine_id" ON "public"."maintenance_alerts" USING "btree" ("machine_id");



CREATE INDEX "idx_maintenance_alerts_schedule_id" ON "public"."maintenance_alerts" USING "btree" ("schedule_id");



CREATE INDEX "idx_maintenance_checklist_items_checklist_id" ON "public"."maintenance_checklist_items" USING "btree" ("checklist_id");



CREATE INDEX "idx_maintenance_checklists_maintenance_type_id" ON "public"."maintenance_checklists" USING "btree" ("maintenance_type_id");



CREATE INDEX "idx_maintenance_item_responses_checklist_item_id" ON "public"."maintenance_item_responses" USING "btree" ("checklist_item_id");



CREATE INDEX "idx_maintenance_item_responses_record_id" ON "public"."maintenance_item_responses" USING "btree" ("record_id");



CREATE INDEX "idx_maintenance_records_approver_id" ON "public"."maintenance_records" USING "btree" ("approver_id");



CREATE INDEX "idx_maintenance_records_machine_id" ON "public"."maintenance_records" USING "btree" ("machine_id");



CREATE INDEX "idx_maintenance_records_maintenance_type_id" ON "public"."maintenance_records" USING "btree" ("maintenance_type_id");



CREATE INDEX "idx_maintenance_records_override_by" ON "public"."maintenance_records" USING "btree" ("override_by");



CREATE INDEX "idx_maintenance_records_schedule_id" ON "public"."maintenance_records" USING "btree" ("schedule_id");



CREATE INDEX "idx_maintenance_records_technical_sheet_id" ON "public"."maintenance_records" USING "btree" ("technical_sheet_id");



CREATE INDEX "idx_maintenance_schedules_machine_id" ON "public"."maintenance_schedules" USING "btree" ("machine_id");



CREATE INDEX "idx_maintenance_schedules_maintenance_type_id" ON "public"."maintenance_schedules" USING "btree" ("maintenance_type_id");



CREATE INDEX "idx_new_device_alerts_device_id" ON "public"."new_device_alerts" USING "btree" ("device_id");



CREATE INDEX "idx_operator_goals_operator_period" ON "public"."operator_goals" USING "btree" ("operator_id", "period_start", "period_end");



CREATE INDEX "idx_operator_machines_assigned_by" ON "public"."operator_machines" USING "btree" ("assigned_by");



CREATE INDEX "idx_operator_machines_machine_id" ON "public"."operator_machines" USING "btree" ("machine_id");



CREATE INDEX "idx_operator_status_audit_created_at" ON "public"."operator_status_audit" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_operator_status_audit_operator_id" ON "public"."operator_status_audit" USING "btree" ("operator_id");



CREATE INDEX "idx_packaging_defects_created_at" ON "public"."packaging_defects" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_packaging_defects_task" ON "public"."packaging_defects" USING "btree" ("packaging_task_id");



CREATE INDEX "idx_packaging_tasks_assigned_to" ON "public"."packaging_tasks" USING "btree" ("assigned_to");



CREATE INDEX "idx_packaging_tasks_created_at" ON "public"."packaging_tasks" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_packaging_tasks_delay_category" ON "public"."packaging_tasks" USING "btree" ("delay_category") WHERE ("delay_category" IS NOT NULL);



CREATE INDEX "idx_packaging_tasks_status" ON "public"."packaging_tasks" USING "btree" ("status");



CREATE INDEX "idx_password_reset_requests_email" ON "public"."password_reset_requests" USING "btree" ("user_email");



CREATE INDEX "idx_password_reset_requests_reviewed_by" ON "public"."password_reset_requests" USING "btree" ("reviewed_by");



CREATE INDEX "idx_password_reset_requests_status" ON "public"."password_reset_requests" USING "btree" ("status");



CREATE INDEX "idx_pkg_task_checklist_task" ON "public"."packaging_task_checklist" USING "btree" ("packaging_task_id");



CREATE INDEX "idx_pre_production_checklists_job_id" ON "public"."pre_production_checklists" USING "btree" ("job_id");



CREATE INDEX "idx_prediction_history_machine_id" ON "public"."prediction_history" USING "btree" ("machine_id");



CREATE INDEX "idx_prediction_history_prediction_id" ON "public"."prediction_history" USING "btree" ("prediction_id");



CREATE INDEX "idx_production_losses_job_id" ON "public"."production_losses" USING "btree" ("job_id");



CREATE INDEX "idx_production_losses_operator_id" ON "public"."production_losses" USING "btree" ("operator_id");



CREATE INDEX "idx_production_lots_job_id" ON "public"."production_lots" USING "btree" ("job_id");



CREATE INDEX "idx_push_notifications_status_created" ON "public"."push_notifications" USING "btree" ("status", "created_at" DESC) WHERE ("status" = 'pending'::"text");



CREATE INDEX "idx_push_notifications_user_created" ON "public"."push_notifications" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "idx_push_notifications_user_id" ON "public"."push_notifications" USING "btree" ("user_id");



CREATE INDEX "idx_push_subscriptions_user_id" ON "public"."push_subscriptions" USING "btree" ("user_id");



CREATE INDEX "idx_qr_scan_history_job_id" ON "public"."qr_scan_history" USING "btree" ("job_id");



CREATE INDEX "idx_qr_scan_history_operator_id" ON "public"."qr_scan_history" USING "btree" ("operator_id");



CREATE INDEX "idx_qr_scan_history_scanned_at_desc" ON "public"."qr_scan_history" USING "btree" ("scanned_at" DESC);



CREATE INDEX "idx_query_telemetry_created_at" ON "public"."query_telemetry" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_query_telemetry_severity" ON "public"."query_telemetry" USING "btree" ("severity");



CREATE INDEX "idx_rate_limit_logs_created" ON "public"."rate_limit_logs" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_rate_limit_logs_ip" ON "public"."rate_limit_logs" USING "btree" ("ip_address");



CREATE INDEX "idx_rate_limit_logs_user_id" ON "public"."rate_limit_logs" USING "btree" ("user_id");



CREATE INDEX "idx_rate_limit_settings_created_by" ON "public"."rate_limit_settings" USING "btree" ("created_by");



CREATE INDEX "idx_report_templates_user_id" ON "public"."report_templates" USING "btree" ("user_id");



CREATE INDEX "idx_reward_redemptions_reward_id" ON "public"."reward_redemptions" USING "btree" ("reward_id");



CREATE INDEX "idx_reward_redemptions_user_id" ON "public"."reward_redemptions" USING "btree" ("user_id");



CREATE INDEX "idx_role_permissions_created_by" ON "public"."role_permissions" USING "btree" ("created_by");



CREATE INDEX "idx_role_permissions_permission" ON "public"."role_permissions" USING "btree" ("permission");



CREATE INDEX "idx_role_permissions_role" ON "public"."role_permissions" USING "btree" ("role");



CREATE INDEX "idx_security_events_created" ON "public"."security_events" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_security_events_type" ON "public"."security_events" USING "btree" ("event_type");



CREATE INDEX "idx_security_events_type_created" ON "public"."security_events" USING "btree" ("event_type", "created_at" DESC);



CREATE INDEX "idx_security_events_type_user" ON "public"."security_events" USING "btree" ("event_type", "user_id");



CREATE INDEX "idx_security_events_user" ON "public"."security_events" USING "btree" ("user_id");



CREATE INDEX "idx_shift_checklist_templates_machine_id" ON "public"."shift_checklist_templates" USING "btree" ("machine_id");



CREATE INDEX "idx_shift_handover_checklist_handover_id" ON "public"."shift_handover_checklist" USING "btree" ("handover_id");



CREATE INDEX "idx_shift_handovers_machine_id" ON "public"."shift_handovers" USING "btree" ("machine_id");



CREATE INDEX "idx_shift_occurrences_handover_id" ON "public"."shift_occurrences" USING "btree" ("handover_id");



CREATE INDEX "idx_shift_occurrences_job_id" ON "public"."shift_occurrences" USING "btree" ("job_id");



CREATE INDEX "idx_shift_occurrences_machine_id" ON "public"."shift_occurrences" USING "btree" ("machine_id");



CREATE INDEX "idx_shift_pending_tasks_handover_id" ON "public"."shift_pending_tasks" USING "btree" ("handover_id");



CREATE INDEX "idx_shift_pending_tasks_job_id" ON "public"."shift_pending_tasks" USING "btree" ("job_id");



CREATE INDEX "idx_shift_pending_tasks_machine_id" ON "public"."shift_pending_tasks" USING "btree" ("machine_id");



CREATE INDEX "idx_shipments_job_id" ON "public"."shipments" USING "btree" ("job_id");



CREATE INDEX "idx_shipments_provider_id" ON "public"."shipments" USING "btree" ("provider_id");



CREATE INDEX "idx_spc_alerts_measurement_id" ON "public"."spc_alerts" USING "btree" ("measurement_id");



CREATE INDEX "idx_spc_alerts_parameter_id" ON "public"."spc_alerts" USING "btree" ("parameter_id");



CREATE INDEX "idx_spc_capability_history_parameter_id" ON "public"."spc_capability_history" USING "btree" ("parameter_id");



CREATE INDEX "idx_spc_control_parameters_machine_id" ON "public"."spc_control_parameters" USING "btree" ("machine_id");



CREATE INDEX "idx_spc_measurements_job_id" ON "public"."spc_measurements" USING "btree" ("job_id");



CREATE INDEX "idx_spc_measurements_lot_id" ON "public"."spc_measurements" USING "btree" ("lot_id");



CREATE INDEX "idx_spc_measurements_parameter_id" ON "public"."spc_measurements" USING "btree" ("parameter_id");



CREATE INDEX "idx_sync_history_started_at" ON "public"."bitrix24_sync_history" USING "btree" ("started_at" DESC);



CREATE INDEX "idx_sync_history_status" ON "public"."bitrix24_sync_history" USING "btree" ("status");



CREATE INDEX "idx_technical_conversations_user" ON "public"."technical_conversations" USING "btree" ("user_id");



CREATE INDEX "idx_technical_documents_technical_sheet_id" ON "public"."technical_documents" USING "btree" ("technical_sheet_id");



CREATE INDEX "idx_technical_messages_conversation" ON "public"."technical_messages" USING "btree" ("conversation_id");



CREATE INDEX "idx_technical_sheet_audit_logs_technical_sheet_id" ON "public"."technical_sheet_audit_logs" USING "btree" ("technical_sheet_id");



CREATE INDEX "idx_technical_sheet_audit_logs_user_id" ON "public"."technical_sheet_audit_logs" USING "btree" ("user_id");



CREATE INDEX "idx_technical_sheet_audit_technical_sheet_id" ON "public"."technical_sheet_audit" USING "btree" ("technical_sheet_id");



CREATE INDEX "idx_technical_sheet_audit_user_id" ON "public"."technical_sheet_audit" USING "btree" ("user_id");



CREATE INDEX "idx_technical_sheet_favorites_technical_sheet_id" ON "public"."technical_sheet_favorites" USING "btree" ("technical_sheet_id");



CREATE INDEX "idx_technical_sheet_materials_inventory_item_id" ON "public"."technical_sheet_materials" USING "btree" ("inventory_item_id");



CREATE INDEX "idx_technical_sheet_materials_technical_sheet_id" ON "public"."technical_sheet_materials" USING "btree" ("technical_sheet_id");



CREATE INDEX "idx_technical_sheet_steps_technical_sheet_id" ON "public"."technical_sheet_steps" USING "btree" ("technical_sheet_id");



CREATE INDEX "idx_technical_sheet_tips_technical_sheet_id" ON "public"."technical_sheet_tips" USING "btree" ("technical_sheet_id");



CREATE INDEX "idx_technical_sheet_versions_created_by" ON "public"."technical_sheet_versions" USING "btree" ("created_by");



CREATE INDEX "idx_technical_sheet_versions_sheet_id" ON "public"."technical_sheet_versions" USING "btree" ("sheet_id");



CREATE INDEX "idx_technical_sheets_created_by" ON "public"."technical_sheets" USING "btree" ("created_by");



CREATE INDEX "idx_technical_sheets_material_id" ON "public"."technical_sheets" USING "btree" ("material_id");



CREATE INDEX "idx_technical_sheets_product_category_id" ON "public"."technical_sheets" USING "btree" ("product_category_id");



CREATE INDEX "idx_technical_sheets_recommended_machine_id" ON "public"."technical_sheets" USING "btree" ("recommended_machine_id");



CREATE INDEX "idx_technical_sheets_technique_id" ON "public"."technical_sheets" USING "btree" ("technique_id");



CREATE INDEX "idx_technical_sheets_updated_by" ON "public"."technical_sheets" USING "btree" ("updated_by");



CREATE INDEX "idx_telemetry_traces_created_at" ON "public"."telemetry_traces" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_telemetry_traces_service_created" ON "public"."telemetry_traces" USING "btree" ("service_name", "created_at" DESC);



CREATE INDEX "idx_telemetry_traces_trace_id" ON "public"."telemetry_traces" USING "btree" ("trace_id");



CREATE INDEX "idx_tpm_execution_alerts_execution_id" ON "public"."tpm_execution_alerts" USING "btree" ("execution_id");



CREATE INDEX "idx_tpm_execution_audit_logs_changed_by" ON "public"."tpm_execution_audit_logs" USING "btree" ("changed_by");



CREATE INDEX "idx_tpm_execution_audit_logs_execution_id" ON "public"."tpm_execution_audit_logs" USING "btree" ("execution_id");



CREATE INDEX "idx_tpm_execution_parts_execution_id" ON "public"."tpm_execution_parts" USING "btree" ("execution_id");



CREATE INDEX "idx_tpm_execution_supplies_execution_id" ON "public"."tpm_execution_supplies" USING "btree" ("execution_id");



CREATE INDEX "idx_tpm_executions_machine_id" ON "public"."tpm_executions" USING "btree" ("machine_id");



CREATE INDEX "idx_tpm_executions_schedule_id" ON "public"."tpm_executions" USING "btree" ("schedule_id");



CREATE INDEX "idx_tpm_executions_technical_sheet_id" ON "public"."tpm_executions" USING "btree" ("technical_sheet_id");



CREATE INDEX "idx_tpm_executions_technician_id" ON "public"."tpm_executions" USING "btree" ("technician_id");



CREATE INDEX "idx_tpm_notification_logs_machine_id" ON "public"."tpm_notification_logs" USING "btree" ("machine_id");



CREATE INDEX "idx_tpm_notification_logs_user_id" ON "public"."tpm_notification_logs" USING "btree" ("user_id");



CREATE INDEX "idx_tpm_notification_queue_machine_id" ON "public"."tpm_notification_queue" USING "btree" ("machine_id");



CREATE INDEX "idx_tpm_notification_queue_template_id" ON "public"."tpm_notification_queue" USING "btree" ("template_id");



CREATE INDEX "idx_tpm_notification_templates_published_template_id" ON "public"."tpm_notification_templates_published" USING "btree" ("template_id");



CREATE INDEX "idx_tpm_parameter_alerts_execution_id" ON "public"."tpm_parameter_alerts" USING "btree" ("execution_id");



CREATE INDEX "idx_tpm_queue_pending" ON "public"."tpm_notification_queue" USING "btree" ("status", "next_retry_at") WHERE (("status" = ANY (ARRAY['pending'::"text", 'failed'::"text"])) AND ("retry_count" < "max_retries"));



CREATE INDEX "idx_user_roles_is_active" ON "public"."user_roles" USING "btree" ("is_active");



CREATE INDEX "idx_user_roles_role" ON "public"."user_roles" USING "btree" ("role");



CREATE INDEX "idx_user_roles_user_id" ON "public"."user_roles" USING "btree" ("user_id");



CREATE INDEX "idx_webhook_logs_created_at" ON "public"."webhook_logs" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_webhook_logs_source" ON "public"."webhook_logs" USING "btree" ("source");



CREATE INDEX "packaging_sla_overrides_client_idx" ON "public"."packaging_sla_overrides" USING "btree" ("lower"("client"));



CREATE UNIQUE INDEX "packaging_sla_overrides_scope_uidx" ON "public"."packaging_sla_overrides" USING "btree" (COALESCE("technique_id", ''::"text"), COALESCE("lower"("client"), ''::"text"));



CREATE INDEX "packaging_sla_overrides_technique_idx" ON "public"."packaging_sla_overrides" USING "btree" ("technique_id");



CREATE UNIQUE INDEX "user_devices_unique_fingerprint" ON "public"."user_devices" USING "btree" ("user_id", "device_fingerprint");



CREATE INDEX "user_devices_user_id_idx" ON "public"."user_devices" USING "btree" ("user_id");



CREATE OR REPLACE TRIGGER "audit_jobs" AFTER INSERT OR DELETE OR UPDATE ON "public"."jobs" FOR EACH ROW EXECUTE FUNCTION "public"."audit_trigger_func"();



CREATE OR REPLACE TRIGGER "audit_log_no_delete" BEFORE DELETE ON "public"."audit_log" FOR EACH ROW EXECUTE FUNCTION "public"."audit_log_immutable"();



CREATE OR REPLACE TRIGGER "audit_log_no_update" BEFORE UPDATE ON "public"."audit_log" FOR EACH ROW EXECUTE FUNCTION "public"."audit_log_immutable"();



CREATE OR REPLACE TRIGGER "audit_lot_components" AFTER INSERT OR DELETE OR UPDATE ON "public"."lot_components" FOR EACH ROW EXECUTE FUNCTION "public"."audit_trigger_func"();



CREATE OR REPLACE TRIGGER "audit_lot_quality_inspections" AFTER INSERT OR DELETE OR UPDATE ON "public"."lot_quality_inspections" FOR EACH ROW EXECUTE FUNCTION "public"."audit_trigger_func"();



CREATE OR REPLACE TRIGGER "audit_shipments_trigger" AFTER INSERT OR DELETE OR UPDATE ON "public"."shipments" FOR EACH ROW EXECUTE FUNCTION "public"."audit_logistics_changes"();



CREATE OR REPLACE TRIGGER "audit_shipping_providers_trigger" AFTER INSERT OR DELETE OR UPDATE ON "public"."shipping_providers" FOR EACH ROW EXECUTE FUNCTION "public"."audit_logistics_changes"();



CREATE OR REPLACE TRIGGER "on_job_finished_promote" AFTER UPDATE OF "status" ON "public"."jobs" FOR EACH ROW WHEN ((("new"."status" = 'finished'::"text") AND ("old"."status" <> 'finished'::"text"))) EXECUTE FUNCTION "public"."trigger_auto_promotion"();



CREATE OR REPLACE TRIGGER "on_maintenance_alert_insert" AFTER INSERT ON "public"."maintenance_alerts" FOR EACH ROW EXECUTE FUNCTION "public"."trigger_send_tpm_email"();



CREATE OR REPLACE TRIGGER "on_technical_sheet_save" AFTER INSERT OR UPDATE ON "public"."technical_sheets" FOR EACH ROW EXECUTE FUNCTION "public"."create_technical_sheet_version"();



CREATE OR REPLACE TRIGGER "on_tpm_execution_alert" AFTER INSERT ON "public"."tpm_execution_alerts" FOR EACH ROW EXECUTE FUNCTION "public"."notify_loss_risk"();



CREATE OR REPLACE TRIGGER "set_tpm_executions_updated_at" BEFORE UPDATE ON "public"."tpm_executions" FOR EACH ROW EXECUTE FUNCTION "public"."handle_tpm_updated_at"();



CREATE OR REPLACE TRIGGER "tr_audit_job_changes" AFTER UPDATE ON "public"."jobs" FOR EACH ROW EXECUTE FUNCTION "public"."audit_job_changes"();



CREATE OR REPLACE TRIGGER "tr_audit_job_status" AFTER UPDATE ON "public"."jobs" FOR EACH ROW EXECUTE FUNCTION "public"."audit_job_status_change"();



CREATE OR REPLACE TRIGGER "tr_audit_log_hashing" BEFORE INSERT ON "public"."audit_log" FOR EACH ROW EXECUTE FUNCTION "public"."process_audit_log_hashing"();



CREATE OR REPLACE TRIGGER "tr_audit_machine_changes" AFTER UPDATE ON "public"."machines" FOR EACH ROW EXECUTE FUNCTION "public"."audit_machine_changes"();



CREATE OR REPLACE TRIGGER "tr_audit_profile_change" AFTER UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."audit_profile_change"();



CREATE OR REPLACE TRIGGER "tr_audit_role_changes" AFTER INSERT OR UPDATE ON "public"."user_roles" FOR EACH ROW EXECUTE FUNCTION "public"."log_role_changes"();



CREATE OR REPLACE TRIGGER "tr_audit_technical_sheets" AFTER INSERT OR DELETE OR UPDATE ON "public"."technical_sheets" FOR EACH ROW EXECUTE FUNCTION "public"."audit_technical_sheet_changes"();



CREATE OR REPLACE TRIGGER "tr_calculate_days_of_supply" BEFORE INSERT OR UPDATE ON "public"."inventory_items" FOR EACH ROW EXECUTE FUNCTION "public"."calculate_days_of_supply"();



CREATE OR REPLACE TRIGGER "tr_increment_tech_sheet_version" BEFORE UPDATE ON "public"."technical_sheets" FOR EACH ROW EXECUTE FUNCTION "public"."increment_technical_sheet_version"();



CREATE OR REPLACE TRIGGER "tr_log_technical_sheet_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."technical_sheets" FOR EACH ROW EXECUTE FUNCTION "public"."log_technical_sheet_change"();



CREATE OR REPLACE TRIGGER "tr_maintenance_correction_notification" AFTER UPDATE ON "public"."maintenance_records" FOR EACH ROW EXECUTE FUNCTION "public"."handle_maintenance_correction_notification"();



CREATE OR REPLACE TRIGGER "tr_parameter_alert_notification" AFTER INSERT ON "public"."tpm_parameter_alerts" FOR EACH ROW EXECUTE FUNCTION "public"."handle_parameter_alert_notification"();



CREATE OR REPLACE TRIGGER "tr_rollback_inventory_stock" BEFORE DELETE ON "public"."inventory_movements" FOR EACH ROW EXECUTE FUNCTION "public"."rollback_inventory_stock"();



CREATE OR REPLACE TRIGGER "tr_update_business_config_timestamp" BEFORE UPDATE ON "public"."business_config" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "tr_update_inventory_stock" AFTER INSERT ON "public"."inventory_movements" FOR EACH ROW EXECUTE FUNCTION "public"."update_inventory_stock"();



CREATE OR REPLACE TRIGGER "tr_validate_inventory_stock" BEFORE INSERT ON "public"."inventory_movements" FOR EACH ROW EXECUTE FUNCTION "public"."validate_inventory_stock"();



CREATE OR REPLACE TRIGGER "trg_audit_packaging_defects" AFTER INSERT OR DELETE OR UPDATE ON "public"."packaging_defects" FOR EACH ROW EXECUTE FUNCTION "public"."audit_trigger_func"();



CREATE OR REPLACE TRIGGER "trg_audit_packaging_task_checklist" AFTER INSERT OR DELETE OR UPDATE ON "public"."packaging_task_checklist" FOR EACH ROW EXECUTE FUNCTION "public"."audit_trigger_func"();



CREATE OR REPLACE TRIGGER "trg_audit_packaging_tasks" AFTER INSERT OR DELETE OR UPDATE ON "public"."packaging_tasks" FOR EACH ROW EXECUTE FUNCTION "public"."audit_trigger_func"();



CREATE OR REPLACE TRIGGER "trg_enforce_pkg_checklist" BEFORE UPDATE ON "public"."packaging_tasks" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_packaging_checklist_before_ship"();



CREATE OR REPLACE TRIGGER "trg_job_cancelled_hold_packaging" AFTER UPDATE OF "status" ON "public"."jobs" FOR EACH ROW EXECUTE FUNCTION "public"."on_job_cancelled_hold_packaging"();



CREATE OR REPLACE TRIGGER "trg_notify_packaging_defect_critical" AFTER INSERT ON "public"."packaging_defects" FOR EACH ROW EXECUTE FUNCTION "public"."notify_packaging_defect_critical"();



CREATE OR REPLACE TRIGGER "trg_notify_packaging_task_created" AFTER INSERT ON "public"."packaging_tasks" FOR EACH ROW EXECUTE FUNCTION "public"."notify_packaging_task_created"();



CREATE OR REPLACE TRIGGER "trg_on_job_finished_create_packaging_task" AFTER UPDATE ON "public"."jobs" FOR EACH ROW EXECUTE FUNCTION "public"."on_job_finished_create_packaging_task"();



CREATE OR REPLACE TRIGGER "trg_packaging_defect_create_rework" AFTER INSERT ON "public"."packaging_defects" FOR EACH ROW EXECUTE FUNCTION "public"."on_packaging_defect_create_rework_job"();



CREATE OR REPLACE TRIGGER "trg_packaging_defects_updated_at" BEFORE UPDATE ON "public"."packaging_defects" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trg_packaging_ready_create_shipment" AFTER UPDATE ON "public"."packaging_tasks" FOR EACH ROW EXECUTE FUNCTION "public"."on_packaging_ready_create_shipment"();



CREATE OR REPLACE TRIGGER "trg_packaging_settings_updated_at" BEFORE UPDATE ON "public"."packaging_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trg_packaging_sla_overrides_updated_at" BEFORE UPDATE ON "public"."packaging_sla_overrides" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trg_packaging_tasks_updated_at" BEFORE UPDATE ON "public"."packaging_tasks" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trg_pkg_checklist_items_updated_at" BEFORE UPDATE ON "public"."packaging_checklist_items" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trg_pkg_task_checklist_updated_at" BEFORE UPDATE ON "public"."packaging_task_checklist" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trg_validate_job_cancel_reason" BEFORE INSERT OR UPDATE OF "status", "cancel_reason" ON "public"."jobs" FOR EACH ROW EXECUTE FUNCTION "public"."validate_job_cancel_reason"();



CREATE OR REPLACE TRIGGER "trg_validate_job_rework_depth" BEFORE INSERT OR UPDATE OF "parent_job_id" ON "public"."jobs" FOR EACH ROW EXECUTE FUNCTION "public"."validate_job_rework_depth"();



CREATE OR REPLACE TRIGGER "trg_validate_packaging_loss_reason" BEFORE INSERT OR UPDATE OF "rejected_quantity", "received_quantity", "loss_reason" ON "public"."packaging_tasks" FOR EACH ROW EXECUTE FUNCTION "public"."validate_packaging_loss_reason"();



CREATE OR REPLACE TRIGGER "trigger_audit_tpm_execution" AFTER UPDATE ON "public"."maintenance_records" FOR EACH ROW EXECUTE FUNCTION "public"."audit_tpm_execution_changes"();



CREATE OR REPLACE TRIGGER "trigger_check_job_overlap" BEFORE INSERT OR UPDATE ON "public"."jobs" FOR EACH ROW EXECUTE FUNCTION "public"."check_job_overlap"();



CREATE OR REPLACE TRIGGER "trigger_log_job_status_change" AFTER UPDATE ON "public"."jobs" FOR EACH ROW EXECUTE FUNCTION "public"."log_job_status_change"();



CREATE OR REPLACE TRIGGER "trigger_save_checklist_snapshot" BEFORE UPDATE ON "public"."maintenance_records" FOR EACH ROW WHEN ((("old"."status" = 'in_progress'::"text") AND ("new"."status" = ANY (ARRAY['completed'::"text", 'approved'::"text"])))) EXECUTE FUNCTION "public"."save_tpm_checklist_snapshot"();



CREATE OR REPLACE TRIGGER "trigger_validate_stock_movement" BEFORE INSERT ON "public"."inventory_movements" FOR EACH ROW EXECUTE FUNCTION "public"."validate_stock_before_movement"();



CREATE OR REPLACE TRIGGER "update_abc_activities_updated_at" BEFORE UPDATE ON "public"."abc_activities" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_abc_activity_rates_updated_at" BEFORE UPDATE ON "public"."abc_activity_rates" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_abc_cost_pools_updated_at" BEFORE UPDATE ON "public"."abc_cost_pools" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_bitrix24_field_mappings_updated_at" BEFORE UPDATE ON "public"."bitrix24_field_mappings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_bitrix24_oauth_tokens_updated_at" BEFORE UPDATE ON "public"."bitrix24_oauth_tokens" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_cron_p95_daily_updated_at" BEFORE UPDATE ON "public"."cron_p95_daily" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_dashboard_layouts_updated_at" BEFORE UPDATE ON "public"."dashboard_layouts" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_dashboard_presets_updated_at" BEFORE UPDATE ON "public"."dashboard_presets" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_energy_targets_updated_at" BEFORE UPDATE ON "public"."energy_targets" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_geo_blocking_rules_updated_at" BEFORE UPDATE ON "public"."geo_blocking_rules" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_jobs_updated_at" BEFORE UPDATE ON "public"."jobs" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_login_lockouts_updated_at" BEFORE UPDATE ON "public"."login_lockouts" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_maintenance_checklists_updated_at" BEFORE UPDATE ON "public"."maintenance_checklists" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_maintenance_schedules_updated_at" BEFORE UPDATE ON "public"."maintenance_schedules" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_materials_updated_at" BEFORE UPDATE ON "public"."materials" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_operator_goals_updated_at" BEFORE UPDATE ON "public"."operator_goals" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_operator_skills_updated_at" BEFORE UPDATE ON "public"."operator_skills" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_product_categories_updated_at" BEFORE UPDATE ON "public"."product_categories" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_production_lots_updated_at" BEFORE UPDATE ON "public"."production_lots" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_profiles_updated_at" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_push_subscriptions_updated_at" BEFORE UPDATE ON "public"."push_subscriptions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_report_templates_updated_at" BEFORE UPDATE ON "public"."report_templates" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_role_permissions_updated_at" BEFORE UPDATE ON "public"."role_permissions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_shift_checklist_templates_updated_at" BEFORE UPDATE ON "public"."shift_checklist_templates" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_shift_handovers_updated_at" BEFORE UPDATE ON "public"."shift_handovers" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_shift_pending_tasks_updated_at" BEFORE UPDATE ON "public"."shift_pending_tasks" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_shipments_updated_at" BEFORE UPDATE ON "public"."shipments" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_shipping_providers_updated_at" BEFORE UPDATE ON "public"."shipping_providers" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_spc_control_parameters_updated_at" BEFORE UPDATE ON "public"."spc_control_parameters" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_technical_conversations_updated_at" BEFORE UPDATE ON "public"."technical_conversations" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_technical_documents_updated_at" BEFORE UPDATE ON "public"."technical_documents" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_technical_sheets_updated_at" BEFORE UPDATE ON "public"."technical_sheets" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_user_favorites_updated_at" BEFORE UPDATE ON "public"."user_favorites" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_user_notification_settings_updated_at" BEFORE UPDATE ON "public"."user_notification_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."abc_activities"
    ADD CONSTRAINT "abc_activities_technique_id_fkey" FOREIGN KEY ("technique_id") REFERENCES "public"."techniques"("id");



ALTER TABLE ONLY "public"."abc_activity_rates"
    ADD CONSTRAINT "abc_activity_rates_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "public"."abc_activities"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."abc_activity_rates"
    ADD CONSTRAINT "abc_activity_rates_cost_pool_id_fkey" FOREIGN KEY ("cost_pool_id") REFERENCES "public"."abc_cost_pools"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."abc_job_costs"
    ADD CONSTRAINT "abc_job_costs_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "public"."abc_activities"("id");



ALTER TABLE ONLY "public"."abc_job_costs"
    ADD CONSTRAINT "abc_job_costs_cost_pool_id_fkey" FOREIGN KEY ("cost_pool_id") REFERENCES "public"."abc_cost_pools"("id");



ALTER TABLE ONLY "public"."abc_job_costs"
    ADD CONSTRAINT "abc_job_costs_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."blocked_ips"
    ADD CONSTRAINT "blocked_ips_blocked_by_fkey" FOREIGN KEY ("blocked_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."blocked_ips"
    ADD CONSTRAINT "blocked_ips_unblocked_by_fkey" FOREIGN KEY ("unblocked_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."business_config"
    ADD CONSTRAINT "business_config_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."dashboard_presets"
    ADD CONSTRAINT "dashboard_presets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."document_versions"
    ADD CONSTRAINT "document_versions_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "public"."technical_documents"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."efficiency_alert_history"
    ADD CONSTRAINT "efficiency_alert_history_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."energy_alerts"
    ADD CONSTRAINT "energy_alerts_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."energy_consumption"
    ADD CONSTRAINT "energy_consumption_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."energy_targets"
    ADD CONSTRAINT "energy_targets_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."geo_blocking_rules"
    ADD CONSTRAINT "geo_blocking_rules_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."geo_blocking_settings"
    ADD CONSTRAINT "geo_blocking_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "public"."inventory_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ip_allowlist"
    ADD CONSTRAINT "ip_allowlist_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."job_status_audit"
    ADD CONSTRAINT "job_status_audit_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."job_status_audit"
    ADD CONSTRAINT "job_status_audit_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."job_status_history"
    ADD CONSTRAINT "job_status_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."job_status_history"
    ADD CONSTRAINT "job_status_history_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."jobs"
    ADD CONSTRAINT "jobs_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."jobs"
    ADD CONSTRAINT "jobs_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."jobs"
    ADD CONSTRAINT "jobs_parent_job_id_fkey" FOREIGN KEY ("parent_job_id") REFERENCES "public"."jobs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."jobs"
    ADD CONSTRAINT "jobs_product_category_id_fkey" FOREIGN KEY ("product_category_id") REFERENCES "public"."product_categories"("id");



ALTER TABLE ONLY "public"."jobs"
    ADD CONSTRAINT "jobs_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipments"("id");



ALTER TABLE ONLY "public"."jobs"
    ADD CONSTRAINT "jobs_technique_id_fkey" FOREIGN KEY ("technique_id") REFERENCES "public"."techniques"("id");



ALTER TABLE ONLY "public"."kpi_alerts"
    ADD CONSTRAINT "kpi_alerts_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."login_audit"
    ADD CONSTRAINT "login_audit_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."lot_components"
    ADD CONSTRAINT "lot_components_component_lot_id_fkey" FOREIGN KEY ("component_lot_id") REFERENCES "public"."production_lots"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."lot_components"
    ADD CONSTRAINT "lot_components_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "public"."production_lots"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."lot_components"
    ADD CONSTRAINT "lot_components_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."lot_movements"
    ADD CONSTRAINT "lot_movements_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."lot_movements"
    ADD CONSTRAINT "lot_movements_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "public"."production_lots"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."lot_quality_inspections"
    ADD CONSTRAINT "lot_quality_inspections_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "public"."production_lots"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."machine_downtime"
    ADD CONSTRAINT "machine_downtime_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id");



ALTER TABLE ONLY "public"."machine_downtime"
    ADD CONSTRAINT "machine_downtime_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."machine_downtime"
    ADD CONSTRAINT "machine_downtime_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."machine_event_audit"
    ADD CONSTRAINT "machine_event_audit_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."machine_event_audit"
    ADD CONSTRAINT "machine_event_audit_performed_by_fkey" FOREIGN KEY ("performed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."machine_health_metrics"
    ADD CONSTRAINT "machine_health_metrics_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."machine_predictions"
    ADD CONSTRAINT "machine_predictions_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."machines"
    ADD CONSTRAINT "machines_technique_id_fkey" FOREIGN KEY ("technique_id") REFERENCES "public"."techniques"("id");



ALTER TABLE ONLY "public"."maintenance_alerts"
    ADD CONSTRAINT "maintenance_alerts_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."maintenance_alerts"
    ADD CONSTRAINT "maintenance_alerts_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "public"."maintenance_schedules"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."maintenance_checklist_items"
    ADD CONSTRAINT "maintenance_checklist_items_checklist_id_fkey" FOREIGN KEY ("checklist_id") REFERENCES "public"."maintenance_checklists"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."maintenance_checklists"
    ADD CONSTRAINT "maintenance_checklists_maintenance_type_id_fkey" FOREIGN KEY ("maintenance_type_id") REFERENCES "public"."maintenance_types"("id");



ALTER TABLE ONLY "public"."maintenance_checklists"
    ADD CONSTRAINT "maintenance_checklists_technique_id_fkey" FOREIGN KEY ("technique_id") REFERENCES "public"."techniques"("id");



ALTER TABLE ONLY "public"."maintenance_item_responses"
    ADD CONSTRAINT "maintenance_item_responses_checklist_item_id_fkey" FOREIGN KEY ("checklist_item_id") REFERENCES "public"."maintenance_checklist_items"("id");



ALTER TABLE ONLY "public"."maintenance_item_responses"
    ADD CONSTRAINT "maintenance_item_responses_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "public"."maintenance_records"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."maintenance_records"
    ADD CONSTRAINT "maintenance_records_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."maintenance_records"
    ADD CONSTRAINT "maintenance_records_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."maintenance_records"
    ADD CONSTRAINT "maintenance_records_maintenance_type_id_fkey" FOREIGN KEY ("maintenance_type_id") REFERENCES "public"."maintenance_types"("id");



ALTER TABLE ONLY "public"."maintenance_records"
    ADD CONSTRAINT "maintenance_records_override_by_fkey" FOREIGN KEY ("override_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."maintenance_records"
    ADD CONSTRAINT "maintenance_records_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "public"."maintenance_schedules"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."maintenance_records"
    ADD CONSTRAINT "maintenance_records_technical_sheet_id_fkey" FOREIGN KEY ("technical_sheet_id") REFERENCES "public"."technical_sheets"("id");



ALTER TABLE ONLY "public"."maintenance_schedules"
    ADD CONSTRAINT "maintenance_schedules_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."maintenance_schedules"
    ADD CONSTRAINT "maintenance_schedules_maintenance_type_id_fkey" FOREIGN KEY ("maintenance_type_id") REFERENCES "public"."maintenance_types"("id");



ALTER TABLE ONLY "public"."new_device_alerts"
    ADD CONSTRAINT "new_device_alerts_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "public"."user_devices"("id");



ALTER TABLE ONLY "public"."operator_machines"
    ADD CONSTRAINT "operator_machines_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."operator_machines"
    ADD CONSTRAINT "operator_machines_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."operator_machines"
    ADD CONSTRAINT "operator_machines_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."operator_skills"
    ADD CONSTRAINT "operator_skills_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."packaging_defects"
    ADD CONSTRAINT "packaging_defects_packaging_task_id_fkey" FOREIGN KEY ("packaging_task_id") REFERENCES "public"."packaging_tasks"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."packaging_defects"
    ADD CONSTRAINT "packaging_defects_reported_by_fkey" FOREIGN KEY ("reported_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."packaging_sla_overrides"
    ADD CONSTRAINT "packaging_sla_overrides_technique_id_fkey" FOREIGN KEY ("technique_id") REFERENCES "public"."techniques"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."packaging_task_checklist"
    ADD CONSTRAINT "packaging_task_checklist_checked_by_fkey" FOREIGN KEY ("checked_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."packaging_task_checklist"
    ADD CONSTRAINT "packaging_task_checklist_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "public"."packaging_checklist_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."packaging_task_checklist"
    ADD CONSTRAINT "packaging_task_checklist_packaging_task_id_fkey" FOREIGN KEY ("packaging_task_id") REFERENCES "public"."packaging_tasks"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."packaging_tasks"
    ADD CONSTRAINT "packaging_tasks_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."packaging_tasks"
    ADD CONSTRAINT "packaging_tasks_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."password_reset_requests"
    ADD CONSTRAINT "password_reset_requests_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."pre_production_checklists"
    ADD CONSTRAINT "pre_production_checklists_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prediction_history"
    ADD CONSTRAINT "prediction_history_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."prediction_history"
    ADD CONSTRAINT "prediction_history_prediction_id_fkey" FOREIGN KEY ("prediction_id") REFERENCES "public"."machine_predictions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."production_losses"
    ADD CONSTRAINT "production_losses_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."production_losses"
    ADD CONSTRAINT "production_losses_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."production_lots"
    ADD CONSTRAINT "production_lots_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."push_notifications"
    ADD CONSTRAINT "push_notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."qr_scan_history"
    ADD CONSTRAINT "qr_scan_history_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."qr_scan_history"
    ADD CONSTRAINT "qr_scan_history_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."rate_limit_logs"
    ADD CONSTRAINT "rate_limit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."rate_limit_settings"
    ADD CONSTRAINT "rate_limit_settings_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."report_templates"
    ADD CONSTRAINT "report_templates_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."reward_redemptions"
    ADD CONSTRAINT "reward_redemptions_reward_id_fkey" FOREIGN KEY ("reward_id") REFERENCES "public"."gamification_rewards"("id");



ALTER TABLE ONLY "public"."reward_redemptions"
    ADD CONSTRAINT "reward_redemptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."role_permissions"
    ADD CONSTRAINT "role_permissions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."security_events"
    ADD CONSTRAINT "security_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."shift_checklist_templates"
    ADD CONSTRAINT "shift_checklist_templates_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."shift_handover_checklist"
    ADD CONSTRAINT "shift_handover_checklist_handover_id_fkey" FOREIGN KEY ("handover_id") REFERENCES "public"."shift_handovers"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."shift_handovers"
    ADD CONSTRAINT "shift_handovers_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."shift_occurrences"
    ADD CONSTRAINT "shift_occurrences_handover_id_fkey" FOREIGN KEY ("handover_id") REFERENCES "public"."shift_handovers"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."shift_occurrences"
    ADD CONSTRAINT "shift_occurrences_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id");



ALTER TABLE ONLY "public"."shift_occurrences"
    ADD CONSTRAINT "shift_occurrences_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."shift_pending_tasks"
    ADD CONSTRAINT "shift_pending_tasks_handover_id_fkey" FOREIGN KEY ("handover_id") REFERENCES "public"."shift_handovers"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."shift_pending_tasks"
    ADD CONSTRAINT "shift_pending_tasks_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id");



ALTER TABLE ONLY "public"."shift_pending_tasks"
    ADD CONSTRAINT "shift_pending_tasks_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."shipments"
    ADD CONSTRAINT "shipments_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."shipments"
    ADD CONSTRAINT "shipments_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "public"."shipping_providers"("id");



ALTER TABLE ONLY "public"."spc_alerts"
    ADD CONSTRAINT "spc_alerts_measurement_id_fkey" FOREIGN KEY ("measurement_id") REFERENCES "public"."spc_measurements"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."spc_alerts"
    ADD CONSTRAINT "spc_alerts_parameter_id_fkey" FOREIGN KEY ("parameter_id") REFERENCES "public"."spc_control_parameters"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."spc_capability_history"
    ADD CONSTRAINT "spc_capability_history_parameter_id_fkey" FOREIGN KEY ("parameter_id") REFERENCES "public"."spc_control_parameters"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."spc_control_parameters"
    ADD CONSTRAINT "spc_control_parameters_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."spc_measurements"
    ADD CONSTRAINT "spc_measurements_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."spc_measurements"
    ADD CONSTRAINT "spc_measurements_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "public"."production_lots"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."spc_measurements"
    ADD CONSTRAINT "spc_measurements_parameter_id_fkey" FOREIGN KEY ("parameter_id") REFERENCES "public"."spc_control_parameters"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."technical_documents"
    ADD CONSTRAINT "technical_documents_technical_sheet_id_fkey" FOREIGN KEY ("technical_sheet_id") REFERENCES "public"."technical_sheets"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."technical_messages"
    ADD CONSTRAINT "technical_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."technical_conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."technical_sheet_audit_logs"
    ADD CONSTRAINT "technical_sheet_audit_logs_technical_sheet_id_fkey" FOREIGN KEY ("technical_sheet_id") REFERENCES "public"."technical_sheets"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."technical_sheet_audit_logs"
    ADD CONSTRAINT "technical_sheet_audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."technical_sheet_audit"
    ADD CONSTRAINT "technical_sheet_audit_technical_sheet_id_fkey" FOREIGN KEY ("technical_sheet_id") REFERENCES "public"."technical_sheets"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."technical_sheet_audit"
    ADD CONSTRAINT "technical_sheet_audit_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."technical_sheet_favorites"
    ADD CONSTRAINT "technical_sheet_favorites_technical_sheet_id_fkey" FOREIGN KEY ("technical_sheet_id") REFERENCES "public"."technical_sheets"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."technical_sheet_favorites"
    ADD CONSTRAINT "technical_sheet_favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."technical_sheet_materials"
    ADD CONSTRAINT "technical_sheet_materials_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "public"."inventory_items"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."technical_sheet_materials"
    ADD CONSTRAINT "technical_sheet_materials_technical_sheet_id_fkey" FOREIGN KEY ("technical_sheet_id") REFERENCES "public"."technical_sheets"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."technical_sheet_steps"
    ADD CONSTRAINT "technical_sheet_steps_technical_sheet_id_fkey" FOREIGN KEY ("technical_sheet_id") REFERENCES "public"."technical_sheets"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."technical_sheet_tips"
    ADD CONSTRAINT "technical_sheet_tips_technical_sheet_id_fkey" FOREIGN KEY ("technical_sheet_id") REFERENCES "public"."technical_sheets"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."technical_sheet_versions"
    ADD CONSTRAINT "technical_sheet_versions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."technical_sheet_versions"
    ADD CONSTRAINT "technical_sheet_versions_sheet_id_fkey" FOREIGN KEY ("sheet_id") REFERENCES "public"."technical_sheets"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."technical_sheets"
    ADD CONSTRAINT "technical_sheets_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."technical_sheets"
    ADD CONSTRAINT "technical_sheets_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id");



ALTER TABLE ONLY "public"."technical_sheets"
    ADD CONSTRAINT "technical_sheets_product_category_id_fkey" FOREIGN KEY ("product_category_id") REFERENCES "public"."product_categories"("id");



ALTER TABLE ONLY "public"."technical_sheets"
    ADD CONSTRAINT "technical_sheets_recommended_machine_id_fkey" FOREIGN KEY ("recommended_machine_id") REFERENCES "public"."machines"("id");



ALTER TABLE ONLY "public"."technical_sheets"
    ADD CONSTRAINT "technical_sheets_technique_id_fkey" FOREIGN KEY ("technique_id") REFERENCES "public"."techniques"("id");



ALTER TABLE ONLY "public"."technical_sheets"
    ADD CONSTRAINT "technical_sheets_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."tpm_execution_alerts"
    ADD CONSTRAINT "tpm_execution_alerts_execution_id_record_fkey" FOREIGN KEY ("execution_id") REFERENCES "public"."maintenance_records"("id") ON DELETE CASCADE NOT VALID;



ALTER TABLE ONLY "public"."tpm_execution_audit_logs"
    ADD CONSTRAINT "tpm_execution_audit_logs_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."tpm_execution_audit_logs"
    ADD CONSTRAINT "tpm_execution_audit_logs_execution_id_fkey" FOREIGN KEY ("execution_id") REFERENCES "public"."maintenance_records"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."tpm_execution_parts"
    ADD CONSTRAINT "tpm_execution_parts_execution_id_record_fkey" FOREIGN KEY ("execution_id") REFERENCES "public"."maintenance_records"("id") ON DELETE CASCADE NOT VALID;



ALTER TABLE ONLY "public"."tpm_execution_supplies"
    ADD CONSTRAINT "tpm_execution_supplies_execution_id_record_fkey" FOREIGN KEY ("execution_id") REFERENCES "public"."maintenance_records"("id") ON DELETE CASCADE NOT VALID;



ALTER TABLE ONLY "public"."tpm_executions"
    ADD CONSTRAINT "tpm_executions_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."tpm_executions"
    ADD CONSTRAINT "tpm_executions_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "public"."maintenance_schedules"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."tpm_executions"
    ADD CONSTRAINT "tpm_executions_technical_sheet_id_fkey" FOREIGN KEY ("technical_sheet_id") REFERENCES "public"."technical_sheets"("id");



ALTER TABLE ONLY "public"."tpm_executions"
    ADD CONSTRAINT "tpm_executions_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."tpm_notification_logs"
    ADD CONSTRAINT "tpm_notification_logs_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."tpm_notification_logs"
    ADD CONSTRAINT "tpm_notification_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."tpm_notification_queue"
    ADD CONSTRAINT "tpm_notification_queue_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."tpm_notification_queue"
    ADD CONSTRAINT "tpm_notification_queue_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "public"."tpm_notification_templates_published"("id");



ALTER TABLE ONLY "public"."tpm_notification_templates_published"
    ADD CONSTRAINT "tpm_notification_templates_published_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "public"."tpm_notification_templates"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."tpm_parameter_alerts"
    ADD CONSTRAINT "tpm_parameter_alerts_execution_id_record_fkey" FOREIGN KEY ("execution_id") REFERENCES "public"."maintenance_records"("id") ON DELETE CASCADE NOT VALID;



ALTER TABLE ONLY "public"."tpm_severity_configs"
    ADD CONSTRAINT "tpm_severity_configs_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_favorites"
    ADD CONSTRAINT "user_favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_mfa_settings"
    ADD CONSTRAINT "user_mfa_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_notification_settings"
    ADD CONSTRAINT "user_notification_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



CREATE POLICY "AAL2 required for user_roles deletes" ON "public"."user_roles" AS RESTRICTIVE FOR DELETE TO "authenticated" USING ((COALESCE(("auth"."jwt"() ->> 'aal'::"text"), 'aal1'::"text") = 'aal2'::"text"));



CREATE POLICY "AAL2 required for user_roles inserts" ON "public"."user_roles" AS RESTRICTIVE FOR INSERT TO "authenticated" WITH CHECK ((COALESCE(("auth"."jwt"() ->> 'aal'::"text"), 'aal1'::"text") = 'aal2'::"text"));



CREATE POLICY "AAL2 required for user_roles updates" ON "public"."user_roles" AS RESTRICTIVE FOR UPDATE TO "authenticated" USING ((COALESCE(("auth"."jwt"() ->> 'aal'::"text"), 'aal1'::"text") = 'aal2'::"text")) WITH CHECK ((COALESCE(("auth"."jwt"() ->> 'aal'::"text"), 'aal1'::"text") = 'aal2'::"text"));



CREATE POLICY "Active roles can access tpm notification queue" ON "public"."tpm_notification_queue" TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can insert execution supplies" ON "public"."tpm_execution_supplies" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can insert losses" ON "public"."production_losses" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can insert maintenance records" ON "public"."maintenance_records" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can insert measurements" ON "public"."spc_measurements" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can insert movements" ON "public"."lot_movements" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can insert pre-prod checklists" ON "public"."pre_production_checklists" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can manage energy alerts" ON "public"."energy_alerts" TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can manage execution supplies" ON "public"."tpm_execution_supplies" TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can manage handover checklist" ON "public"."shift_handover_checklist" TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can manage inspections" ON "public"."lot_quality_inspections" TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can manage item responses" ON "public"."maintenance_item_responses" TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can manage machine downtime" ON "public"."machine_downtime" TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can manage occurrences" ON "public"."shift_occurrences" TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can manage pending tasks" ON "public"."shift_pending_tasks" TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can manage severity configs" ON "public"."tpm_severity_configs" TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can manage tpm execution alerts" ON "public"."tpm_execution_alerts" TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can manage tpm parts" ON "public"."tpm_execution_parts" TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can update pre-prod checklists" ON "public"."pre_production_checklists" FOR UPDATE TO "authenticated" USING ("public"."has_any_active_role"()) WITH CHECK ("public"."has_any_active_role"());



CREATE POLICY "Active roles can view active rewards" ON "public"."gamification_rewards" FOR SELECT TO "authenticated" USING ((("is_active" = true) AND "public"."has_any_active_role"()));



CREATE POLICY "Active roles can view approved document versions" ON "public"."document_versions" FOR SELECT TO "authenticated" USING (("public"."has_any_active_role"() AND (EXISTS ( SELECT 1
   FROM "public"."technical_documents" "td"
  WHERE (("td"."id" = "document_versions"."document_id") AND (("td"."status" = 'approved'::"text") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")))))));



CREATE POLICY "Active roles can view approved documents" ON "public"."technical_documents" FOR SELECT TO "authenticated" USING (("public"."has_any_active_role"() AND (("status" = 'approved'::"text") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role"))));



CREATE POLICY "Active roles can view inventory items" ON "public"."inventory_items" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Active roles can view inventory movements" ON "public"."inventory_movements" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Active roles can view shift occurrences" ON "public"."shift_occurrences" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Active roles can view shift pending tasks" ON "public"."shift_pending_tasks" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Active roles can view shipments" ON "public"."shipments" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Active roles can view shipping providers" ON "public"."shipping_providers" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Active roles can view tpm execution audit logs" ON "public"."tpm_execution_audit_logs" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Active roles can view tpm executions" ON "public"."tpm_executions" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Active roles can view tpm parts" ON "public"."tpm_execution_parts" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Admins can manage all user roles" ON "public"."user_roles" TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'admin'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can manage maintenance schedules" ON "public"."maintenance_schedules" USING ("app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can view all alerts" ON "public"."kpi_alerts" FOR SELECT TO "authenticated" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'admin'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "All active users read settings" ON "public"."packaging_settings" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Allow authenticated to view test results" ON "public"."rls_test_results" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Anyone can request password reset" ON "public"."password_reset_requests" FOR INSERT TO "authenticated", "anon" WITH CHECK (("status" = 'pending'::"text"));



CREATE POLICY "Anyone can see defects" ON "public"."packaging_defects" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Anyone can view checklists" ON "public"."pre_production_checklists" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Apenas administradores gerenciam flags" ON "public"."feature_flags" TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role"));



CREATE POLICY "Apenas administradores veem traces" ON "public"."telemetry_traces" FOR SELECT TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role"));



CREATE POLICY "Apenas gestores podem atualizar configs" ON "public"."business_config" FOR UPDATE TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role"));



CREATE POLICY "Authenticated can insert device alerts" ON "public"."new_device_alerts" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Authenticated can insert own devices" ON "public"."user_devices" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Authenticated can update device alerts" ON "public"."new_device_alerts" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Authenticated can update own devices" ON "public"."user_devices" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Authenticated users can create handovers" ON "public"."shift_handovers" FOR INSERT WITH CHECK ((( SELECT "auth"."uid"() AS "uid") IS NOT NULL));



CREATE POLICY "Authenticated users can insert traces" ON "public"."telemetry_traces" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") IS NOT NULL));



CREATE POLICY "Authenticated users can send chat messages" ON "public"."chat_messages" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "sender_id"));



CREATE POLICY "Authenticated users can view SPC measurements" ON "public"."spc_measurements" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view achievements" ON "public"."operator_achievements" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view activities" ON "public"."abc_activities" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view activity rates" ON "public"."abc_activity_rates" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view capability history" ON "public"."spc_capability_history" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view chat messages" ON "public"."chat_messages" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view checklist items" ON "public"."shift_handover_checklist" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view control parameters" ON "public"."spc_control_parameters" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view cost pools" ON "public"."abc_cost_pools" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view efficiency alert history" ON "public"."efficiency_alert_history" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view energy alerts" ON "public"."energy_alerts" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view energy consumption" ON "public"."energy_consumption" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view energy targets" ON "public"."energy_targets" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view field mappings" ON "public"."bitrix24_field_mappings" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view health metrics" ON "public"."machine_health_metrics" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view item responses" ON "public"."maintenance_item_responses" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view job costs" ON "public"."abc_job_costs" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view job status history" ON "public"."job_status_history" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view jobs" ON "public"."jobs" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view lot components" ON "public"."lot_components" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view lot movements" ON "public"."lot_movements" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view machine downtime" ON "public"."machine_downtime" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view machines" ON "public"."machines" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view maintenance alerts" ON "public"."maintenance_alerts" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view maintenance checklist items" ON "public"."maintenance_checklist_items" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view maintenance checklists" ON "public"."maintenance_checklists" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view maintenance records" ON "public"."maintenance_records" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view maintenance schedules" ON "public"."maintenance_schedules" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view maintenance types" ON "public"."maintenance_types" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view materials" ON "public"."materials" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view occurrences" ON "public"."shift_occurrences" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view operator goals" ON "public"."operator_goals" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view operator machines" ON "public"."operator_machines" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view operator skills" ON "public"."operator_skills" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view parameter alerts" ON "public"."tpm_parameter_alerts" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view pending tasks" ON "public"."shift_pending_tasks" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view permissions" ON "public"."role_permissions" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view prediction history" ON "public"."prediction_history" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view predictions" ON "public"."machine_predictions" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view product categories" ON "public"."product_categories" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view production losses" ON "public"."production_losses" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view production lots" ON "public"."production_lots" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view quality inspections" ON "public"."lot_quality_inspections" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view rankings" ON "public"."operator_rankings" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view scan history" ON "public"."qr_scan_history" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view shift checklist templates" ON "public"."shift_checklist_templates" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view shift handovers" ON "public"."shift_handovers" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view spc alerts" ON "public"."spc_alerts" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view summaries" ON "public"."daily_summaries" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view technical sheet materials" ON "public"."technical_sheet_materials" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view technical sheet steps" ON "public"."technical_sheet_steps" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view technical sheet tips" ON "public"."technical_sheet_tips" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view technical sheets" ON "public"."technical_sheets" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view techniques" ON "public"."techniques" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view tpm execution alerts" ON "public"."tpm_execution_alerts" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authenticated users can view tpm execution supplies" ON "public"."tpm_execution_supplies" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Authorized defect management" ON "public"."packaging_defects" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."packaging_tasks"
  WHERE (("packaging_tasks"."id" = "packaging_defects"."packaging_task_id") AND (("packaging_tasks"."assigned_to" = "auth"."uid"()) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role"))))));



CREATE POLICY "Configs são visíveis por todos autenticados" ON "public"."business_config" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Coordenadores e gestores leem historico de cron" ON "public"."cron_health_history" FOR SELECT TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role")));



CREATE POLICY "Coordenadores e gestores leem tendencia p95" ON "public"."cron_p95_daily" FOR SELECT TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and above can manage shipments" ON "public"."shipments" TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role")));



CREATE POLICY "Coordinators and admins can manage alerts" ON "public"."tpm_parameter_alerts" TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can delete jobs" ON "public"."jobs" FOR DELETE USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can insert jobs" ON "public"."jobs" FOR INSERT WITH CHECK (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can manage geo rules" ON "public"."geo_blocking_rules" TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can manage geo settings" ON "public"."geo_blocking_settings" TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can update jobs" ON "public"."jobs" FOR UPDATE USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can update requests" ON "public"."password_reset_requests" FOR UPDATE TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can view all requests" ON "public"."password_reset_requests" FOR SELECT USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can view audit log" ON "public"."audit_log" FOR SELECT TO "authenticated" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can view csp reports" ON "public"."csp_violation_reports" FOR SELECT USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can view edge health" ON "public"."edge_health_history" FOR SELECT TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can view geo blocking rules" ON "public"."geo_blocking_rules" FOR SELECT TO "authenticated" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can view geo logs" ON "public"."geo_blocking_logs" FOR SELECT USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can view geo settings" ON "public"."geo_blocking_settings" FOR SELECT TO "authenticated" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can view rate limit logs" ON "public"."rate_limit_logs" FOR SELECT USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can view security events" ON "public"."security_events" FOR SELECT USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can view sync history" ON "public"."bitrix24_sync_history" FOR SELECT USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators and managers can view telemetry" ON "public"."query_telemetry" FOR SELECT TO "authenticated" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators can delete telemetry" ON "public"."query_telemetry" FOR DELETE TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can insert operator audit logs" ON "public"."operator_status_audit" FOR INSERT WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage IP allowlist" ON "public"."ip_allowlist" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage SPC alerts" ON "public"."spc_alerts" TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage SPC parameters" ON "public"."spc_control_parameters" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators can manage achievements" ON "public"."operator_achievements" TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage activities" ON "public"."abc_activities" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage activity rates" ON "public"."abc_activity_rates" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage blocked IPs" ON "public"."blocked_ips" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage checklist items" ON "public"."maintenance_checklist_items" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage cost pools" ON "public"."abc_cost_pools" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage documents" ON "public"."technical_documents" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators can manage energy consumption" ON "public"."energy_consumption" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage energy targets" ON "public"."energy_targets" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage geo blocking rules" ON "public"."geo_blocking_rules" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage geo settings" ON "public"."geo_blocking_settings" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage job costs" ON "public"."abc_job_costs" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage lot components" ON "public"."lot_components" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators can manage machines" ON "public"."machines" TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage maintenance checklists" ON "public"."maintenance_checklists" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage maintenance schedules" ON "public"."maintenance_schedules" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage maintenance types" ON "public"."maintenance_types" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage mappings" ON "public"."bitrix24_field_mappings" TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage materials" ON "public"."materials" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage operator goals" ON "public"."operator_goals" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage operator machines" ON "public"."operator_machines" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage operator roles" ON "public"."user_roles" TO "authenticated" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") AND ("role" = 'operator'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") AND ("role" = 'operator'::"public"."app_role")));



CREATE POLICY "Coordinators can manage operator skills" ON "public"."operator_skills" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage permissions" ON "public"."role_permissions" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage prediction history" ON "public"."prediction_history" TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage product categories" ON "public"."product_categories" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage production lots" ON "public"."production_lots" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators can manage quality inspections" ON "public"."lot_quality_inspections" TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage rankings" ON "public"."operator_rankings" TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage rate limit settings" ON "public"."rate_limit_settings" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage sheet materials" ON "public"."technical_sheet_materials" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage sheet steps" ON "public"."technical_sheet_steps" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage sheet tips" ON "public"."technical_sheet_tips" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage shift handover checklist" ON "public"."shift_handover_checklist" TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage shift pending tasks" ON "public"."shift_pending_tasks" TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage summaries" ON "public"."daily_summaries" TO "authenticated" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators can manage technical sheets" ON "public"."technical_sheets" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage techniques" ON "public"."techniques" TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage templates" ON "public"."shift_checklist_templates" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can manage versions" ON "public"."document_versions" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can update password reset requests" ON "public"."password_reset_requests" FOR UPDATE TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")) WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can view IP allowlist" ON "public"."ip_allowlist" FOR SELECT USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators can view all MFA settings" ON "public"."user_mfa_settings" FOR SELECT USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators can view all login audit" ON "public"."login_audit" FOR SELECT USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators can view all profiles" ON "public"."profiles" FOR SELECT USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Coordinators can view all roles" ON "public"."user_roles" FOR SELECT USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



CREATE POLICY "Coordinators can view operator audit logs" ON "public"."operator_status_audit" FOR SELECT USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Deny all changes to audit logs" ON "public"."audit_log" USING (false) WITH CHECK (false);



CREATE POLICY "Deny direct client writes to job_status_audit" ON "public"."job_status_audit" TO "authenticated", "anon" USING (false) WITH CHECK (false);



CREATE POLICY "Elevated can delete occurrences" ON "public"."shift_occurrences" FOR DELETE TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Elevated can delete tasks" ON "public"."shift_pending_tasks" FOR DELETE TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Elevated can delete tpm executions" ON "public"."tpm_executions" FOR DELETE TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Elevated can insert efficiency alerts" ON "public"."efficiency_alert_history" FOR INSERT TO "authenticated" WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Elevated can insert maintenance alerts" ON "public"."maintenance_alerts" FOR INSERT TO "authenticated" WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Elevated can insert sync records" ON "public"."bitrix24_sync_history" FOR INSERT TO "authenticated" WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Elevated can update efficiency alerts" ON "public"."efficiency_alert_history" FOR UPDATE TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Elevated can update maintenance alerts" ON "public"."maintenance_alerts" FOR UPDATE TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Elevated can update sync records" ON "public"."bitrix24_sync_history" FOR UPDATE TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Elevated or published sheets audit visibility" ON "public"."technical_sheet_audit_logs" FOR SELECT TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR (EXISTS ( SELECT 1
   FROM "public"."technical_sheets" "ts"
  WHERE (("ts"."id" = "technical_sheet_audit_logs"."technical_sheet_id") AND ("ts"."status" = 'published'::"public"."sheet_status"))))));



CREATE POLICY "Flags visíveis por todos autenticados" ON "public"."feature_flags" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Gestores podem inserir configs" ON "public"."business_config" FOR INSERT TO "authenticated" WITH CHECK ("app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role"));



CREATE POLICY "Handover participants can insert occurrences" ON "public"."shift_occurrences" FOR INSERT TO "authenticated" WITH CHECK (((EXISTS ( SELECT 1
   FROM "public"."shift_handovers" "h"
  WHERE (("h"."id" = "shift_occurrences"."handover_id") AND (("h"."outgoing_operator_id" = "auth"."uid"()) OR ("h"."incoming_operator_id" = "auth"."uid"()))))) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Handover participants can insert tasks" ON "public"."shift_pending_tasks" FOR INSERT TO "authenticated" WITH CHECK (((EXISTS ( SELECT 1
   FROM "public"."shift_handovers" "h"
  WHERE (("h"."id" = "shift_pending_tasks"."handover_id") AND (("h"."outgoing_operator_id" = "auth"."uid"()) OR ("h"."incoming_operator_id" = "auth"."uid"()))))) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Handover participants can update occurrences" ON "public"."shift_occurrences" FOR UPDATE TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM "public"."shift_handovers" "h"
  WHERE (("h"."id" = "shift_occurrences"."handover_id") AND (("h"."outgoing_operator_id" = "auth"."uid"()) OR ("h"."incoming_operator_id" = "auth"."uid"()))))) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (((EXISTS ( SELECT 1
   FROM "public"."shift_handovers" "h"
  WHERE (("h"."id" = "shift_occurrences"."handover_id") AND (("h"."outgoing_operator_id" = "auth"."uid"()) OR ("h"."incoming_operator_id" = "auth"."uid"()))))) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Handover participants can update tasks" ON "public"."shift_pending_tasks" FOR UPDATE TO "authenticated" USING (((EXISTS ( SELECT 1
   FROM "public"."shift_handovers" "h"
  WHERE (("h"."id" = "shift_pending_tasks"."handover_id") AND (("h"."outgoing_operator_id" = "auth"."uid"()) OR ("h"."incoming_operator_id" = "auth"."uid"()))))) OR ("completed_by" = "auth"."uid"()) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (((EXISTS ( SELECT 1
   FROM "public"."shift_handovers" "h"
  WHERE (("h"."id" = "shift_pending_tasks"."handover_id") AND (("h"."outgoing_operator_id" = "auth"."uid"()) OR ("h"."incoming_operator_id" = "auth"."uid"()))))) OR ("completed_by" = "auth"."uid"()) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Inventory items managed by managers/coordinators" ON "public"."inventory_items" TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role")));



CREATE POLICY "Logs viewable by authenticated users" ON "public"."tpm_notification_logs" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Managers and admins can manage shipping providers" ON "public"."shipping_providers" TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role")));



CREATE POLICY "Managers and admins can read archived jobs" ON "public"."archived_jobs" FOR SELECT USING (("app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Managers and admins can read backup logs" ON "public"."backup_logs" FOR SELECT USING (("app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Managers and admins can read system metrics" ON "public"."system_metrics" FOR SELECT USING (("app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Managers can create parameter alerts" ON "public"."tpm_parameter_alerts" FOR INSERT TO "authenticated" WITH CHECK ("app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role"));



CREATE POLICY "Managers can manage maintenance schedules" ON "public"."maintenance_schedules" USING ("app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role")) WITH CHECK ("app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role"));



CREATE POLICY "Managers can manage non-privileged roles" ON "public"."user_roles" TO "authenticated" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role") AND ("role" <> ALL (ARRAY['admin'::"public"."app_role", 'manager'::"public"."app_role"])))) WITH CHECK (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role") AND ("role" <> ALL (ARRAY['admin'::"public"."app_role", 'manager'::"public"."app_role"]))));



CREATE POLICY "Managers can view all roles" ON "public"."user_roles" FOR SELECT USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Managers can view blocked IPs" ON "public"."blocked_ips" FOR SELECT USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role"));



CREATE POLICY "Managers can view rate limit settings" ON "public"."rate_limit_settings" FOR SELECT USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role"));



CREATE POLICY "Managers can view webhook logs" ON "public"."webhook_logs" FOR SELECT TO "authenticated" USING ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role"));



CREATE POLICY "Only coordinators can manage capability history" ON "public"."spc_capability_history" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Only coordinators can manage health metrics" ON "public"."machine_health_metrics" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Only coordinators can manage predictions" ON "public"."machine_predictions" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Operators can update jobs on assigned machines" ON "public"."jobs" FOR UPDATE TO "authenticated" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'operator'::"public"."app_role") AND ("machine_id" IN ( SELECT "operator_machines"."machine_id"
   FROM "public"."operator_machines"
  WHERE ("operator_machines"."operator_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Operators can update their handovers" ON "public"."shift_handovers" FOR UPDATE USING ((("outgoing_operator_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("incoming_operator_id" = ( SELECT "auth"."uid"() AS "uid")) OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role")));



CREATE POLICY "Operators insert defects on their tasks" ON "public"."packaging_defects" FOR INSERT TO "authenticated" WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'operator'::"public"."app_role") AND ("reported_by" = "auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM "public"."packaging_tasks" "t"
  WHERE (("t"."id" = "packaging_defects"."packaging_task_id") AND (("t"."assigned_to" IS NULL) OR ("t"."assigned_to" = "auth"."uid"())))))));



CREATE POLICY "Operators insert own spc measurements" ON "public"."spc_measurements" FOR INSERT TO "authenticated" WITH CHECK ((("operator_id" = "auth"."uid"()) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Operators update their own packaging tasks" ON "public"."packaging_tasks" FOR UPDATE TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'operator'::"public"."app_role") AND (("assigned_to" IS NULL) OR ("assigned_to" = "auth"."uid"())))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'operator'::"public"."app_role") AND (("assigned_to" IS NULL) OR ("assigned_to" = "auth"."uid"()))));



CREATE POLICY "Operators view defects of accessible tasks" ON "public"."packaging_defects" FOR SELECT TO "authenticated" USING (("public"."has_any_active_role"() AND (EXISTS ( SELECT 1
   FROM "public"."packaging_tasks" "t"
  WHERE (("t"."id" = "packaging_defects"."packaging_task_id") AND (("t"."assigned_to" IS NULL) OR ("t"."assigned_to" = "auth"."uid"())))))));



CREATE POLICY "Operators view unassigned or own packaging tasks" ON "public"."packaging_tasks" FOR SELECT TO "authenticated" USING (("public"."has_any_active_role"() AND (("assigned_to" IS NULL) OR ("assigned_to" = "auth"."uid"()))));



CREATE POLICY "Owner or elevated can update maintenance records" ON "public"."maintenance_records" FOR UPDATE TO "authenticated" USING ((("performed_by" = "auth"."uid"()) OR ("approver_id" = "auth"."uid"()) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK ((("performed_by" = "auth"."uid"()) OR ("approver_id" = "auth"."uid"()) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Published templates viewable by everyone" ON "public"."tpm_notification_templates_published" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Role-based technical sheet versions visibility" ON "public"."technical_sheet_versions" FOR SELECT TO "authenticated" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'admin'::"public"."app_role") OR ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'operator'::"public"."app_role") AND (EXISTS ( SELECT 1
   FROM "public"."technical_sheets" "ts"
  WHERE (("ts"."id" = "technical_sheet_versions"."sheet_id") AND ("ts"."status" = 'published'::"public"."sheet_status")))))));



CREATE POLICY "Role-based technical sheets visibility" ON "public"."technical_sheets" FOR SELECT TO "authenticated" USING ((("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'operator'::"public"."app_role") AND ("status" = 'published'::"public"."sheet_status")) OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'admin'::"public"."app_role")));



CREATE POLICY "Service role only" ON "public"."login_lockouts" USING (false);



CREATE POLICY "Service role only access" ON "public"."bitrix24_oauth_states" USING (false) WITH CHECK (false);



CREATE POLICY "Service role only access" ON "public"."bitrix24_oauth_tokens" USING (false) WITH CHECK (false);



CREATE POLICY "Severity configs viewable by authenticated users" ON "public"."tpm_severity_configs" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Staff can update non-privileged roles" ON "public"."user_roles" FOR UPDATE TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role")) AND ("role" <> ALL (ARRAY['admin'::"public"."app_role", 'manager'::"public"."app_role"]))))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role")) AND ("role" <> ALL (ARRAY['admin'::"public"."app_role", 'manager'::"public"."app_role"])))));



CREATE POLICY "Staff can view all profiles" ON "public"."profiles" FOR SELECT TO "authenticated" USING ((("id" = "auth"."uid"()) OR "public"."is_staff"()));



CREATE POLICY "Staff can view all user_roles" ON "public"."user_roles" FOR SELECT TO "authenticated" USING ((("user_id" = "auth"."uid"()) OR "public"."is_staff"()));



CREATE POLICY "Staff can view job status audit" ON "public"."job_status_audit" FOR SELECT TO "authenticated" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Staff can view machine event audit" ON "public"."machine_event_audit" FOR SELECT TO "authenticated" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Staff manage all defects" ON "public"."packaging_defects" TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Staff manage all packaging tasks" ON "public"."packaging_tasks" TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Staff manage settings" ON "public"."packaging_settings" TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Technical sheet audit visible to active roles" ON "public"."technical_sheet_audit" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Technician or elevated can update tpm executions" ON "public"."tpm_executions" FOR UPDATE TO "authenticated" USING ((("technician_id" = "auth"."uid"()) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))) WITH CHECK ((("technician_id" = "auth"."uid"()) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Technicians can insert own tpm executions" ON "public"."tpm_executions" FOR INSERT TO "authenticated" WITH CHECK ((("technician_id" = "auth"."uid"()) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Templates editable by admins" ON "public"."tpm_notification_templates" USING (("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role")));



CREATE POLICY "Templates viewable by authenticated users" ON "public"."tpm_notification_templates" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "Users can create redemptions" ON "public"."reward_redemptions" FOR INSERT WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can create their own conversations" ON "public"."technical_conversations" FOR INSERT WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can create their own presets" ON "public"."dashboard_presets" FOR INSERT WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can create their own templates" ON "public"."report_templates" FOR INSERT WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can delete their own conversations" ON "public"."technical_conversations" FOR DELETE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can delete their own devices" ON "public"."user_devices" FOR DELETE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can delete their own notifications" ON "public"."push_notifications" FOR DELETE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can delete their own presets" ON "public"."dashboard_presets" FOR DELETE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can delete their own templates" ON "public"."report_templates" FOR DELETE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can insert error logs" ON "public"."error_logs" FOR INSERT WITH CHECK ((( SELECT "auth"."uid"() AS "uid") IS NOT NULL));



CREATE POLICY "Users can insert messages to their conversations" ON "public"."technical_messages" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."technical_conversations"
  WHERE (("technical_conversations"."id" = "technical_messages"."conversation_id") AND ("technical_conversations"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Users can insert own MFA settings" ON "public"."user_mfa_settings" FOR INSERT WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can insert own favorites" ON "public"."user_favorites" FOR INSERT WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can insert own log entries" ON "public"."geo_blocking_logs" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = "auth"."uid"()) OR ("user_id" IS NULL) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Users can insert own log entries" ON "public"."login_audit" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = "auth"."uid"()) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Users can insert own log entries" ON "public"."query_telemetry" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = "auth"."uid"()) OR ("user_id" IS NULL) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Users can insert own log entries" ON "public"."rate_limit_logs" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = "auth"."uid"()) OR ("user_id" IS NULL) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Users can insert own log entries" ON "public"."security_events" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = "auth"."uid"()) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Users can insert own log entries" ON "public"."tpm_notification_logs" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = "auth"."uid"()) OR ("user_id" IS NULL) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Users can insert own notifications" ON "public"."push_notifications" FOR INSERT TO "authenticated" WITH CHECK ((("user_id" = "auth"."uid"()) OR "app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "Users can insert own profile" ON "public"."profiles" FOR INSERT WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "id"));



CREATE POLICY "Users can insert their own dashboard layout" ON "public"."dashboard_layouts" FOR INSERT WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can insert their own scans" ON "public"."qr_scan_history" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "operator_id"));



CREATE POLICY "Users can insert their own settings" ON "public"."user_notification_settings" FOR INSERT WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can manage their own favorites" ON "public"."technical_sheet_favorites" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can manage their own subscriptions" ON "public"."push_subscriptions" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can update own MFA settings" ON "public"."user_mfa_settings" FOR UPDATE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can update own favorites" ON "public"."user_favorites" FOR UPDATE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can update own messages" ON "public"."chat_messages" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "sender_id"));



CREATE POLICY "Users can update own profile" ON "public"."profiles" FOR UPDATE USING ((( SELECT "auth"."uid"() AS "uid") = "id"));



CREATE POLICY "Users can update their own conversations" ON "public"."technical_conversations" FOR UPDATE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can update their own dashboard layout" ON "public"."dashboard_layouts" FOR UPDATE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can update their own notifications" ON "public"."push_notifications" FOR UPDATE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can update their own presets" ON "public"."dashboard_presets" FOR UPDATE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can update their own profile" ON "public"."profiles" FOR UPDATE USING ((( SELECT "auth"."uid"() AS "uid") = "id"));



CREATE POLICY "Users can update their own settings" ON "public"."user_notification_settings" FOR UPDATE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can update their own templates" ON "public"."report_templates" FOR UPDATE USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view messages from their conversations" ON "public"."technical_messages" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."technical_conversations"
  WHERE (("technical_conversations"."id" = "technical_messages"."conversation_id") AND ("technical_conversations"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Users can view own MFA settings" ON "public"."user_mfa_settings" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view own favorites" ON "public"."user_favorites" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view own login audit" ON "public"."login_audit" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view own profile" ON "public"."profiles" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "id"));



CREATE POLICY "Users can view their own alerts" ON "public"."new_device_alerts" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view their own conversations" ON "public"."technical_conversations" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view their own dashboard layout" ON "public"."dashboard_layouts" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view their own devices" ON "public"."user_devices" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view their own error logs" ON "public"."error_logs" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view their own layouts" ON "public"."dashboard_layouts" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view their own notifications" ON "public"."push_notifications" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view their own presets" ON "public"."dashboard_presets" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view their own roles" ON "public"."user_roles" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view their own settings" ON "public"."user_notification_settings" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view their own templates" ON "public"."report_templates" FOR SELECT USING (((( SELECT "auth"."uid"() AS "uid") = "user_id") OR ("is_public" = true)));



CREATE POLICY "Users can view their redemptions" ON "public"."reward_redemptions" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users view own profile or staff view all" ON "public"."profiles" FOR SELECT TO "authenticated" USING ((("id" = ( SELECT "auth"."uid"() AS "uid")) OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'manager'::"public"."app_role") OR "app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'admin'::"public"."app_role")));



CREATE POLICY "Versions can be inserted by coordinators" ON "public"."technical_sheet_versions" FOR INSERT WITH CHECK ("app_private"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'coordinator'::"public"."app_role"));



ALTER TABLE "public"."abc_activities" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."abc_activity_rates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."abc_cost_pools" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."abc_job_costs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."archived_jobs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."audit_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."backup_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."bitrix24_field_mappings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."bitrix24_oauth_states" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."bitrix24_oauth_tokens" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."bitrix24_sync_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."blocked_ips" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."business_config" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."chat_messages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "checklist_items_manage" ON "public"."packaging_checklist_items" TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role")));



CREATE POLICY "checklist_items_read" ON "public"."packaging_checklist_items" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



ALTER TABLE "public"."cron_health_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cron_p95_daily" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."csp_violation_reports" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."daily_summaries" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."dashboard_layouts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."dashboard_presets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."document_versions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."edge_health_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."efficiency_alert_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."energy_alerts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."energy_consumption" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."energy_targets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."error_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."feature_flags" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."gamification_rewards" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."geo_blocking_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."geo_blocking_rules" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."geo_blocking_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."inventory_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."inventory_movements" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ip_allowlist" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."job_status_audit" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."job_status_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."jobs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."kpi_alerts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."login_audit" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."login_lockouts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."lot_components" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."lot_movements" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."lot_quality_inspections" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."machine_downtime" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."machine_event_audit" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."machine_health_metrics" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."machine_predictions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."machines" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."maintenance_alerts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."maintenance_checklist_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."maintenance_checklists" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."maintenance_item_responses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."maintenance_records" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."maintenance_schedules" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."maintenance_types" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."materials" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."new_device_alerts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."operator_achievements" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."operator_goals" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."operator_machines" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."operator_rankings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."operator_skills" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."operator_status_audit" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."packaging_checklist_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."packaging_defects" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."packaging_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."packaging_sla_overrides" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "packaging_sla_overrides_delete_coord" ON "public"."packaging_sla_overrides" FOR DELETE TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role")));



CREATE POLICY "packaging_sla_overrides_insert_coord" ON "public"."packaging_sla_overrides" FOR INSERT TO "authenticated" WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role")));



CREATE POLICY "packaging_sla_overrides_select_authenticated" ON "public"."packaging_sla_overrides" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "packaging_sla_overrides_update_coord" ON "public"."packaging_sla_overrides" FOR UPDATE TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role")));



ALTER TABLE "public"."packaging_task_checklist" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."packaging_tasks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."password_reset_requests" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "pkg_task_checklist_read" ON "public"."packaging_task_checklist" FOR SELECT TO "authenticated" USING ("public"."has_any_active_role"());



CREATE POLICY "pkg_task_checklist_write" ON "public"."packaging_task_checklist" TO "authenticated" USING (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'operator'::"public"."app_role"))) WITH CHECK (("app_private"."has_role"("auth"."uid"(), 'coordinator'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'manager'::"public"."app_role") OR "app_private"."has_role"("auth"."uid"(), 'operator'::"public"."app_role")));



ALTER TABLE "public"."pre_production_checklists" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."prediction_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."product_categories" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."production_losses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."production_lots" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."push_notifications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."push_subscriptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."qr_scan_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."query_telemetry" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."rate_limit_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."rate_limit_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."report_templates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."reward_redemptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."rls_test_results" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."role_permissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."security_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."shift_checklist_templates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."shift_handover_checklist" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."shift_handovers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."shift_occurrences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."shift_pending_tasks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."shipments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."shipping_providers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."spc_alerts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."spc_capability_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."spc_control_parameters" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."spc_measurements" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."system_metrics" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."technical_conversations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."technical_documents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."technical_messages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."technical_sheet_audit" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."technical_sheet_audit_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."technical_sheet_favorites" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."technical_sheet_materials" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."technical_sheet_steps" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."technical_sheet_tips" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."technical_sheet_versions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."technical_sheets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."techniques" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."telemetry_traces" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tpm_execution_alerts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tpm_execution_audit_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tpm_execution_parts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tpm_execution_supplies" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tpm_executions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tpm_notification_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tpm_notification_queue" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tpm_notification_templates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tpm_notification_templates_published" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tpm_parameter_alerts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tpm_severity_configs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_devices" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_favorites" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_mfa_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_notification_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_roles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."webhook_logs" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "app_private" TO "authenticated";
GRANT USAGE ON SCHEMA "app_private" TO "service_role";



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "app_private"."has_role"("_user_id" "uuid", "_role" "public"."app_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "app_private"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "authenticated";
GRANT ALL ON FUNCTION "app_private"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "service_role";



REVOKE ALL ON FUNCTION "app_private"."runtime_config_get"("p_key" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."approve_maintenance_record"("p_record_id" "uuid", "p_approver_id" "uuid", "p_next_due" timestamp with time zone, "p_schedule_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."approve_maintenance_record"("p_record_id" "uuid", "p_approver_id" "uuid", "p_next_due" timestamp with time zone, "p_schedule_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."approve_maintenance_record"("p_record_id" "uuid", "p_approver_id" "uuid", "p_next_due" timestamp with time zone, "p_schedule_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."approve_maintenance_record"("p_record_id" "uuid", "p_approver_id" "uuid", "p_next_due" timestamp with time zone, "p_schedule_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."archive_finished_jobs"("p_older_than" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."archive_finished_jobs"("p_older_than" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."audit_job_changes"() TO "anon";
GRANT ALL ON FUNCTION "public"."audit_job_changes"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_job_changes"() TO "service_role";



GRANT ALL ON FUNCTION "public"."audit_job_status_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."audit_job_status_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_job_status_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."audit_log_immutable"() TO "anon";
GRANT ALL ON FUNCTION "public"."audit_log_immutable"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_log_immutable"() TO "service_role";



GRANT ALL ON FUNCTION "public"."audit_logistics_changes"() TO "anon";
GRANT ALL ON FUNCTION "public"."audit_logistics_changes"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_logistics_changes"() TO "service_role";



GRANT ALL ON FUNCTION "public"."audit_machine_changes"() TO "anon";
GRANT ALL ON FUNCTION "public"."audit_machine_changes"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_machine_changes"() TO "service_role";



GRANT ALL ON FUNCTION "public"."audit_profile_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."audit_profile_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_profile_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."audit_technical_sheet_changes"() TO "anon";
GRANT ALL ON FUNCTION "public"."audit_technical_sheet_changes"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_technical_sheet_changes"() TO "service_role";



GRANT ALL ON FUNCTION "public"."audit_tpm_execution_changes"() TO "anon";
GRANT ALL ON FUNCTION "public"."audit_tpm_execution_changes"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_tpm_execution_changes"() TO "service_role";



GRANT ALL ON FUNCTION "public"."audit_trigger_func"() TO "anon";
GRANT ALL ON FUNCTION "public"."audit_trigger_func"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_trigger_func"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."auto_reassign_stale_packaging_tasks"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."auto_reassign_stale_packaging_tasks"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."auto_reassign_stale_packaging_tasks"() TO "service_role";



GRANT ALL ON TABLE "public"."audit_log" TO "anon";
GRANT ALL ON TABLE "public"."audit_log" TO "authenticated";
GRANT ALL ON TABLE "public"."audit_log" TO "service_role";



GRANT ALL ON FUNCTION "public"."calculate_audit_hash"("rec" "public"."audit_log") TO "anon";
GRANT ALL ON FUNCTION "public"."calculate_audit_hash"("rec" "public"."audit_log") TO "authenticated";
GRANT ALL ON FUNCTION "public"."calculate_audit_hash"("rec" "public"."audit_log") TO "service_role";



GRANT ALL ON FUNCTION "public"."calculate_days_of_supply"() TO "anon";
GRANT ALL ON FUNCTION "public"."calculate_days_of_supply"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."calculate_days_of_supply"() TO "service_role";



GRANT ALL ON FUNCTION "public"."check_and_notify_kpi_alert"("p_machine_id" "uuid", "p_metric_name" "text", "p_metric_value" double precision, "p_threshold" double precision, "p_severity" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."check_and_notify_kpi_alert"("p_machine_id" "uuid", "p_metric_name" "text", "p_metric_value" double precision, "p_threshold" double precision, "p_severity" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_and_notify_kpi_alert"("p_machine_id" "uuid", "p_metric_name" "text", "p_metric_value" double precision, "p_threshold" double precision, "p_severity" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."check_job_overlap"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."check_job_overlap"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_job_overlap"() TO "service_role";



GRANT ALL ON FUNCTION "public"."check_tpm_schedules_notifications"() TO "anon";
GRANT ALL ON FUNCTION "public"."check_tpm_schedules_notifications"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_tpm_schedules_notifications"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."complete_maintenance_record"("payload" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."complete_maintenance_record"("payload" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."complete_maintenance_record"("payload" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."compute_audit_hash"("_entity_type" "text", "_entity_id" "text", "_action" "text", "_actor_id" "uuid", "_old_data" "jsonb", "_new_data" "jsonb", "_prev_hash" "text", "_created" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."compute_audit_hash"("_entity_type" "text", "_entity_id" "text", "_action" "text", "_actor_id" "uuid", "_old_data" "jsonb", "_new_data" "jsonb", "_prev_hash" "text", "_created" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."compute_audit_hash"("_entity_type" "text", "_entity_id" "text", "_action" "text", "_actor_id" "uuid", "_old_data" "jsonb", "_new_data" "jsonb", "_prev_hash" "text", "_created" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_operator"("_email" "text", "_password" "text", "_full_name" "text", "_phone" "text", "_role" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_operator"("_email" "text", "_password" "text", "_full_name" "text", "_phone" "text", "_role" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."create_technical_sheet_version"() TO "anon";
GRANT ALL ON FUNCTION "public"."create_technical_sheet_version"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_technical_sheet_version"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cron_expected_interval_minutes"("_schedule" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cron_expected_interval_minutes"("_schedule" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cron_expected_interval_minutes"("_schedule" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."enforce_packaging_checklist_before_ship"() TO "anon";
GRANT ALL ON FUNCTION "public"."enforce_packaging_checklist_before_ship"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."enforce_packaging_checklist_before_ship"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."exec_sql"("query" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."exec_sql"("query" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_cron_health"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_cron_health"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_cron_health"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_packaging_leaderboard"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_packaging_leaderboard"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_packaging_leaderboard"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_packaging_manifest"("p_task_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_packaging_manifest"("p_task_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_packaging_manifest"("p_task_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_system_status_summary"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_system_status_summary"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_system_status_summary"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_user_role"("_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_user_role"("_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_user_role"("_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_maintenance_correction_notification"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_maintenance_correction_notification"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_maintenance_correction_notification"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_parameter_alert_notification"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_parameter_alert_notification"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_parameter_alert_notification"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_tpm_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_tpm_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_tpm_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."has_any_active_role"() TO "anon";
GRANT ALL ON FUNCTION "public"."has_any_active_role"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."has_any_active_role"() TO "service_role";



GRANT ALL ON FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "anon";
GRANT ALL ON FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "authenticated";
GRANT ALL ON FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "service_role";



GRANT ALL ON FUNCTION "public"."increment_sheet_view_count"("sheet_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."increment_sheet_view_count"("sheet_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."increment_sheet_view_count"("sheet_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."increment_technical_sheet_version"() TO "anon";
GRANT ALL ON FUNCTION "public"."increment_technical_sheet_version"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."increment_technical_sheet_version"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."insert_csp_report_dedup"("p_document_uri" "text", "p_referrer" "text", "p_violated_directive" "text", "p_effective_directive" "text", "p_original_policy" "text", "p_blocked_uri" "text", "p_source_file" "text", "p_line_number" integer, "p_column_number" integer, "p_status_code" integer, "p_disposition" "text", "p_user_agent" "text", "p_raw" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."insert_csp_report_dedup"("p_document_uri" "text", "p_referrer" "text", "p_violated_directive" "text", "p_effective_directive" "text", "p_original_policy" "text", "p_blocked_uri" "text", "p_source_file" "text", "p_line_number" integer, "p_column_number" integer, "p_status_code" integer, "p_disposition" "text", "p_user_agent" "text", "p_raw" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_staff"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_staff"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_staff"() TO "service_role";



GRANT ALL ON FUNCTION "public"."log_job_status_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."log_job_status_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."log_job_status_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."log_role_changes"() TO "anon";
GRANT ALL ON FUNCTION "public"."log_role_changes"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."log_role_changes"() TO "service_role";



GRANT ALL ON FUNCTION "public"."log_security_violation"() TO "anon";
GRANT ALL ON FUNCTION "public"."log_security_violation"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."log_security_violation"() TO "service_role";



GRANT ALL ON FUNCTION "public"."log_technical_sheet_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."log_technical_sheet_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."log_technical_sheet_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."notify_loss_risk"() TO "anon";
GRANT ALL ON FUNCTION "public"."notify_loss_risk"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."notify_loss_risk"() TO "service_role";



GRANT ALL ON FUNCTION "public"."notify_packaging_defect_critical"() TO "anon";
GRANT ALL ON FUNCTION "public"."notify_packaging_defect_critical"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."notify_packaging_defect_critical"() TO "service_role";



GRANT ALL ON FUNCTION "public"."notify_packaging_task_created"() TO "anon";
GRANT ALL ON FUNCTION "public"."notify_packaging_task_created"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."notify_packaging_task_created"() TO "service_role";



GRANT ALL ON FUNCTION "public"."notify_tpm_email"() TO "anon";
GRANT ALL ON FUNCTION "public"."notify_tpm_email"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."notify_tpm_email"() TO "service_role";



GRANT ALL ON FUNCTION "public"."on_job_cancelled_hold_packaging"() TO "anon";
GRANT ALL ON FUNCTION "public"."on_job_cancelled_hold_packaging"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."on_job_cancelled_hold_packaging"() TO "service_role";



GRANT ALL ON FUNCTION "public"."on_job_finished_create_packaging_task"() TO "anon";
GRANT ALL ON FUNCTION "public"."on_job_finished_create_packaging_task"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."on_job_finished_create_packaging_task"() TO "service_role";



GRANT ALL ON FUNCTION "public"."on_packaging_defect_create_rework_job"() TO "anon";
GRANT ALL ON FUNCTION "public"."on_packaging_defect_create_rework_job"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."on_packaging_defect_create_rework_job"() TO "service_role";



GRANT ALL ON FUNCTION "public"."on_packaging_ready_create_shipment"() TO "anon";
GRANT ALL ON FUNCTION "public"."on_packaging_ready_create_shipment"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."on_packaging_ready_create_shipment"() TO "service_role";



GRANT ALL ON FUNCTION "public"."packaging_task_sla_status"("_created_at" timestamp with time zone, "_started_at" timestamp with time zone, "_status" "text", "_sla_triage" numeric, "_sla_packaging" numeric, "_sla_total" numeric, "_warn_pct" numeric) TO "anon";
GRANT ALL ON FUNCTION "public"."packaging_task_sla_status"("_created_at" timestamp with time zone, "_started_at" timestamp with time zone, "_status" "text", "_sla_triage" numeric, "_sla_packaging" numeric, "_sla_total" numeric, "_warn_pct" numeric) TO "authenticated";
GRANT ALL ON FUNCTION "public"."packaging_task_sla_status"("_created_at" timestamp with time zone, "_started_at" timestamp with time zone, "_status" "text", "_sla_triage" numeric, "_sla_packaging" numeric, "_sla_total" numeric, "_warn_pct" numeric) TO "service_role";



GRANT ALL ON FUNCTION "public"."process_audit_log_hashing"() TO "anon";
GRANT ALL ON FUNCTION "public"."process_audit_log_hashing"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."process_audit_log_hashing"() TO "service_role";



GRANT ALL ON FUNCTION "public"."process_tpm_notifications_cron"() TO "anon";
GRANT ALL ON FUNCTION "public"."process_tpm_notifications_cron"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."process_tpm_notifications_cron"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."purge_old_logs"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."purge_old_logs"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."rate_limit_check_and_record"("p_endpoint" "text", "p_user_id" "uuid", "p_user_email" "text", "p_ip" "inet", "p_max" integer, "p_window_seconds" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."rate_limit_check_and_record"("p_endpoint" "text", "p_user_id" "uuid", "p_user_email" "text", "p_ip" "inet", "p_max" integer, "p_window_seconds" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."rate_limit_check_and_record_pair"("p_per_ip_endpoint" "text", "p_ip" "inet", "p_per_ip_max" integer, "p_global_endpoint" "text", "p_global_max" integer, "p_window_seconds" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."rate_limit_check_and_record_pair"("p_per_ip_endpoint" "text", "p_ip" "inet", "p_per_ip_max" integer, "p_global_endpoint" "text", "p_global_max" integer, "p_window_seconds" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."refresh_operator_rankings"("p_type" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."refresh_operator_rankings"("p_type" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."refresh_operator_rankings"("p_type" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."rollback_inventory_stock"() TO "anon";
GRANT ALL ON FUNCTION "public"."rollback_inventory_stock"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."rollback_inventory_stock"() TO "service_role";



GRANT ALL ON FUNCTION "public"."rollup_cron_p95_daily"("_days" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."rollup_cron_p95_daily"("_days" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."rollup_cron_p95_daily"("_days" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."save_tpm_checklist_snapshot"() TO "anon";
GRANT ALL ON FUNCTION "public"."save_tpm_checklist_snapshot"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."save_tpm_checklist_snapshot"() TO "service_role";



GRANT ALL ON FUNCTION "public"."snapshot_cron_health"() TO "anon";
GRANT ALL ON FUNCTION "public"."snapshot_cron_health"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."snapshot_cron_health"() TO "service_role";



GRANT ALL ON FUNCTION "public"."trigger_auto_promotion"() TO "anon";
GRANT ALL ON FUNCTION "public"."trigger_auto_promotion"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trigger_auto_promotion"() TO "service_role";



GRANT ALL ON FUNCTION "public"."trigger_send_tpm_email"() TO "anon";
GRANT ALL ON FUNCTION "public"."trigger_send_tpm_email"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trigger_send_tpm_email"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_inventory_stock"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_inventory_stock"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_inventory_stock"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";



GRANT ALL ON FUNCTION "public"."validate_inventory_stock"() TO "anon";
GRANT ALL ON FUNCTION "public"."validate_inventory_stock"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."validate_inventory_stock"() TO "service_role";



GRANT ALL ON FUNCTION "public"."validate_job_cancel_reason"() TO "anon";
GRANT ALL ON FUNCTION "public"."validate_job_cancel_reason"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."validate_job_cancel_reason"() TO "service_role";



GRANT ALL ON FUNCTION "public"."validate_job_rework_depth"() TO "anon";
GRANT ALL ON FUNCTION "public"."validate_job_rework_depth"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."validate_job_rework_depth"() TO "service_role";



GRANT ALL ON FUNCTION "public"."validate_packaging_loss_reason"() TO "anon";
GRANT ALL ON FUNCTION "public"."validate_packaging_loss_reason"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."validate_packaging_loss_reason"() TO "service_role";



GRANT ALL ON FUNCTION "public"."validate_stock_before_movement"() TO "anon";
GRANT ALL ON FUNCTION "public"."validate_stock_before_movement"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."validate_stock_before_movement"() TO "service_role";



GRANT ALL ON FUNCTION "public"."verify_audit_chain"() TO "anon";
GRANT ALL ON FUNCTION "public"."verify_audit_chain"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."verify_audit_chain"() TO "service_role";



GRANT ALL ON FUNCTION "public"."verify_audit_chain"("_limit" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."verify_audit_chain"("_limit" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."verify_audit_chain"("_limit" integer) TO "service_role";



GRANT ALL ON TABLE "public"."abc_activities" TO "anon";
GRANT ALL ON TABLE "public"."abc_activities" TO "authenticated";
GRANT ALL ON TABLE "public"."abc_activities" TO "service_role";



GRANT ALL ON TABLE "public"."abc_activity_rates" TO "anon";
GRANT ALL ON TABLE "public"."abc_activity_rates" TO "authenticated";
GRANT ALL ON TABLE "public"."abc_activity_rates" TO "service_role";



GRANT ALL ON TABLE "public"."abc_cost_pools" TO "anon";
GRANT ALL ON TABLE "public"."abc_cost_pools" TO "authenticated";
GRANT ALL ON TABLE "public"."abc_cost_pools" TO "service_role";



GRANT ALL ON TABLE "public"."abc_job_costs" TO "anon";
GRANT ALL ON TABLE "public"."abc_job_costs" TO "authenticated";
GRANT ALL ON TABLE "public"."abc_job_costs" TO "service_role";



GRANT ALL ON TABLE "public"."archived_jobs" TO "anon";
GRANT ALL ON TABLE "public"."archived_jobs" TO "authenticated";
GRANT ALL ON TABLE "public"."archived_jobs" TO "service_role";



GRANT ALL ON TABLE "public"."backup_logs" TO "anon";
GRANT ALL ON TABLE "public"."backup_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."backup_logs" TO "service_role";



GRANT ALL ON TABLE "public"."bitrix24_field_mappings" TO "anon";
GRANT ALL ON TABLE "public"."bitrix24_field_mappings" TO "authenticated";
GRANT ALL ON TABLE "public"."bitrix24_field_mappings" TO "service_role";



GRANT ALL ON TABLE "public"."bitrix24_oauth_states" TO "anon";
GRANT ALL ON TABLE "public"."bitrix24_oauth_states" TO "authenticated";
GRANT ALL ON TABLE "public"."bitrix24_oauth_states" TO "service_role";



GRANT ALL ON TABLE "public"."bitrix24_oauth_tokens" TO "anon";
GRANT ALL ON TABLE "public"."bitrix24_oauth_tokens" TO "authenticated";
GRANT ALL ON TABLE "public"."bitrix24_oauth_tokens" TO "service_role";



GRANT ALL ON TABLE "public"."bitrix24_sync_history" TO "anon";
GRANT ALL ON TABLE "public"."bitrix24_sync_history" TO "authenticated";
GRANT ALL ON TABLE "public"."bitrix24_sync_history" TO "service_role";



GRANT ALL ON TABLE "public"."blocked_ips" TO "anon";
GRANT ALL ON TABLE "public"."blocked_ips" TO "authenticated";
GRANT ALL ON TABLE "public"."blocked_ips" TO "service_role";



GRANT ALL ON TABLE "public"."business_config" TO "anon";
GRANT ALL ON TABLE "public"."business_config" TO "authenticated";
GRANT ALL ON TABLE "public"."business_config" TO "service_role";



GRANT ALL ON TABLE "public"."chat_messages" TO "anon";
GRANT ALL ON TABLE "public"."chat_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."chat_messages" TO "service_role";



GRANT ALL ON TABLE "public"."cron_health_history" TO "anon";
GRANT ALL ON TABLE "public"."cron_health_history" TO "authenticated";
GRANT ALL ON TABLE "public"."cron_health_history" TO "service_role";



GRANT ALL ON TABLE "public"."cron_p95_daily" TO "anon";
GRANT ALL ON TABLE "public"."cron_p95_daily" TO "authenticated";
GRANT ALL ON TABLE "public"."cron_p95_daily" TO "service_role";



GRANT ALL ON TABLE "public"."csp_violation_reports" TO "anon";
GRANT ALL ON TABLE "public"."csp_violation_reports" TO "authenticated";
GRANT ALL ON TABLE "public"."csp_violation_reports" TO "service_role";



GRANT ALL ON TABLE "public"."daily_summaries" TO "anon";
GRANT ALL ON TABLE "public"."daily_summaries" TO "authenticated";
GRANT ALL ON TABLE "public"."daily_summaries" TO "service_role";



GRANT ALL ON TABLE "public"."dashboard_layouts" TO "anon";
GRANT ALL ON TABLE "public"."dashboard_layouts" TO "authenticated";
GRANT ALL ON TABLE "public"."dashboard_layouts" TO "service_role";



GRANT ALL ON TABLE "public"."dashboard_presets" TO "anon";
GRANT ALL ON TABLE "public"."dashboard_presets" TO "authenticated";
GRANT ALL ON TABLE "public"."dashboard_presets" TO "service_role";



GRANT ALL ON TABLE "public"."document_versions" TO "anon";
GRANT ALL ON TABLE "public"."document_versions" TO "authenticated";
GRANT ALL ON TABLE "public"."document_versions" TO "service_role";



GRANT ALL ON TABLE "public"."edge_health_history" TO "anon";
GRANT ALL ON TABLE "public"."edge_health_history" TO "authenticated";
GRANT ALL ON TABLE "public"."edge_health_history" TO "service_role";



GRANT ALL ON TABLE "public"."efficiency_alert_history" TO "anon";
GRANT ALL ON TABLE "public"."efficiency_alert_history" TO "authenticated";
GRANT ALL ON TABLE "public"."efficiency_alert_history" TO "service_role";



GRANT ALL ON TABLE "public"."energy_alerts" TO "anon";
GRANT ALL ON TABLE "public"."energy_alerts" TO "authenticated";
GRANT ALL ON TABLE "public"."energy_alerts" TO "service_role";



GRANT ALL ON TABLE "public"."energy_consumption" TO "anon";
GRANT ALL ON TABLE "public"."energy_consumption" TO "authenticated";
GRANT ALL ON TABLE "public"."energy_consumption" TO "service_role";



GRANT ALL ON TABLE "public"."energy_targets" TO "anon";
GRANT ALL ON TABLE "public"."energy_targets" TO "authenticated";
GRANT ALL ON TABLE "public"."energy_targets" TO "service_role";



GRANT ALL ON TABLE "public"."error_logs" TO "anon";
GRANT ALL ON TABLE "public"."error_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."error_logs" TO "service_role";



GRANT ALL ON TABLE "public"."feature_flags" TO "anon";
GRANT ALL ON TABLE "public"."feature_flags" TO "authenticated";
GRANT ALL ON TABLE "public"."feature_flags" TO "service_role";



GRANT ALL ON TABLE "public"."gamification_rewards" TO "anon";
GRANT ALL ON TABLE "public"."gamification_rewards" TO "authenticated";
GRANT ALL ON TABLE "public"."gamification_rewards" TO "service_role";



GRANT ALL ON TABLE "public"."geo_blocking_logs" TO "anon";
GRANT ALL ON TABLE "public"."geo_blocking_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."geo_blocking_logs" TO "service_role";



GRANT ALL ON TABLE "public"."geo_blocking_rules" TO "anon";
GRANT ALL ON TABLE "public"."geo_blocking_rules" TO "authenticated";
GRANT ALL ON TABLE "public"."geo_blocking_rules" TO "service_role";



GRANT ALL ON TABLE "public"."geo_blocking_settings" TO "anon";
GRANT ALL ON TABLE "public"."geo_blocking_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."geo_blocking_settings" TO "service_role";



GRANT ALL ON TABLE "public"."inventory_items" TO "anon";
GRANT ALL ON TABLE "public"."inventory_items" TO "authenticated";
GRANT ALL ON TABLE "public"."inventory_items" TO "service_role";



GRANT ALL ON TABLE "public"."inventory_movements" TO "anon";
GRANT ALL ON TABLE "public"."inventory_movements" TO "authenticated";
GRANT ALL ON TABLE "public"."inventory_movements" TO "service_role";



GRANT ALL ON TABLE "public"."ip_allowlist" TO "anon";
GRANT ALL ON TABLE "public"."ip_allowlist" TO "authenticated";
GRANT ALL ON TABLE "public"."ip_allowlist" TO "service_role";



GRANT ALL ON TABLE "public"."job_status_audit" TO "anon";
GRANT ALL ON TABLE "public"."job_status_audit" TO "authenticated";
GRANT ALL ON TABLE "public"."job_status_audit" TO "service_role";



GRANT ALL ON TABLE "public"."job_status_history" TO "anon";
GRANT ALL ON TABLE "public"."job_status_history" TO "authenticated";
GRANT ALL ON TABLE "public"."job_status_history" TO "service_role";



GRANT ALL ON TABLE "public"."jobs" TO "anon";
GRANT ALL ON TABLE "public"."jobs" TO "authenticated";
GRANT ALL ON TABLE "public"."jobs" TO "service_role";



GRANT ALL ON TABLE "public"."kpi_alerts" TO "anon";
GRANT ALL ON TABLE "public"."kpi_alerts" TO "authenticated";
GRANT ALL ON TABLE "public"."kpi_alerts" TO "service_role";



GRANT ALL ON TABLE "public"."login_audit" TO "anon";
GRANT ALL ON TABLE "public"."login_audit" TO "authenticated";
GRANT ALL ON TABLE "public"."login_audit" TO "service_role";



GRANT ALL ON TABLE "public"."login_lockouts" TO "anon";
GRANT ALL ON TABLE "public"."login_lockouts" TO "authenticated";
GRANT ALL ON TABLE "public"."login_lockouts" TO "service_role";



GRANT ALL ON TABLE "public"."lot_components" TO "anon";
GRANT ALL ON TABLE "public"."lot_components" TO "authenticated";
GRANT ALL ON TABLE "public"."lot_components" TO "service_role";



GRANT ALL ON TABLE "public"."lot_movements" TO "anon";
GRANT ALL ON TABLE "public"."lot_movements" TO "authenticated";
GRANT ALL ON TABLE "public"."lot_movements" TO "service_role";



GRANT ALL ON TABLE "public"."lot_quality_inspections" TO "anon";
GRANT ALL ON TABLE "public"."lot_quality_inspections" TO "authenticated";
GRANT ALL ON TABLE "public"."lot_quality_inspections" TO "service_role";



GRANT ALL ON TABLE "public"."machine_downtime" TO "anon";
GRANT ALL ON TABLE "public"."machine_downtime" TO "authenticated";
GRANT ALL ON TABLE "public"."machine_downtime" TO "service_role";



GRANT ALL ON TABLE "public"."machine_event_audit" TO "anon";
GRANT ALL ON TABLE "public"."machine_event_audit" TO "authenticated";
GRANT ALL ON TABLE "public"."machine_event_audit" TO "service_role";



GRANT ALL ON TABLE "public"."machine_health_metrics" TO "anon";
GRANT ALL ON TABLE "public"."machine_health_metrics" TO "authenticated";
GRANT ALL ON TABLE "public"."machine_health_metrics" TO "service_role";



GRANT ALL ON TABLE "public"."machine_predictions" TO "anon";
GRANT ALL ON TABLE "public"."machine_predictions" TO "authenticated";
GRANT ALL ON TABLE "public"."machine_predictions" TO "service_role";



GRANT ALL ON TABLE "public"."machines" TO "anon";
GRANT ALL ON TABLE "public"."machines" TO "authenticated";
GRANT ALL ON TABLE "public"."machines" TO "service_role";



GRANT ALL ON TABLE "public"."maintenance_alerts" TO "anon";
GRANT ALL ON TABLE "public"."maintenance_alerts" TO "authenticated";
GRANT ALL ON TABLE "public"."maintenance_alerts" TO "service_role";



GRANT ALL ON TABLE "public"."maintenance_checklist_items" TO "anon";
GRANT ALL ON TABLE "public"."maintenance_checklist_items" TO "authenticated";
GRANT ALL ON TABLE "public"."maintenance_checklist_items" TO "service_role";



GRANT ALL ON TABLE "public"."maintenance_checklists" TO "anon";
GRANT ALL ON TABLE "public"."maintenance_checklists" TO "authenticated";
GRANT ALL ON TABLE "public"."maintenance_checklists" TO "service_role";



GRANT ALL ON TABLE "public"."maintenance_item_responses" TO "anon";
GRANT ALL ON TABLE "public"."maintenance_item_responses" TO "authenticated";
GRANT ALL ON TABLE "public"."maintenance_item_responses" TO "service_role";



GRANT ALL ON TABLE "public"."maintenance_records" TO "anon";
GRANT ALL ON TABLE "public"."maintenance_records" TO "authenticated";
GRANT ALL ON TABLE "public"."maintenance_records" TO "service_role";



GRANT ALL ON TABLE "public"."maintenance_schedules" TO "anon";
GRANT ALL ON TABLE "public"."maintenance_schedules" TO "authenticated";
GRANT ALL ON TABLE "public"."maintenance_schedules" TO "service_role";



GRANT ALL ON TABLE "public"."maintenance_types" TO "anon";
GRANT ALL ON TABLE "public"."maintenance_types" TO "authenticated";
GRANT ALL ON TABLE "public"."maintenance_types" TO "service_role";



GRANT ALL ON TABLE "public"."materials" TO "anon";
GRANT ALL ON TABLE "public"."materials" TO "authenticated";
GRANT ALL ON TABLE "public"."materials" TO "service_role";



GRANT ALL ON TABLE "public"."new_device_alerts" TO "anon";
GRANT ALL ON TABLE "public"."new_device_alerts" TO "authenticated";
GRANT ALL ON TABLE "public"."new_device_alerts" TO "service_role";



GRANT ALL ON TABLE "public"."operator_achievements" TO "anon";
GRANT ALL ON TABLE "public"."operator_achievements" TO "authenticated";
GRANT ALL ON TABLE "public"."operator_achievements" TO "service_role";



GRANT ALL ON TABLE "public"."operator_goals" TO "anon";
GRANT ALL ON TABLE "public"."operator_goals" TO "authenticated";
GRANT ALL ON TABLE "public"."operator_goals" TO "service_role";



GRANT ALL ON TABLE "public"."operator_machines" TO "anon";
GRANT ALL ON TABLE "public"."operator_machines" TO "authenticated";
GRANT ALL ON TABLE "public"."operator_machines" TO "service_role";



GRANT ALL ON TABLE "public"."operator_rankings" TO "anon";
GRANT ALL ON TABLE "public"."operator_rankings" TO "authenticated";
GRANT ALL ON TABLE "public"."operator_rankings" TO "service_role";



GRANT ALL ON TABLE "public"."operator_skills" TO "anon";
GRANT ALL ON TABLE "public"."operator_skills" TO "authenticated";
GRANT ALL ON TABLE "public"."operator_skills" TO "service_role";



GRANT ALL ON TABLE "public"."operator_status_audit" TO "anon";
GRANT ALL ON TABLE "public"."operator_status_audit" TO "authenticated";
GRANT ALL ON TABLE "public"."operator_status_audit" TO "service_role";



GRANT ALL ON TABLE "public"."packaging_checklist_items" TO "anon";
GRANT ALL ON TABLE "public"."packaging_checklist_items" TO "authenticated";
GRANT ALL ON TABLE "public"."packaging_checklist_items" TO "service_role";



GRANT ALL ON TABLE "public"."packaging_defects" TO "anon";
GRANT ALL ON TABLE "public"."packaging_defects" TO "authenticated";
GRANT ALL ON TABLE "public"."packaging_defects" TO "service_role";



GRANT ALL ON TABLE "public"."packaging_settings" TO "anon";
GRANT ALL ON TABLE "public"."packaging_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."packaging_settings" TO "service_role";



GRANT ALL ON TABLE "public"."packaging_sla_overrides" TO "anon";
GRANT ALL ON TABLE "public"."packaging_sla_overrides" TO "authenticated";
GRANT ALL ON TABLE "public"."packaging_sla_overrides" TO "service_role";



GRANT ALL ON TABLE "public"."packaging_task_checklist" TO "anon";
GRANT ALL ON TABLE "public"."packaging_task_checklist" TO "authenticated";
GRANT ALL ON TABLE "public"."packaging_task_checklist" TO "service_role";



GRANT ALL ON TABLE "public"."packaging_tasks" TO "anon";
GRANT ALL ON TABLE "public"."packaging_tasks" TO "authenticated";
GRANT ALL ON TABLE "public"."packaging_tasks" TO "service_role";



GRANT ALL ON TABLE "public"."password_reset_requests" TO "anon";
GRANT ALL ON TABLE "public"."password_reset_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."password_reset_requests" TO "service_role";



GRANT ALL ON TABLE "public"."pre_production_checklists" TO "anon";
GRANT ALL ON TABLE "public"."pre_production_checklists" TO "authenticated";
GRANT ALL ON TABLE "public"."pre_production_checklists" TO "service_role";



GRANT ALL ON TABLE "public"."prediction_history" TO "anon";
GRANT ALL ON TABLE "public"."prediction_history" TO "authenticated";
GRANT ALL ON TABLE "public"."prediction_history" TO "service_role";



GRANT ALL ON TABLE "public"."product_categories" TO "anon";
GRANT ALL ON TABLE "public"."product_categories" TO "authenticated";
GRANT ALL ON TABLE "public"."product_categories" TO "service_role";



GRANT ALL ON TABLE "public"."production_losses" TO "anon";
GRANT ALL ON TABLE "public"."production_losses" TO "authenticated";
GRANT ALL ON TABLE "public"."production_losses" TO "service_role";



GRANT ALL ON TABLE "public"."production_lots" TO "anon";
GRANT ALL ON TABLE "public"."production_lots" TO "authenticated";
GRANT ALL ON TABLE "public"."production_lots" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."push_notifications" TO "anon";
GRANT ALL ON TABLE "public"."push_notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."push_notifications" TO "service_role";



GRANT ALL ON TABLE "public"."push_subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."push_subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."push_subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."qr_scan_history" TO "anon";
GRANT ALL ON TABLE "public"."qr_scan_history" TO "authenticated";
GRANT ALL ON TABLE "public"."qr_scan_history" TO "service_role";



GRANT ALL ON TABLE "public"."query_telemetry" TO "anon";
GRANT ALL ON TABLE "public"."query_telemetry" TO "authenticated";
GRANT ALL ON TABLE "public"."query_telemetry" TO "service_role";



GRANT ALL ON TABLE "public"."rate_limit_logs" TO "anon";
GRANT ALL ON TABLE "public"."rate_limit_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."rate_limit_logs" TO "service_role";



GRANT ALL ON TABLE "public"."rate_limit_settings" TO "anon";
GRANT ALL ON TABLE "public"."rate_limit_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."rate_limit_settings" TO "service_role";



GRANT ALL ON TABLE "public"."report_templates" TO "anon";
GRANT ALL ON TABLE "public"."report_templates" TO "authenticated";
GRANT ALL ON TABLE "public"."report_templates" TO "service_role";



GRANT ALL ON TABLE "public"."reward_redemptions" TO "anon";
GRANT ALL ON TABLE "public"."reward_redemptions" TO "authenticated";
GRANT ALL ON TABLE "public"."reward_redemptions" TO "service_role";



GRANT ALL ON TABLE "public"."rls_test_results" TO "anon";
GRANT ALL ON TABLE "public"."rls_test_results" TO "authenticated";
GRANT ALL ON TABLE "public"."rls_test_results" TO "service_role";



GRANT ALL ON TABLE "public"."role_permissions" TO "anon";
GRANT ALL ON TABLE "public"."role_permissions" TO "authenticated";
GRANT ALL ON TABLE "public"."role_permissions" TO "service_role";



GRANT ALL ON TABLE "public"."security_events" TO "anon";
GRANT ALL ON TABLE "public"."security_events" TO "authenticated";
GRANT ALL ON TABLE "public"."security_events" TO "service_role";



GRANT ALL ON TABLE "public"."shift_checklist_templates" TO "anon";
GRANT ALL ON TABLE "public"."shift_checklist_templates" TO "authenticated";
GRANT ALL ON TABLE "public"."shift_checklist_templates" TO "service_role";



GRANT ALL ON TABLE "public"."shift_handover_checklist" TO "anon";
GRANT ALL ON TABLE "public"."shift_handover_checklist" TO "authenticated";
GRANT ALL ON TABLE "public"."shift_handover_checklist" TO "service_role";



GRANT ALL ON TABLE "public"."shift_handovers" TO "anon";
GRANT ALL ON TABLE "public"."shift_handovers" TO "authenticated";
GRANT ALL ON TABLE "public"."shift_handovers" TO "service_role";



GRANT ALL ON TABLE "public"."shift_occurrences" TO "anon";
GRANT ALL ON TABLE "public"."shift_occurrences" TO "authenticated";
GRANT ALL ON TABLE "public"."shift_occurrences" TO "service_role";



GRANT ALL ON TABLE "public"."shift_pending_tasks" TO "anon";
GRANT ALL ON TABLE "public"."shift_pending_tasks" TO "authenticated";
GRANT ALL ON TABLE "public"."shift_pending_tasks" TO "service_role";



GRANT ALL ON TABLE "public"."shipments" TO "anon";
GRANT ALL ON TABLE "public"."shipments" TO "authenticated";
GRANT ALL ON TABLE "public"."shipments" TO "service_role";



GRANT ALL ON TABLE "public"."shipping_providers" TO "anon";
GRANT ALL ON TABLE "public"."shipping_providers" TO "authenticated";
GRANT ALL ON TABLE "public"."shipping_providers" TO "service_role";



GRANT ALL ON TABLE "public"."spc_alerts" TO "anon";
GRANT ALL ON TABLE "public"."spc_alerts" TO "authenticated";
GRANT ALL ON TABLE "public"."spc_alerts" TO "service_role";



GRANT ALL ON TABLE "public"."spc_capability_history" TO "anon";
GRANT ALL ON TABLE "public"."spc_capability_history" TO "authenticated";
GRANT ALL ON TABLE "public"."spc_capability_history" TO "service_role";



GRANT ALL ON TABLE "public"."spc_control_parameters" TO "anon";
GRANT ALL ON TABLE "public"."spc_control_parameters" TO "authenticated";
GRANT ALL ON TABLE "public"."spc_control_parameters" TO "service_role";



GRANT ALL ON TABLE "public"."spc_measurements" TO "anon";
GRANT ALL ON TABLE "public"."spc_measurements" TO "authenticated";
GRANT ALL ON TABLE "public"."spc_measurements" TO "service_role";



GRANT ALL ON TABLE "public"."system_metrics" TO "anon";
GRANT ALL ON TABLE "public"."system_metrics" TO "authenticated";
GRANT ALL ON TABLE "public"."system_metrics" TO "service_role";



GRANT ALL ON TABLE "public"."technical_conversations" TO "anon";
GRANT ALL ON TABLE "public"."technical_conversations" TO "authenticated";
GRANT ALL ON TABLE "public"."technical_conversations" TO "service_role";



GRANT ALL ON TABLE "public"."technical_documents" TO "anon";
GRANT ALL ON TABLE "public"."technical_documents" TO "authenticated";
GRANT ALL ON TABLE "public"."technical_documents" TO "service_role";



GRANT ALL ON TABLE "public"."technical_messages" TO "anon";
GRANT ALL ON TABLE "public"."technical_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."technical_messages" TO "service_role";



GRANT ALL ON TABLE "public"."technical_sheet_audit" TO "anon";
GRANT ALL ON TABLE "public"."technical_sheet_audit" TO "authenticated";
GRANT ALL ON TABLE "public"."technical_sheet_audit" TO "service_role";



GRANT ALL ON TABLE "public"."technical_sheet_audit_logs" TO "anon";
GRANT ALL ON TABLE "public"."technical_sheet_audit_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."technical_sheet_audit_logs" TO "service_role";



GRANT ALL ON TABLE "public"."technical_sheet_favorites" TO "anon";
GRANT ALL ON TABLE "public"."technical_sheet_favorites" TO "authenticated";
GRANT ALL ON TABLE "public"."technical_sheet_favorites" TO "service_role";



GRANT ALL ON TABLE "public"."technical_sheet_materials" TO "anon";
GRANT ALL ON TABLE "public"."technical_sheet_materials" TO "authenticated";
GRANT ALL ON TABLE "public"."technical_sheet_materials" TO "service_role";



GRANT ALL ON TABLE "public"."technical_sheet_steps" TO "anon";
GRANT ALL ON TABLE "public"."technical_sheet_steps" TO "authenticated";
GRANT ALL ON TABLE "public"."technical_sheet_steps" TO "service_role";



GRANT ALL ON TABLE "public"."technical_sheet_tips" TO "anon";
GRANT ALL ON TABLE "public"."technical_sheet_tips" TO "authenticated";
GRANT ALL ON TABLE "public"."technical_sheet_tips" TO "service_role";



GRANT ALL ON TABLE "public"."technical_sheet_versions" TO "anon";
GRANT ALL ON TABLE "public"."technical_sheet_versions" TO "authenticated";
GRANT ALL ON TABLE "public"."technical_sheet_versions" TO "service_role";



GRANT ALL ON TABLE "public"."technical_sheets" TO "anon";
GRANT ALL ON TABLE "public"."technical_sheets" TO "authenticated";
GRANT ALL ON TABLE "public"."technical_sheets" TO "service_role";



GRANT ALL ON TABLE "public"."techniques" TO "anon";
GRANT ALL ON TABLE "public"."techniques" TO "authenticated";
GRANT ALL ON TABLE "public"."techniques" TO "service_role";



GRANT ALL ON TABLE "public"."telemetry_traces" TO "anon";
GRANT ALL ON TABLE "public"."telemetry_traces" TO "authenticated";
GRANT ALL ON TABLE "public"."telemetry_traces" TO "service_role";



GRANT ALL ON TABLE "public"."tpm_execution_alerts" TO "anon";
GRANT ALL ON TABLE "public"."tpm_execution_alerts" TO "authenticated";
GRANT ALL ON TABLE "public"."tpm_execution_alerts" TO "service_role";



GRANT ALL ON TABLE "public"."tpm_execution_audit_logs" TO "anon";
GRANT ALL ON TABLE "public"."tpm_execution_audit_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."tpm_execution_audit_logs" TO "service_role";



GRANT ALL ON TABLE "public"."tpm_execution_parts" TO "anon";
GRANT ALL ON TABLE "public"."tpm_execution_parts" TO "authenticated";
GRANT ALL ON TABLE "public"."tpm_execution_parts" TO "service_role";



GRANT ALL ON TABLE "public"."tpm_execution_supplies" TO "anon";
GRANT ALL ON TABLE "public"."tpm_execution_supplies" TO "authenticated";
GRANT ALL ON TABLE "public"."tpm_execution_supplies" TO "service_role";



GRANT ALL ON TABLE "public"."tpm_executions" TO "anon";
GRANT ALL ON TABLE "public"."tpm_executions" TO "authenticated";
GRANT ALL ON TABLE "public"."tpm_executions" TO "service_role";



GRANT ALL ON TABLE "public"."tpm_notification_logs" TO "anon";
GRANT ALL ON TABLE "public"."tpm_notification_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."tpm_notification_logs" TO "service_role";



GRANT ALL ON TABLE "public"."tpm_notification_queue" TO "anon";
GRANT ALL ON TABLE "public"."tpm_notification_queue" TO "authenticated";
GRANT ALL ON TABLE "public"."tpm_notification_queue" TO "service_role";



GRANT ALL ON TABLE "public"."tpm_notification_templates" TO "anon";
GRANT ALL ON TABLE "public"."tpm_notification_templates" TO "authenticated";
GRANT ALL ON TABLE "public"."tpm_notification_templates" TO "service_role";



GRANT ALL ON TABLE "public"."tpm_notification_templates_published" TO "anon";
GRANT ALL ON TABLE "public"."tpm_notification_templates_published" TO "authenticated";
GRANT ALL ON TABLE "public"."tpm_notification_templates_published" TO "service_role";



GRANT ALL ON TABLE "public"."tpm_parameter_alerts" TO "anon";
GRANT ALL ON TABLE "public"."tpm_parameter_alerts" TO "authenticated";
GRANT ALL ON TABLE "public"."tpm_parameter_alerts" TO "service_role";



GRANT ALL ON TABLE "public"."tpm_severity_configs" TO "anon";
GRANT ALL ON TABLE "public"."tpm_severity_configs" TO "authenticated";
GRANT ALL ON TABLE "public"."tpm_severity_configs" TO "service_role";



GRANT ALL ON TABLE "public"."user_devices" TO "anon";
GRANT ALL ON TABLE "public"."user_devices" TO "authenticated";
GRANT ALL ON TABLE "public"."user_devices" TO "service_role";



GRANT ALL ON TABLE "public"."user_favorites" TO "anon";
GRANT ALL ON TABLE "public"."user_favorites" TO "authenticated";
GRANT ALL ON TABLE "public"."user_favorites" TO "service_role";



GRANT ALL ON TABLE "public"."user_mfa_settings" TO "anon";
GRANT ALL ON TABLE "public"."user_mfa_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."user_mfa_settings" TO "service_role";



GRANT ALL ON TABLE "public"."user_notification_settings" TO "anon";
GRANT ALL ON TABLE "public"."user_notification_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."user_notification_settings" TO "service_role";



GRANT ALL ON TABLE "public"."user_roles" TO "anon";
GRANT ALL ON TABLE "public"."user_roles" TO "authenticated";
GRANT ALL ON TABLE "public"."user_roles" TO "service_role";



GRANT ALL ON TABLE "public"."webhook_logs" TO "anon";
GRANT ALL ON TABLE "public"."webhook_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."webhook_logs" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";







