import type { AuditChainVerification, AuditLogEntry } from '@/lib/schemas/auditLog';

/** Campos cujo histórico a auditoria trata como sensível a fraude. */
export const CAMPOS_CRITICOS = ['unit_cost', 'cost', 'price', 'valor', 'custo_unitario', 'preco'] as const;

export type TomInsight = 'alerta' | 'ok' | 'info';

export interface InsightAuditoria {
  chave: 'concentracao' | 'integridade' | 'identidade' | 'campos-criticos' | 'campo-mais-alterado';
  titulo: string;
  descricao: string;
  tom: TomInsight;
}

function rotuloAtor(entrada: AuditLogEntry): string {
  return entrada.actor_email?.trim() || 'ator sem e-mail registrado';
}

export interface ConcentracaoAlteracoes {
  ator: string;
  eventos: number;
  totalEventos: number;
  participacao: number;
}

/** Ator que respondeu por mais entradas na janela carregada. */
export function concentracaoDeAlteracoes(entradas: AuditLogEntry[]): ConcentracaoAlteracoes | null {
  if (entradas.length === 0) return null;

  const porAtor = new Map<string, number>();
  for (const entrada of entradas) {
    const ator = rotuloAtor(entrada);
    porAtor.set(ator, (porAtor.get(ator) ?? 0) + 1);
  }

  let ator = '';
  let eventos = 0;
  for (const [nome, quantidade] of porAtor) {
    if (quantidade > eventos) {
      ator = nome;
      eventos = quantidade;
    }
  }

  return {
    ator,
    eventos,
    totalEventos: entradas.length,
    participacao: Math.round((eventos / entradas.length) * 100),
  };
}

export interface CoberturaIdentidade {
  total: number;
  comAutor: number;
  semHash: number;
}

export function coberturaDeIdentidade(entradas: AuditLogEntry[]): CoberturaIdentidade {
  return {
    total: entradas.length,
    comAutor: entradas.filter((entrada) => Boolean(entrada.actor_id) || Boolean(entrada.actor_email)).length,
    semHash: entradas.filter((entrada) => !entrada.hash).length,
  };
}

export interface AlteracoesCriticas {
  ocorrencias: number;
  campos: string[];
}

/** Conta alterações registradas em campos sensíveis, com os nomes realmente vistos. */
export function alteracoesEmCamposCriticos(entradas: AuditLogEntry[]): AlteracoesCriticas {
  const vistos = new Set<string>();
  let ocorrencias = 0;

  for (const entrada of entradas) {
    for (const campo of entrada.changed_fields ?? []) {
      if ((CAMPOS_CRITICOS as readonly string[]).includes(campo)) {
        ocorrencias += 1;
        vistos.add(campo);
      }
    }
  }

  return { ocorrencias, campos: [...vistos].sort() };
}

function insightConcentracao(entradas: AuditLogEntry[]): InsightAuditoria {
  const concentracao = concentracaoDeAlteracoes(entradas);

  if (!concentracao) {
    return {
      chave: 'concentracao',
      titulo: 'Autoria das alterações',
      descricao: 'Nenhuma entrada de auditoria carregada no período — não há autoria para analisar.',
      tom: 'info',
    };
  }

  if (concentracao.eventos <= 1) {
    return {
      chave: 'concentracao',
      titulo: 'Autoria das alterações',
      descricao: `As ${concentracao.totalEventos} entradas carregadas vieram de atores diferentes; sem concentração anômala.`,
      tom: 'ok',
    };
  }

  return {
    chave: 'concentracao',
    titulo: 'Concentração de alterações',
    descricao: `${concentracao.participacao}% das ${concentracao.totalEventos} entradas carregadas vieram de ${concentracao.ator} (${concentracao.eventos} eventos).`,
    tom: concentracao.participacao >= 80 ? 'alerta' : 'info',
  };
}

