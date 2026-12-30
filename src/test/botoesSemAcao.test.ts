import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { execSync } from 'child_process';
import path from 'path';

/**
 * Etapa 084 — varredura dos botões sem ação.
 *
 * Botão que parece clicável e não faz nada é o defeito que mais faz o sistema
 * parecer quebrado. A varredura encontrou 20 candidatos em 946 `<Button>`;
 * destes, 11 estavam realmente mortos. Os 2 primeiros foram ligados a destino
 * real; os outros 9 ganharam função de verdade (etapa reaberta a pedido do
 * dono: o que faltava era a função, não o botão).
 *
 * Este teste mantém a linha de base dos que sobram, cada um com o motivo de
 * ficar. Botão novo sem ação muda a lista e faz a CI acusar, nomeando o arquivo.
 */
const root = path.resolve(__dirname, '../..');

const ACOES = [
  'onClick', 'type="submit"', "type='submit'", 'asChild',
  'onPointerDown', 'onMouseDown', 'form=', '{...',
];

/**
 * Cada sobrevivente da heurística, com a razão de não ser defeito. Falso
 * positivo da própria heurística também é listado: ela não lê comentário nem
 * ancestral, e trocá-la por um parser de JSX custa mais do que entrega.
 */
const LINHA_DE_BASE: Record<string, string> = {
  'src/components/dashboard/AlertScheduleModal.tsx:192':
    'a div em volta tem clickableProps(handleOpenOptimization); o clique do botão borbulha',
  'src/components/kiosk/KioskMode.tsx:409':
    'falso positivo: a string <Button> está num comentário',
  'src/components/layout/AppSidebar.tsx:198':
    'falso positivo: a string <Button> está num comentário',
  'src/components/layout/ThemeToggle.tsx:80':

    'placeholder disabled enquanto o tema não montou',
  'src/components/reports/ReportSourcePanel.tsx:241':
    'disabled de propósito: a automação de relatório não existe ainda',
  'src/components/scheduling/StuckJobsPanel.tsx:72':
    'a div da linha abre o JobDetailsModal; o clique do botão borbulha',
  'src/pages/GamificationPage.tsx:213':
    'falso positivo: o >= dentro de cn() corta a leitura das props; tem onClick',
};

