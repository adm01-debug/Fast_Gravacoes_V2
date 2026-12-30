import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * BX-01: a edge `bitrix24-sync` foi removida. Se o CHECK da `sync_agendamentos`
 * ou o `case` de `agendar_sync` voltarem a aceitar 'bitrix24', um agendamento
 * gravado chama uma function que nao existe mais (404 a cada execucao).
 */
const MIGRATION = 'supabase/migrations/20261229120000_bx01_agenda_sem_bitrix24.sql';
const sql = (): string => readFileSync(resolve(process.cwd(), MIGRATION), 'utf8');

/** So o DDL: o cabecalho cita 'bitrix24' de proposito. */
const ddl = (): string => sql().slice(sql().indexOf('BEGIN;'));

describe('BX-01 — agenda de sync sem bitrix24', () => {
  it('troca o CHECK para erp e cadastros', () => {
    expect(ddl()).toMatch(/CHECK \(integracao IN \('erp', 'cadastros'\)\)/);
  });

  it('apaga os agendamentos da integracao removida', () => {
    expect(ddl()).toContain("DELETE FROM public.sync_agendamentos WHERE integracao = 'bitrix24';");
  });

  it('desagenda os jobs do pg_cron que chamavam a edge removida', () => {
    expect(ddl()).toContain("jobname = 'sync-bitrix24' OR command LIKE '%bitrix24-sync%'");
    expect(ddl()).toContain('PERFORM cron.unschedule(v_job.jobid);');
  });

  it('o case da funcao nao roteia mais para bitrix24-sync', () => {
    const funcao = ddl().slice(ddl().indexOf('CREATE OR REPLACE FUNCTION public.agendar_sync'));
    expect(funcao).not.toContain('/bitrix24-sync');
    expect(funcao).toContain("WHEN 'cadastros' THEN v_path := '/erp-api/cadastros/snapshot';");
    expect(funcao).toContain("WHEN 'erp' THEN v_path := '/erp-api/cadastros/snapshot';");
  });
});
