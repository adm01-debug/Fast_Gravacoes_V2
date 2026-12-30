/**
 * Privacidade e teto de volume do que vai para o Sentry (serviço externo).
 *
 * Decisão do dono em 25/12/2026: o monitoramento de erros usa o Sentry online
 * (organização `promobrindes`, dados na Europa). Regra da casa: nenhuma
 * informação de pessoa sai do sistema — só o erro técnico. Este módulo é a
 * última barreira antes do envio. Usado pelo `Sentry.init` do `main.tsx`.
 *
 * Limite conhecido: a máscara reconhece FORMATO (e-mail, CPF, telefone, token,
 * valor de chave do Postgres). Nome de pessoa em texto livre não tem formato e
 * não é reconhecido — por isso mensagem de erro não deve carregar nome.
 * Número de 10 ou 11 dígitos é tratado como telefone/CPF mesmo quando é só um
 * código: errar para o lado de esconder é o comportamento desejado.
 */
import type { Breadcrumb, ErrorEvent } from '@sentry/react';

const PADROES: Array<[RegExp, string]> = [
  // Detalhe do Postgres com a linha inteira: `Failing row contains (…).`
  [/Failing row contains \([\s\S]*\)/g, 'Failing row contains ([valor])'],
  // Nome de arquivo no Storage costuma levar nome de cliente ou de pessoa.
  [
    /(\/storage\/v1\/(?:object|render\/image)\/(?:(?:upload\/sign|sign|public|authenticated)\/)?[^/\s?#]+\/)[^\s?#"')]+/g,
    '$1[arquivo]',
  ],
  // Rota pública de rastreio: o código no caminho abre os dados da entrega.
  [/(\/rastrear\/)[^\s/?#"')]+/g, '$1[codigo]'],
  // Token JWT (sessão do Supabase) — nunca pode sair.
  [/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[token]'],
  [/[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}/g, '[email]'],
  // Detalhe de erro do Postgres: `Key (nome)=(Maria da Silva) already exists`.
  // O valor entre parênteses é dado de cadastro, qualquer que seja a coluna.
  [/\)=\([^)]{1,200}\)/g, ')=([valor])'],
  // CPF com ou sem pontuação.
  [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[cpf]'],
  // Telefone com o código do país colado no DDD (`+5511987654321`): o padrão
  // geral abaixo exige uma fronteira antes do DDD, que não existe neste formato.
  [/\+?\b55[\s.-]?\(?[1-9]\d\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g, '[telefone]'],
  // Telefone brasileiro: +55, DDD e 8 ou 9 dígitos.
  [/(?:\+?55\s?)?\(?\b[1-9]\d\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g, '[telefone]'],
  // Query string (ou fragmento com parâmetros) de endereço citado em texto
  // livre. Fica por último: as máscaras acima juntam o que tem espaço.
  [/[?&#][\w.%-]{1,60}=[^\s"<>]*/g, ''],
];

/** Troca e-mail, CPF, telefone, token e valor de chave do Postgres por marcadores. */
export function mascararTexto(texto: string): string {
  let saida = texto;
  for (const [padrao, marcador] of PADROES) saida = saida.replace(padrao, marcador);
  return saida;
}

const PROFUNDIDADE_MAXIMA = 6;
/** Campos cujo valor é segredo, qualquer que seja o formato. */
const CHAVES_SECRETAS = /token|senha|password|passwd|secret|authorization|cookie|api[-_]?key/i;

/**
 * Aplica `mascararTexto` em todo texto de um valor qualquer. Abaixo da
 * profundidade máxima o conteúdo é cortado em vez de sair sem máscara.
 */
export function mascararValor(valor: unknown, profundidade = 0): unknown {
  if (typeof valor === 'string') return mascararTexto(valor);
  if (valor === null || typeof valor !== 'object') return valor;
  if (profundidade >= PROFUNDIDADE_MAXIMA) return '[cortado]';
  if (Array.isArray(valor)) return valor.map((item) => mascararValor(item, profundidade + 1));
  const saida: Record<string, unknown> = {};
  for (const [chave, item] of Object.entries(valor as Record<string, unknown>)) {
    saida[chave] = CHAVES_SECRETAS.test(chave) ? '[oculto]' : mascararValor(item, profundidade + 1);
  }
  return saida;
}

/**
 * Tira a query string e o fragmento de um endereço. As chamadas ao banco levam
 * o filtro na query (`?nome=ilike.*maria*`), e nome não tem formato para a
 * máscara reconhecer: o trecho inteiro sai.
 */
export function semQueryString(url: string): string {
  const corte = url.search(/[?#]/);
  return corte === -1 ? url : url.slice(0, corte);
}

/** Atributos de span que carregam só a query string ou o fragmento. */
const ATRIBUTOS_DESCARTADOS = /(^|\.)(query|fragment|referer)$/;
/** Atributos de span que carregam um endereço. */
const ATRIBUTOS_DE_ENDERECO = /(^|\.)(url|full|target|route|path|name|description)$|url/i;

/** Dados de usuário em atributo de span: só o id sai. */
const ATRIBUTOS_DE_PESSOA = /(^|\.)user\.(?!id$)/;

function limparAtributo(chave: string, valor: unknown): unknown {
  if (typeof valor !== 'string') return mascararValor(valor);
  // Primeiro o rótulo de tela: cortar a query antes deixaria metade dele.
  const texto = semTextoDeTela(valor);
  return mascararTexto(
    ATRIBUTOS_DE_ENDERECO.test(chave) ? texto.replace(/[?#]\S*/g, '') : texto,
  );
}

/**
 * Limpa um span de desempenho antes do envio: tira rótulo de tela, dados de
 * usuário e a query string do nome e dos atributos, e passa a máscara no resto. Spans não passam pelo
 * `beforeSend` dos erros, então precisam de limpeza própria.
 */
export function limparSpan<T extends { name: string; attributes: Record<string, unknown> }>(
  span: T,
): T {
  span.name = mascararTexto(semTextoDeTela(span.name).replace(/[?#]\S*/g, ''));
  const atributos: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(span.attributes ?? {})) {
    if (ATRIBUTOS_DESCARTADOS.test(chave) || ATRIBUTOS_DE_PESSOA.test(chave)) continue;
    atributos[chave] = limparAtributo(chave, valor);
  }
  span.attributes = atributos as T['attributes'];
  return span;
}

/**
 * O SDK descreve o elemento clicado com `aria-label`, `title`, `alt` e `name`,
 * que nas telas levam nome de cliente ou de pessoa. Só a estrutura sai.
 */
export function semTextoDeTela(seletor: string): string {
  return seletor.replace(/\[(?:aria-label|title|alt|name)="[\s\S]*?"\](?=\[|$| > )/g, '');
}

/**
 * `beforeBreadcrumb`: descarta o console (pode trazer o registro inteiro), tira
 * texto de tela dos cliques e a query string dos endereços, e mascara o resto.
 */
export function limparTrilha(trilha: Breadcrumb): Breadcrumb | null {
  if (trilha.category === 'console') return null;
  if (typeof trilha.message === 'string') {
    const texto = trilha.category?.startsWith('ui.') ? semTextoDeTela(trilha.message) : trilha.message;
    trilha.message = mascararTexto(texto);
  }
  if (trilha.data) {
    const dados = mascararValor(trilha.data) as Record<string, unknown>;
    for (const chave of ['url', 'to', 'from']) {
      const valor = dados[chave];
      if (typeof valor === 'string') dados[chave] = semQueryString(valor);
    }
    trilha.data = dados;
  }
  return trilha;
}

type Excecao = NonNullable<NonNullable<ErrorEvent['exception']>['values']>[number];

function limparExcecao(excecao: Excecao): void {
  if (typeof excecao.value === 'string') excecao.value = mascararTexto(excecao.value);
  if (excecao.mechanism?.data) {
    excecao.mechanism.data = mascararValor(excecao.mechanism.data) as typeof excecao.mechanism.data;
  }
}

/** Da requisição saem só o endereço sem query e o navegador. */
function limparRequisicao({ url, headers }: NonNullable<ErrorEvent['request']>) {
  const agente = headers?.['User-Agent'];
  return {
    ...(url ? { url: mascararTexto(semQueryString(url)) } : {}),
    ...(agente ? { headers: { 'User-Agent': agente } } : {}),
  };
}

/**
 * Objeto lançado como erro vai inteiro em `extra.__serialized__`: só o código e
 * a mensagem saem.
 */
function limparExtra(extra: Record<string, unknown>): Record<string, unknown> {
  const { __serialized__: bruto, ...resto } = extra;
  const saida = mascararValor(resto) as Record<string, unknown>;
  if (bruto && typeof bruto === 'object') {
    const { code, message } = bruto as { code?: unknown; message?: unknown };
    saida.__serialized__ = mascararValor({ code, message });
  }
  return saida;
}

/** Limpa um evento de erro ou mensagem, no lugar, antes do envio. */
export function limparEvento(evento: ErrorEvent): ErrorEvent {
  if (typeof evento.message === 'string') evento.message = mascararTexto(evento.message);
  if (typeof evento.transaction === 'string') evento.transaction = mascararTexto(evento.transaction);
  for (const excecao of evento.exception?.values ?? []) limparExcecao(excecao);
  if (evento.extra) evento.extra = limparExtra(evento.extra);
  if (evento.contexts) evento.contexts = mascararValor(evento.contexts) as typeof evento.contexts;
  if (evento.tags) evento.tags = mascararValor(evento.tags) as typeof evento.tags;
  if (evento.breadcrumbs) {
    evento.breadcrumbs = evento.breadcrumbs.flatMap((trilha) => limparTrilha(trilha) ?? []);
  }
  if (evento.user) evento.user = evento.user.id === undefined ? {} : { id: evento.user.id };
  if (evento.request) evento.request = limparRequisicao(evento.request);
  return evento;
}

/** Assinatura usada pelo teto: tipo e texto do erro (ou da mensagem). */
export function assinaturaDoEvento(evento: ErrorEvent): string {
  const excecao = evento.exception?.values?.[0];
  return `${excecao?.type ?? ''}|${excecao?.value ?? evento.message ?? ''}`.slice(0, 300);
}

/**
 * Teto de eventos enviados por aba.
 *
 * O plano gratuito do Sentry aceita 5.000 erros por mês somando TODOS os
 * sistemas e não tem limite de taxa por projeto (isso é do plano Business).
 * Sem este teto, uma tela em laço de erro gastaria a cota do mês em minutos.
 *
 * - O MESMO erro sai no máximo `tetoRepeticao` vezes enquanto a aba estiver
 *   aberta (não zera: laço de erro não volta a gastar cota).
 * - Erros DIFERENTES saem no máximo `tetoTotal` vezes por janela; a janela zera
 *   para que uma aba aberta o dia inteiro continue relatando erro novo.
 */
export const TETO_EVENTOS_POR_JANELA = 20;
export const TETO_REPETICAO_POR_ABA = 2;
export const JANELA_DO_TETO_MS = 60 * 60 * 1000;
/** Limite de assinaturas lembradas; acima disso a aba para de enviar. */
const MAXIMO_DE_ASSINATURAS = 500;

export function criarTetoPorSessao(
  tetoTotal = TETO_EVENTOS_POR_JANELA,
  tetoRepeticao = TETO_REPETICAO_POR_ABA,
  janelaMs = JANELA_DO_TETO_MS,
  agora: () => number = Date.now,
): (assinatura: string) => boolean {
  let inicioDaJanela = agora();
  let enviadosNaJanela = 0;
  const repeticoes = new Map<string, number>();
  return (assinatura: string): boolean => {
    const instante = agora();
    if (instante - inicioDaJanela >= janelaMs) {
      inicioDaJanela = instante;
      enviadosNaJanela = 0;
    }
    if (enviadosNaJanela >= tetoTotal) return false;
    const vezes = repeticoes.get(assinatura) ?? 0;
    if (vezes >= tetoRepeticao) return false;
    if (vezes === 0 && repeticoes.size >= MAXIMO_DE_ASSINATURAS) return false;
    repeticoes.set(assinatura, vezes + 1);
    enviadosNaJanela += 1;
    return true;
  };
}

/**
 * `beforeSend` completo: limpa e aplica o teto por aba, tanto a exceções quanto
 * a mensagens (`captureMessage`). A cota de erros do plano é de todos os
 * sistemas somados.
 */
export function criarFiltroDeEvento(cabe = criarTetoPorSessao()) {
  return (evento: ErrorEvent): ErrorEvent | null => {
    const limpo = limparEvento(evento);
    return cabe(assinaturaDoEvento(limpo)) ? limpo : null;
  };
}