function insightIntegridade(verificacao: AuditChainVerification | null | undefined): InsightAuditoria {
  if (!verificacao) {
    return {
      chave: 'integridade',
      titulo: 'Integridade da cadeia hash',
      descricao: 'A cadeia ainda não foi verificada nesta sessão.',
      tom: 'info',
    };
  }

  const semHash = Math.max(0, verificacao.total_records - verificacao.verified - verificacao.broken);

  if (verificacao.broken > 0) {
    return {
      chave: 'integridade',
      titulo: 'Cadeia de auditoria quebrada',
      descricao: `${verificacao.broken} de ${verificacao.total_records} registros com hash quebrado — primeiro em ${verificacao.first_broken_id ?? 'registro não informado'}.`,
      tom: 'alerta',
    };
  }

  return {
    chave: 'integridade',
    titulo: 'Integridade da cadeia hash',
    descricao: `${verificacao.verified} de ${verificacao.total_records} registros com cadeia verificada${semHash > 0 ? `; ${semHash} sem hash no lote` : ''}.`,
    tom: semHash > 0 ? 'info' : 'ok',
  };
}

function insightIdentidade(entradas: AuditLogEntry[]): InsightAuditoria {
  const cobertura = coberturaDeIdentidade(entradas);

  if (cobertura.total === 0) {
    return {
      chave: 'identidade',
      titulo: 'Rastreabilidade de identidade',
      descricao: 'Nenhuma entrada carregada para medir cobertura de autoria.',
      tom: 'info',
    };
  }

  const faltando = cobertura.total - cobertura.comAutor;

  return {
    chave: 'identidade',
    titulo: 'Rastreabilidade de identidade',
    descricao: `${cobertura.comAutor} de ${cobertura.total} entradas têm autor identificado${faltando > 0 ? `; ${faltando} sem autor` : ''}${cobertura.semHash > 0 ? ` e ${cobertura.semHash} sem hash` : ''}.`,
    tom: faltando > 0 ? 'alerta' : 'ok',
  };
}

export interface CampoMaisAlterado {
  campo: string;
  ocorrencias: number;
}

/** Campo com maior numero de alteracoes registradas na janela carregada. */
export function campoMaisAlterado(entradas: AuditLogEntry[]): CampoMaisAlterado | null {
  const contagem = new Map<string, number>();

  for (const entrada of entradas) {
    for (const campo of entrada.changed_fields ?? []) {
      contagem.set(campo, (contagem.get(campo) ?? 0) + 1);
    }
  }

  let melhor: CampoMaisAlterado | null = null;
  for (const [campo, ocorrencias] of contagem) {
    if (!melhor || ocorrencias > melhor.ocorrencias) melhor = { campo, ocorrencias };
  }
  return melhor;
}

function insightCampoMaisAlterado(entradas: AuditLogEntry[]): InsightAuditoria | null {
  const top = campoMaisAlterado(entradas);
  if (!top) return null;

  return {
    chave: 'campo-mais-alterado',
    titulo: 'Campo mais alterado',
    descricao: `"${top.campo}" foi alterado ${top.ocorrencias} ${top.ocorrencias === 1 ? 'vez' : 'vezes'} nas ${entradas.length} entradas carregadas.`,
    tom: top.ocorrencias >= 10 ? 'alerta' : 'info',
  };
}

function insightCamposCriticos(entradas: AuditLogEntry[]): InsightAuditoria {
  const criticas = alteracoesEmCamposCriticos(entradas);

  if (criticas.ocorrencias === 0) {
    return {
      chave: 'campos-criticos',
      titulo: 'Campos sensíveis a fraude',
      descricao: `Nenhuma alteração em ${CAMPOS_CRITICOS.join(', ')} nas ${entradas.length} entradas carregadas.`,
      tom: 'ok',
    };
  }

  return {
    chave: 'campos-criticos',
    titulo: 'Campos sensíveis a fraude',
    descricao: `${criticas.ocorrencias} alterações registradas em ${criticas.campos.join(', ')} nas ${entradas.length} entradas carregadas.`,
    tom: 'alerta',
  };
}

/** Insights exibidos no conselho de auditoria — todos derivados de dado real. */
export function derivarInsightsAuditoria(
  entradas: AuditLogEntry[],
  verificacao?: AuditChainVerification | null,
): InsightAuditoria[] {
  const maisAlterado = insightCampoMaisAlterado(entradas);

  return [
    insightConcentracao(entradas),
    insightIntegridade(verificacao),
    insightIdentidade(entradas),
    insightCamposCriticos(entradas),
    ...(maisAlterado ? [maisAlterado] : []),
  ];
}