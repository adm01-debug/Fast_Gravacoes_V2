import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), auth: { getUser: vi.fn() } } }));
vi.mock('@/features/jobs/services/jobsService', () => ({ jobsService: { create: vi.fn() } }));

import {
  ESTAGIOS,
  ESTAGIO_LABELS,
  STATUS_PARA_ESTAGIO,
  estagioDoStatus,
  podeGerarOs,
  proximosEstagios,
  transicaoDeEstagioPermitida,
} from './crmService';
import type { EstagioNegocio } from './crmService';
import { JOB_STATUSES } from '@/constants';

describe('CRM nativo — transicoes que o Bitrix fazia por automacao', () => {
  it('so permite as transicoes do funil e a permanencia no mesmo estagio', () => {
    expect(transicaoDeEstagioPermitida('novo', 'qualificado')).toBe(true);
    expect(transicaoDeEstagioPermitida('proposta', 'ganho')).toBe(true);
    expect(transicaoDeEstagioPermitida('perdido', 'novo')).toBe(true);
    expect(transicaoDeEstagioPermitida('novo', 'novo')).toBe(true);

    // Pular direto de novo para ganho perderia a qualificacao e a proposta.
    expect(transicaoDeEstagioPermitida('novo', 'ganho')).toBe(false);
    expect(transicaoDeEstagioPermitida('novo', 'negociacao')).toBe(false);
    expect(transicaoDeEstagioPermitida('ganho', 'novo')).toBe(false);
  });

  it('proximosEstagios nunca inclui o estagio atual nem estagios fora do mapa', () => {
    for (const estagio of ESTAGIOS) {
      const proximos = proximosEstagios(estagio);
      expect(proximos).not.toContain(estagio);
      expect(proximos.length).toBeGreaterThan(0);
      for (const alvo of proximos) {
        expect(transicaoDeEstagioPermitida(estagio, alvo)).toBe(true);
      }
    }
  });

  it('o funil e fechado: todo estagio tem rotulo e pertence ao mapa', () => {
    for (const estagio of ESTAGIOS) {
      expect(ESTAGIO_LABELS[estagio]).toBeTruthy();
      expect(proximosEstagios(estagio).length).toBeGreaterThan(0);
    }
    // Perdido e ganho continuam com saida, para nao prender o negocio.
    expect(proximosEstagios('perdido')).toEqual(['novo']);
    expect(proximosEstagios('ganho')).toEqual(['perdido']);
  });
});

describe('CRM nativo — geracao de OS', () => {
  it('so gera OS de negocio ganho e ainda sem OS', () => {
    expect(podeGerarOs({ estagio: 'ganho', job_id: null })).toBe(true);
    expect(podeGerarOs({ estagio: 'ganho', job_id: 'job-1' })).toBe(false);
    expect(podeGerarOs({ estagio: 'negociacao', job_id: null })).toBe(false);
    expect(podeGerarOs({ estagio: 'perdido', job_id: null })).toBe(false);
  });
});

describe('CRM nativo — espelho do status da OS', () => {
  it('todo status de OS tem estagio mapeado, para o espelho nunca ficar indefinido', () => {
    const statuses = Object.values(JOB_STATUSES);
    for (const status of statuses) {
      const estagio: EstagioNegocio | undefined = STATUS_PARA_ESTAGIO[status];
      expect(ESTAGIOS).toContain(estagio);
    }
  });

  it('OS cancelada vira negocio perdido e OS em producao mantem ganho', () => {
    expect(estagioDoStatus(JOB_STATUSES.CANCELLED)).toBe('perdido');
    expect(estagioDoStatus(JOB_STATUSES.PRODUCTION)).toBe('ganho');
    expect(estagioDoStatus(JOB_STATUSES.QUEUE)).toBe('ganho');
  });
});