function varrer(): string[] {
  // Comentários saem antes da varredura: citação de `<Button>` em explicação
  // não é botão na tela.
  // A remocao de `//` de linha ignora o que esta entre aspas/backtick: uma classe
  // Tailwind como `shadow-primary/20` (ou uma URL `https://`) cortava o atributo
  // e o <Button> aparecia sem onClick. O `(?![:/])` igualmente protege `://`.
  const semComentario = (txt: string) =>
    txt
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1|\/\/(?![:/]).*/g, (t) => (t.startsWith('//') ? '' : t));

  const arquivos = execSync("git ls-files 'src/**/*.tsx'", { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((f) => f && !f.includes('.test.'));

  const suspeitos: string[] = [];
  for (const arq of arquivos) {
    if (arq.includes('/design-system/')) continue; // catálogo: botões de amostra
    // Etapa 301: <button> nativo minusculo tambem e botao. O HyperInsights
    // tinha um <button> sem onClick que a varredura de <Button> nao via.
    // ReDoS: o grupo com alternativas aninhadas sobre [^>"'] explode em
    // entrada hostil. A varredura de atributos nao precisa disso: um
    // <Button> abre e fecha na primeira tag, entao o corpo pode ser [^>]*.
    const bruto = readFileSync(path.join(root, arq), 'utf8');
    const txt = semComentario(bruto);

    for (const abertura of tagsDeBotao(txt)) {
      const atributos = abertura.atributos;
      if (ACOES.some((a) => atributos.includes(a))) continue;
      const antes = txt.slice(Math.max(0, abertura.inicio - 200), abertura.inicio);
      if (/<\w*Trigger\b[^>]*asChild[^>]*>\s*$/s.test(antes)) continue;
      // A linha e localizada no texto bruto para o numero bater com o editor.
      const linha = bruto.slice(0, bruto.indexOf(abertura.tag)).split('\n').length;
      suspeitos.push(`${arq}:${linha}`);
    }
  }
  return suspeitos;
}

/**
 * A tag de abertura termina no `>` que esta fora de chave, string e template.
 * Sem isso, `className={cn("a", "b")}` fechava no `}` do `cn(` e o `onClick`
 * que vinha depois ficava invisivel ? o <Button> era acusado sem acao.
 */
function tagsDeBotao(txt: string) {
  const encontrados: { inicio: number; tag: string; atributos: string }[] = [];
  const abertura = /<(Button|button)\b/g;
  let m: RegExpExecArray | null;
  while ((m = abertura.exec(txt)) !== null) {
    const inicio = m.index;
    let i = m.index + m[0].length;
    let profundidade = 0;
    let aspas: string | null = null;
    while (i < txt.length) {
      const c = txt[i];
      if (aspas) {
        if (c === aspas && txt[i - 1] !== '\\') aspas = null;
      } else if (c === '"' || c === "'" || c === '`') {
        aspas = c;
      } else if (c === '{') {
        profundidade += 1;
      } else if (c === '}') {
        profundidade -= 1;
      } else if (c === '>' && profundidade === 0) {
        break;
      }
      i += 1;
    }
    encontrados.push({ inicio, tag: m[0], atributos: txt.slice(inicio + m[0].length, i) });
    abertura.lastIndex = i;
  }
  return encontrados;
}

describe('botões sem ação (etapa 084)', () => {
  it('nenhum botão sem ação além da linha de base documentada', () => {
    const novos = varrer().filter((s) => !(s in LINHA_DE_BASE));
    expect(novos, `Botão sem onClick/submit/asChild fora da linha de base: ${novos.join(', ')}`)
      .toEqual([]);
  });

  it('os botões que foram ligados continuam com destino', () => {
    const telemetria = readFileSync(
      path.join(root, 'src/components/technical-assistant/TechnicalTelemetryPanel.tsx'), 'utf8');
    expect(telemetria).toContain('to="/admin/telemetria"');

    const insights = readFileSync(
      path.join(root, 'src/features/analytics/components/bi/BIAIInsights.tsx'), 'utf8');
    // O botão de ação do insight só renderiza quando há para onde ir.
    expect(insights).toContain('insight.actionHref &&');

    // Etapa 303: "Aplicar Parametros" anota os parametros sugeridos na OS.
    const chat = readFileSync(
      path.join(root, 'src/components/technical-assistant/ChatMessage.tsx'), 'utf8');
    expect(chat).toContain('Aplicar Parametros');
    expect(chat).toContain('void handleApplyParameters()');
    expect(chat).toContain('updateJob.mutateAsync({ jobId: job.id, data: { notes } })');
  });

  // Etapa 303: a lista abaixo e do que continua SEM destino. Quando um rotulo
  // volta a executar algo de verdade (Resetar Simulacao, Gerar JSON, Gerar PDF
  // Tecnico, Historico, Modo Kiosk), ele sai daqui e passa a ser vigiado por
  // 'os botões que foram ligados continuam com destino'.
  it('os rótulos que prometiam função inexistente não voltaram', () => {
    // Sem os comentários: eles citam os rótulos removidos para explicar o porquê.
    const semComentario = (txt: string) =>
      txt.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');

    const removidos: Array<[string, string]> = [
      // Etapa 171 + resto da 068: o Gêmeo Digital prometia simulação de página
      // e afirmava uma propriedade de segurança que nada mede.
      // Etapa 303: "Resetar Simulacao" e Iniciar "What-If" SAIRAM desta lista
      // porque voltaram a ter destino real: disparam fast:twin-reset e
      // fast:twin-whatif, que o CostSimulationCard escuta e obedece.
      ['src/pages/DigitalTwin.tsx', 'SECURE HASH'],
      // Etapa 303: "Aplicar Parametros" saiu desta lista porque voltou a ter
      // destino real: `handleApplyParameters` anota os parametros sugeridos nas
      // observacoes da OS escolhida (`updateJob.mutateAsync({ notes })`). O
      // rotulo estava aqui com acento e o da tela nao tem, entao esta entrada
      // nunca disparava: a guarda dele agora vive em
      // 'os botões que foram ligados continuam com destino'.
      // Etapa 303: "Gerar JSON" saiu desta lista porque voltou a ter destino
      // real: handleExportJson baixa o diagnostico em .json (antes so copiava).
      // Etapa 303: "Gerar PDF Técnico" saiu desta lista porque voltou a ter
      // destino real: handleExportPdf monta o PDF da conversa com jsPDF.
      // Etapa 303: o "Histórico" do EfficiencyDashboard saiu desta lista porque
      // voltou a ter destino real: leva para a aba history da propria tela.
      // Etapa 303: "Modo Kiosk" saiu desta lista porque voltou a ter destino
      // real: KioskModeButton e asChild + <Link to="/kiosk"> (rota existe).
    ];
    for (const [arq, rotulo] of removidos) {
      const fonte = semComentario(readFileSync(path.join(root, arq), 'utf8'));
      expect(fonte, `${arq} voltou a prometer "${rotulo}"`).not.toContain(rotulo);

    }
  });
});
