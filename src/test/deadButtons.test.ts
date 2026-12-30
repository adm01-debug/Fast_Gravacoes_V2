import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// Botao habilitado que nao faz nada e defeito de UI: o usuario clica, nada
// acontece e ele conclui que o sistema travou. A etapa 084 do plano de QA
// varreu `src/` e resolveu (ligando na acao real ou removendo) os botoes
// habilitados sem handler nos arquivos abaixo. Este teste e a trava de
// regressao: se alguem voltar a inserir um <Button>/<button> habilitado sem
// onClick, sem type="submit", sem asChild e sem href nesses arquivos, ele
// falha apontando o arquivo e a linha.
//
// Fora do escopo de proposito: `src/components/design-system/**` e a galeria
// da rota /design-system, cujos botoes SAO as amostras do catalogo de
// componentes, e `src/components/ui/**`, que define os primitivos.

const root = path.resolve(__dirname, '../..');

const ARQUIVOS_VARRIDOS = [
  'src/components/calendar/OptimizationAssistant.tsx',
  'src/components/dashboard/PredictiveAnalyticsWidget.tsx',
  'src/components/kiosk/KioskMode.tsx',
  'src/components/technical-assistant/ChatArea.tsx',
  'src/components/technical-assistant/ChatMessage.tsx',
  'src/components/technical-assistant/TechnicalArtifacts.tsx',
  'src/components/technical-assistant/TechnicalTelemetryPanel.tsx',
  'src/features/analytics/components/bi/BIAIInsights.tsx',
  'src/features/analytics/components/bi/executive/KPIOverviewTab.tsx',
  'src/features/analytics/components/oee/HyperInsights.tsx',
  'src/features/analytics/components/oee/OEERecommendations.tsx',
  'src/features/inventory/components/inventory-page/BatchQRLabelModal.tsx',
  'src/pages/DigitalTwin.tsx',
  'src/pages/EfficiencyDashboard.tsx',
  'src/pages/LogisticsPage.tsx',
];

/**
 * Extrai a tag de abertura completa de cada <Button>/<button> do arquivo,
 * respeitando strings e chaves do JSX (um `>` dentro de `{() => x}` ou de uma
 * string nao encerra a tag).
 */
function tagsDeAbertura(src: string): Array<{ tag: string; linha: number }> {
  const encontradas: Array<{ tag: string; linha: number }> = [];
  const re = /<(Button|button)(\s|>|\/)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const inicio = m.index;
    let citacao: string | null = null;
    let profundidade = 0;
    let fim = -1;
    for (let i = inicio + 1 + m[1].length; i < src.length; i++) {
      const c = src[i];
      if (citacao) {
        if (c === citacao && src[i - 1] !== '\\') citacao = null;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') { citacao = c; continue; }
      if (c === '{') { profundidade++; continue; }
      if (c === '}') { profundidade--; continue; }
      if (profundidade === 0 && c === '>') { fim = i; break; }
    }
    if (fim < 0) continue;
    encontradas.push({
      tag: src.slice(inicio, fim + 1),
      linha: src.slice(0, inicio).split('\n').length,
    });
  }
  return encontradas;
}

/** Um botao "promete" acao se tem handler, submete form, delega via asChild ou navega. */
function prometeEcumpre(tag: string): boolean {
  return (
    /\bon[A-Z]\w*\s*=/.test(tag) ||
    /\btype\s*=\s*["'{]?\s*(submit|reset)/.test(tag) ||
    /\basChild\b/.test(tag) ||
    /\bhref\s*=/.test(tag) ||
    /\{\.\.\./.test(tag)
  );
}

/** Botao desabilitado nao engana ninguem: o plano aceita. */
function estaDesabilitado(tag: string): boolean {
  return /\bdisabled\b/.test(tag);
}

/**
 * O Radix injeta onClick no filho quando o gatilho usa asChild
 * (DropdownMenuTrigger/PopoverTrigger/TooltipTrigger/DialogTrigger...), e um
 * <Link>/<a> ao redor faz o clique navegar. Nos dois casos o botao cumpre o
 * que promete mesmo sem onClick proprio.
 */
function temPaiQueLigaOclique(src: string, posicaoDaTag: number): boolean {
  const antes = src.slice(Math.max(0, posicaoDaTag - 600), posicaoDaTag);
  for (const marca of ['asChild', '<Link', '<a ']) {
    const idx = antes.lastIndexOf(marca);
    // se nenhuma tag fechou entre o pai e o botao, o botao esta dentro dele
    if (idx >= 0 && !/<\/[A-Za-z]/.test(antes.slice(idx))) return true;
  }
  return false;
}

/**
 * Remove comentarios antes de varrer. O codigo cita "<button>" em comentarios
 * (ex.: a nota da etapa 301 explica que o elemento foi trocado por <span>) e,
 * sem a limpeza, a mencao virava um botao morto falso.
 */
function semComentarios(src: string): string {
  return src
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

describe('etapa 084 — botoes habilitados sem acao', () => {
  it.each(ARQUIVOS_VARRIDOS)('%s nao tem botao habilitado sem acao', (arquivo) => {
    const src = semComentarios(readFileSync(path.join(root, arquivo), 'utf8'));
    const mortos = tagsDeAbertura(src)
      .filter(({ tag }) => !prometeEcumpre(tag) && !estaDesabilitado(tag))
      .filter(({ tag }) => !temPaiQueLigaOclique(src, src.indexOf(tag)))
      .map(({ tag, linha }) => `${arquivo}:${linha} -> ${tag.replace(/\s+/g, ' ').slice(0, 120)}`);

    expect(mortos).toEqual([]);
  });

  it('o botao "Copiar Tudo" do assistente tecnico ficou ligado numa acao real', () => {
    const src = readFileSync(path.join(root, 'src/components/technical-assistant/ChatArea.tsx'), 'utf8');
    // nao basta ter onClick: o handler precisa mexer na conversa de verdade
    expect(src).toContain('onClick={handleCopyAll}');
    // A implementacao real monta o texto em conversationPlainText() e copia via
    // navigator.clipboard; ela nao usa useCallback (o handler nao vira dependencia
    // de efeito, entao a memoizacao nao e necessaria). O teste fixa o efeito —
    // copiar a conversa de verdade — e nao a forma de declarar a funcao.
    expect(src).toMatch(/const handleCopyAll = (?:useCallback\()?(?:async )?\(\) => \{[\s\S]*navigator\.clipboard\.writeText\(/);
    expect(src).toContain('.map((m) =>');
    // e nao pode ser handler vazio nem console.log
    expect(src).not.toMatch(/onClick=\{\(\)\s*=>\s*\{?\s*\}?\}/);
    expect(src).not.toMatch(/onClick=\{\(\)\s*=>\s*console\.log/);
  });
});
