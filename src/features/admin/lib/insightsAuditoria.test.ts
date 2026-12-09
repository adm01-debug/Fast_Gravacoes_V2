import { describe, expect, it } from 'vitest';
import type { AuditLogEntry } from '@/lib/schemas/auditLog';
import {
  alteracoesEmCamposCriticos,
  coberturaDeIdentidade,
  concentracaoDeAlteracoes,
  derivarInsightsAuditoria,
} from './insightsAuditoria';

let sequencia = 0;

function entrada(parcial: Partial<AuditLogEntry> = {}): AuditLogEntry {
  sequencia += 1;
  return {
    id: `00000000-0000-4000-8000-${String(sequencia).padStart(12, '0')}`,
    entity_type: 'jobs',
    entity_id: 'job-1',
    action: 'UPDATE',
    actor_id: '11111111-1111-4111-8111-111111111111',
    actor_email: 'operador@promo.com.br',
    old_values: null,
    new_values: null,
    changed_fields: null,
    hash: 'hash',
    previous_hash: 'hash-anterior',
    metadata: null,
    created_at: '2026-12-09T10:00:00Z',
    ...parcial,
  };
}

describe('concentracaoDeAlteracoes', () => {
  it('aponta o ator que assinou mais entradas e sua participação', () => {
    const entradas = [
      entrada({ actor_email: 'ana@promo.com.br' }),
      entrada({ actor_email: 'ana@promo.com.br' }),
      entrada({ actor_email: 'ana@promo.com.br' }),
      entrada({ actor_email: 'bruno@promo.com.br' }),
    ];

    expect(concentracaoDeAlteracoes(entradas)).toEqual({
      ator: 'ana@promo.com.br',
      eventos: 3,
      totalEventos: 4,
      participacao: 75,
    });
  });

  it('devolve null sem entradas em vez de inventar autor', () => {
    expect(concentracaoDeAlteracoes([])).toBeNull();
  });
});

describe('coberturaDeIdentidade', () => {
  it('conta autoria e hash presentes', () => {
    const entradas = [
      entrada(),
      entrada({ actor_id: null, actor_email: null }),
      entrada({ hash: null }),
    ];

    expect(coberturaDeIdentidade(entradas)).toEqual({ total: 3, comAutor: 2, semHash: 1 });
  });
});

describe('alteracoesEmCamposCriticos', () => {
  it('conta só os campos sensíveis realmente alterados', () => {
    const entradas = [
      entrada({ changed_fields: ['unit_cost', 'notes'] }),
      entrada({ changed_fields: ['price'] }),
      entrada({ changed_fields: ['quantity'] }),
      entrada({ changed_fields: null }),
    ];

    expect(alteracoesEmCamposCriticos(entradas)).toEqual({
      ocorrencias: 2,
      campos: ['price', 'unit_cost'],
    });
  });
});

describe('derivarInsightsAuditoria', () => {
  it('não repete nenhum número inventado do conselho antigo', () => {
    const descricoes = derivarInsightsAuditoria([entrada(), entrada()])
      .map((insight) => `${insight.titulo} ${insight.descricao}`)
      .join(' ');

    expect(descricoes).not.toContain('Coordenador_01');
    expect(descricoes).not.toContain('5.000');
    expect(descricoes).not.toContain('21 CFR');
    expect(descricoes).not.toContain('100% Secure');
  });

  it('avisa que a cadeia ainda não foi verificada quando não há resultado', () => {
    const integridade = derivarInsightsAuditoria([]).find((insight) => insight.chave === 'integridade');

    expect(integridade?.tom).toBe('info');
    expect(integridade?.descricao).toContain('não foi verificada');
  });

  it('marca cadeia quebrada como alerta e nomeia o primeiro registro', () => {
    const integridade = derivarInsightsAuditoria([], {
      total_records: 10,
      verified: 7,
      broken: 1,
      first_broken_id: '22222222-2222-4222-8222-222222222222',
    }).find((insight) => insight.chave === 'integridade');

    expect(integridade?.tom).toBe('alerta');
    expect(integridade?.descricao).toContain('1 de 10 registros com hash quebrado');
    expect(integridade?.descricao).toContain('22222222-2222-4222-8222-222222222222');
  });

  it('mostra a contagem real de registros sem hash', () => {
    const integridade = derivarInsightsAuditoria([], {
      total_records: 10,
      verified: 7,
      broken: 0,
      first_broken_id: null,
    }).find((insight) => insight.chave === 'integridade');

    expect(integridade?.tom).toBe('info');
    expect(integridade?.descricao).toContain('3 sem hash no lote');
  });
});