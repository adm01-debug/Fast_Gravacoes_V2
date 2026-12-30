import { ROUTE_META, ROUTE_PATHS, type RoutePath, type RouteRole } from '@/routes/routePaths';

/**
 * Resolucao das falas do comando de voz para telas reais.
 *
 * O `VoiceButton` respondia com números inventados ("8 jobs", "92% de
 * eficiência"): quem falava recebia uma resposta de mentira sobre a produção.
 * Aqui ficam só as regras puras — a tela vive no componente.
 */

export interface DestinoDeVoz {
  path: RoutePath;
  /** Nome que a pessoa ouviu/leu, vindo de ROUTE_META. */
  label: string;
  allowedRoles?: RouteRole[];
}

/** Fala do usuário -> texto comparável: minúsculo, sem acento, sem espaço extra. */
export function normalizarFala(fala: string): string {
  return fala
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Nomes que a pessoa fala e que não são o rótulo da tela. */
const APELIDOS: Record<string, RoutePath> = {
  quiosque: ROUTE_PATHS.kiosk,
  'modo quiosque': ROUTE_PATHS.kiosk,
  painel: ROUTE_PATHS.home,
  inicio: ROUTE_PATHS.home,
  home: ROUTE_PATHS.home,
  'indicadores': ROUTE_PATHS.kpis,
  'ordens': ROUTE_PATHS.kanban,
  'ordem de servico': ROUTE_PATHS.kanban,
  os: ROUTE_PATHS.kanban,
  'fila': ROUTE_PATHS.pending,
  'fila pendente': ROUTE_PATHS.pending,
  'nova ordem': ROUTE_PATHS.newJob,
  'novo job': ROUTE_PATHS.newJob,
  'maquinas': ROUTE_PATHS.machines,
  'eficiencia': ROUTE_PATHS.efficiency,
  'oee': ROUTE_PATHS.oee,
  'assistente': ROUTE_PATHS.assistant,
  'assistente tecnico': ROUTE_PATHS.assistant,
  'conhecimento': ROUTE_PATHS.knowledge,
  'base de conhecimento': ROUTE_PATHS.knowledge,
  'documentos': ROUTE_PATHS.documents,
  'embalagem': ROUTE_PATHS.packaging,
  'alertas': ROUTE_PATHS.alerts,
  'gamificacao': ROUTE_PATHS.gamification,
  'configuracoes': ROUTE_PATHS.settings,
  'arquivadas': ROUTE_PATHS.archivedJobs,
  'os arquivadas': ROUTE_PATHS.archivedJobs,
  'passagem de turno': ROUTE_PATHS.shiftHandover,
  'produtividade': ROUTE_PATHS.operatorProductivity,
  'operadores': ROUTE_PATHS.operatorProductivity,
  'vista do operador': ROUTE_PATHS.operator,
  'bi': ROUTE_PATHS.bi,
  'painel executivo': ROUTE_PATHS.executive,
  'leitor de qr': ROUTE_PATHS.scanner,
  'digital twin': ROUTE_PATHS.digitalTwin,
  'mapa da fabrica': ROUTE_PATHS.digitalTwin,
  'mapa de carga': ROUTE_PATHS.digitalTwin,
};

const TELAS: Array<{ chave: string; destino: DestinoDeVoz }> = [
  ...Object.entries(ROUTE_META).map(([chave, meta]) => ({
    chave: normalizarFala(meta.label),
    destino: {
      path: ROUTE_PATHS[chave as keyof typeof ROUTE_PATHS],
      label: meta.label,
      allowedRoles: meta.allowedRoles,
    },
  })),
  ...Object.entries(APELIDOS).map(([chave, path]) => {
    const entrada = Object.entries(ROUTE_PATHS).find(([, valor]) => valor === path);
    const meta = entrada ? ROUTE_META[entrada[0] as keyof typeof ROUTE_META] : undefined;
    return {
      chave,
      destino: {
        path,
        label: meta?.label ?? chave,
        allowedRoles: meta?.allowedRoles,
      },
    };
  }),
];

function contemPalavra(fala: string, chave: string): boolean {
  // Fronteira de palavra: sem isso "relatorios fiscais" casaria com a sigla
  // "os" e abriria o Kanban.
  const escapada = chave.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-z0-9])${escapada}(?:[^a-z0-9]|$)`).test(fala);
}

/**
 * Acha a tela citada na fala. Casa primeiro a chave inteira, depois a fala que
 * contém o nome como palavra ("abrir a tela de kanban" -> kanban). Nome mais
 * longo ganha: "os arquivadas" não pode virar "os".
 */
export function resolverDestinoDeVoz(fala: string): DestinoDeVoz | null {
  const alvo = normalizarFala(fala);
  if (!alvo) return null;

  const exato = TELAS.find((tela) => tela.chave === alvo);
  if (exato) return exato.destino;

  let melhor: { chave: string; destino: DestinoDeVoz } | null = null;
  for (const tela of TELAS) {
    if (!contemPalavra(alvo, tela.chave)) continue;
    if (!melhor || tela.chave.length > melhor.chave.length) melhor = tela;
  }
  return melhor?.destino ?? null;
}

/** Rota restrita a outro perfil não pode ser aberta pelo comando de voz. */
export function podeAcessarRota(destino: DestinoDeVoz, role: string | null): boolean {
  if (!destino.allowedRoles || destino.allowedRoles.length === 0) return true;
  return Boolean(role && destino.allowedRoles.includes(role as RouteRole));
}

/**
 * A.18b.136: o botão de voz aparece em nove telas e só duas ligavam o comando.
 * "Buscar X" e "criar X" escreviam o texto e paravam ali — o microfone
 * prometia e não fazia. Aqui a fala vira destino real: a busca cai no Kanban,
 * que já aceita ?os= (o deep link do QR), e a criação cai no formulário de
 * nova ordem quando o perfil permite.
 */
export function acaoDeBusca(
  termo: string,
  role: string | null,
): { path: string | null; aviso: string | null } {
  const ordens = resolverDestinoDeVoz('ordens');
  if (!ordens) return { path: null, aviso: null };
  if (!podeAcessarRota(ordens, role)) {
    return { path: null, aviso: 'A busca de ordens é restrita ao seu perfil.' };
  }
  const limpo = termo.trim();
  return { path: limpo ? `${ordens.path}?os=${encodeURIComponent(limpo)}` : ordens.path, aviso: null };
}

export function acaoDeCriarOrdem(role: string | null): { path: string | null; aviso: string | null } {
  const novaOrdem = resolverDestinoDeVoz('nova ordem');
  if (!novaOrdem) return { path: null, aviso: null };
  if (!podeAcessarRota(novaOrdem, role)) {
    return { path: null, aviso: 'Criar ordem é restrito à coordenação e gerência.' };
  }
  return { path: novaOrdem.path, aviso: null };
}

/** Resposta falada para "quantos jobs em produção" — número real, nunca fixo. */
export function respostaDeJobsEmProducao(emProducao: number): string {
  if (emProducao === 0) return 'Nenhuma ordem em produção neste momento.';
  return emProducao === 1
    ? 'Há 1 ordem em produção neste momento.'
    : `Há ${emProducao} ordens em produção neste momento.`;
}

/** Resposta falada para o status de uma máquina: aponta a tela, não inventa %. */
export function respostaDeEficienciaDeMaquina(maquina: string): string {
  return `A eficiência da máquina ${maquina} fica na tela de Eficiência, com os dados do período.`;
}