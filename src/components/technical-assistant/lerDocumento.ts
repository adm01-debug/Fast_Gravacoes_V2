/**
 * A.11.29: leitura real dos anexos do assistente técnico. Separado do
 * componente para o Fast Refresh não reclamar dos helpers exportados.
 */

export interface DocumentoAnalisado {
  nome: string;
  tipo: 'texto' | 'pdf' | 'imagem';
  conteudo: string;
  caracteres: number;
}

/** Limite do `customKnowledge` na edge function (index.ts:411). */
export const LIMITE_DOCUMENTO = 20000;

const EXTENSOES_TEXTO = /\.(txt|md|markdown|csv|log|json|ya?ml|xml|html|css|js|ts|tsx|jsx|sql|ini|conf)$/i;

export const ACCEPT_ANEXO =
  '.txt,.md,.markdown,.csv,.log,.json,.yml,.yaml,.xml,.html,.css,.js,.ts,.tsx,.jsx,.sql,.pdf,image/png,image/jpeg';

/**
 * Extrai texto de um PDF lendo as strings de conteudo dos operadores de
 * desenho de texto (Tj, TJ, ' e "). Nao tenta interpretar fontes: cobre o
 * caso comum de manual exportado com texto selecionavel.
 */
export function extrairTextDePdf(bytes: Uint8Array): string {
  const latin = new TextDecoder('latin1').decode(bytes);
  const pedacos: string[] = [];
  const regexString = /\((?:\\.|[^\\()])*\)/g;
  // Cada `BT ... ET` é um bloco de texto; só dentro dele as strings são conteúdo.
  const blocos = latin.match(/BT[\s\S]*?ET/g) ?? [];
  for (const bloco of blocos) {
    const encontradas = bloco.match(regexString);
    if (!encontradas) continue;
    for (const bruta of encontradas) {
      const limpa = bruta
        .slice(1, -1)
        .replace(/\\([nrtbf])/g, (_, c: string) => ({ n: '\n', r: '', t: '\t', b: '', f: '' }[c] ?? ''))
        .replace(/\\([()\\])/g, '$1')
        .replace(/\\[0-7]{1,3}/g, '');
      if (limpa.trim()) pedacos.push(limpa);
    }
  }
  return pedacos.join(' ').replace(/\s+/g, ' ').trim();
}

export async function lerDocumento(file: File): Promise<DocumentoAnalisado> {
  const nome = file.name;
  if (file.type.startsWith('image/')) {
    return {
      nome,
      tipo: 'imagem',
      caracteres: 0,
      conteudo: `[IMAGEM ANEXADA: ${nome} — descreva no texto o que aparece nela para o assistente analisar.]`,
    };
  }

  if (file.type === 'application/pdf' || /\.pdf$/i.test(nome)) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const texto = extrairTextDePdf(bytes);
    if (!texto) {
      return {
        nome,
        tipo: 'pdf',
        caracteres: 0,
        conteudo: `[PDF "${nome}" sem texto extraivel (provavel digitalizacao). Cole aqui o trecho que precisa analisar.]`,
      };
    }
    return { nome, tipo: 'pdf', conteudo: texto.slice(0, LIMITE_DOCUMENTO), caracteres: texto.length };
  }

  if (EXTENSOES_TEXTO.test(nome) || file.type.startsWith('text/')) {
    const texto = await file.text();
    return { nome, tipo: 'texto', conteudo: texto.slice(0, LIMITE_DOCUMENTO), caracteres: texto.length };
  }

  throw new Error(`Tipo de arquivo nao suportado: ${nome}`);
}
