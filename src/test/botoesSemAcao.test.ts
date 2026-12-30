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
  'src/pages/GamificationPage.tsx:214':
    'falso positivo: o >= dentro de cn() corta a leitura das props; tem onClick',
};

function varrer(): string[] {
  // Comentários saem antes da varredura: citação de `<Button>` em explicação
  // não é botão na tela.
  const semComentario = (txt: string) =>
    txt.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');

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
    const re = /<(Button|button)\b([^>]*?)(\/?)>/gs;

    let m: RegExpExecArray | null;
    while ((m = re.exec(txt)) !== null) {
      if (ACOES.some((a) => m![2].includes(a))) continue;
      const antes = txt.slice(Math.max(0, m.index - 200), m.index);
      if (/<\w*Trigger\b[^>]*asChild[^>]*>\s*$/s.test(antes)) continue;
      // A linha é localizada no texto bruto para o número bater com o editor.
      const linha = bruto.slice(0, bruto.indexOf(m[0])).split('\n').length;
      suspeitos.push(`${arq}:${linha}`);
    }
  }
  return suspeitos;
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

  it('as funções que voltaram têm implementação por trás do rótulo', () => {
    // Etapa 084 reaberta: o dono pediu a função, não o rótulo. Cada item
    // reintroduzido fica amarrado aqui à chamada que o sustenta.
    const esperado: Array<[string, string, string]> = [
      ['src/components/technical-assistant/ChatArea.tsx', 'Gerar PDF Técnico', "import('jspdf')"],
      ['src/components/technical-assistant/ChatArea.tsx', 'Entrada por Voz', 'toggleDictation'],
      ['src/components/technical-assistant/ChatMessage.tsx', 'Gerar JSON', 'createObjectURL'],
      ['src/components/technical-assistant/ChatMessage.tsx', 'Aplicar Parametros', 'handleApplyParameters'],
      ['src/components/technical-assistant/ChatMessage.tsx', 'Compartilhar diagnóstico', 'handleShare'],
      ['src/pages/EfficiencyDashboard.tsx', 'Histórico', "setActiveTab('history')"],
      ['src/pages/EfficiencyDashboard.tsx', 'Otimizar', 'handleOptimizeAll'],
      ['src/components/kiosk/KioskMode.tsx', 'Modo Kiosk', 'to="/kiosk"'],
    ];
    for (const [arq, rotulo, implementacao] of esperado) {
      const fonte = readFileSync(path.join(root, arq), 'utf8');
      expect(fonte, `${arq} deveria conter o rótulo "${rotulo}"`).toContain(rotulo);
      expect(fonte, `${arq}: "${rotulo}" está sem ${implementacao}`).toContain(implementacao);
    }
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
