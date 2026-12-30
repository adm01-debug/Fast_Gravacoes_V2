import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AuditDataImportPanel } from './AuditDataImportPanel';

class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = RO;
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => undefined;
Element.prototype.scrollIntoView = () => undefined;

const { insert, papel } = vi.hoisted(() => ({ insert: vi.fn(), papel: { isAdmin: true } }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ insert: (rows: unknown) => insert(rows) }) },
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock('@/features/auth', () => ({
  useRBAC: () => ({ isAdmin: papel.isAdmin }),
  useAuth: () => ({ user: { email: 'admin@exemplo.com' } }),
}));
vi.mock('@/features/jobs', () => ({
  useTechniques: () => ({
    data: [
      { id: 'laser-uv', name: 'Laser UV', short_name: 'UV' },
      { id: 'tampo', name: 'Tampografia', short_name: 'TAMP' },
    ],
    isLoading: false,
    isError: false,
  }),
}));

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AuditDataImportPanel />
    </QueryClientProvider>,
  );
}

const seletorDeArquivo = () => document.querySelector('input[type="file"]') as HTMLInputElement;

function escolherArquivo(conteudo: string) {
  fireEvent.change(seletorDeArquivo(), {
    target: { files: [new File([conteudo], 'dados.csv', { type: 'text/csv' })] },
  });
}

async function escolherOpcao(combobox: HTMLElement, nome: string) {
  fireEvent.click(combobox);
  // Campo obrigatório aparece com " *" na lista.
  fireEvent.click(await screen.findByRole('option', { name: new RegExp(`^${nome}( \\*)?$`) }));
}

/** Carrega o CSV e mapeia cada coluna para o campo de mesmo nome. */
async function carregarEMapear(csv: string) {
  escolherArquivo(csv);
  await screen.findByText(/Mapeie as colunas do arquivo/);
  const colunas = csv.split('\n')[0].split(';');
  for (const [i, nome] of colunas.entries()) {
    await escolherOpcao(screen.getAllByRole('combobox')[i + 1], nome);
  }
}

function confirmarEImportar() {
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: /Importar agora/ }));
}

const botaoImportar = () => screen.getByRole('button', { name: /Importar agora/ });

describe('AuditDataImportPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    insert.mockResolvedValue({ error: null });
    papel.isAdmin = true;
  });
  afterEach(() => vi.restoreAllMocks());

  it('grava número pt-BR como número e recusa "1.000" apontando a linha', async () => {
    montar();
    await carregarEMapear(
      'name;category;unit;current_stock;price_per_unit\nTinta;tinta;L;1.000;2\nCola;adesivo;un;5;12,50\n',
    );
    confirmarEImportar();

    await screen.findByText(/1 importado\(s\), 1 com falha/);
    expect(insert).toHaveBeenCalledWith([
      { name: 'Cola', category: 'adesivo', unit: 'un', current_stock: 5, price_per_unit: 12.5 },
    ]);
    expect(screen.getByText(/Linha 2: coluna "current_stock".*ambíguo/)).toBeInTheDocument();
  });

  it('não habilita a importação sem as colunas obrigatórias mapeadas', async () => {
    montar();
    await carregarEMapear('name;current_stock\nTinta;3\n');
    fireEvent.click(screen.getByRole('checkbox'));

    expect(screen.getByText('Mapeie as colunas obrigatórias: category, unit.')).toBeInTheDocument();
    expect(botaoImportar()).toBeDisabled();
  });

  it('oferece baixar o CSV das linhas que falharam', async () => {
    URL.createObjectURL = vi.fn().mockReturnValue('blob:csv');
    URL.revokeObjectURL = vi.fn();
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    insert.mockResolvedValue({ error: { message: 'falhou' } });

    montar();
    await carregarEMapear('name;category;unit\nTinta;tinta;L\n');
    confirmarEImportar();

    fireEvent.click(await screen.findByRole('button', { name: /Baixar CSV das linhas que falharam/ }));
    expect(clique).toHaveBeenCalledTimes(1);
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob;
    expect(await blob.text()).toContain('Tinta;tinta;L;lote de 1 linha(s) recusado');
  });

  it('limpa o seletor para o mesmo arquivo poder ser escolhido de novo', () => {
    montar();
    const input = seletorDeArquivo();
    let valor = 'C:\\fakepath\\dados.csv';
    Object.defineProperty(input, 'value', {
      configurable: true,
      get: () => valor,
      set: (novo: string) => { valor = novo; },
    });

    escolherArquivo('name\nTinta\n');

    expect(valor).toBe('');
  });

  it('avisa que o arquivo está vazio', async () => {
    montar();
    escolherArquivo('');

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('O arquivo está vazio.'));
  });

  it('arquivo só com cabeçalho não pode ser importado', async () => {
    montar();
    escolherArquivo('name;category;unit\n');
    await screen.findByText(/Mapeie as colunas do arquivo/);
    for (const [i, nome] of ['name', 'category', 'unit'].entries()) {
      await escolherOpcao(screen.getAllByRole('combobox')[i + 1], nome);
    }
    fireEvent.click(screen.getByRole('checkbox'));

    expect(botaoImportar()).toBeDisabled();
    expect(toast.error).toHaveBeenCalledWith('O arquivo tem cabeçalho, mas nenhuma linha de dados.');
  });

  it('tira o resultado anterior da tela ao trocar de tabela', async () => {
    montar();
    await carregarEMapear('name;category;unit\nTinta;tinta;L\n');
    confirmarEImportar();
    await screen.findByText(/1 importado\(s\), 0 com falha/);

    await escolherOpcao(screen.getByRole('combobox'), 'Máquinas');

    await waitFor(() => expect(screen.queryByText(/importado\(s\)/)).not.toBeInTheDocument());
  });

  it('a confirmação não promete registro na trilha de auditoria', async () => {
    montar();
    await carregarEMapear('name\nTinta\n');

    expect(screen.queryByText(/trilha de auditoria/)).not.toBeInTheDocument();
    expect(screen.getByText(/Confirmo a importação/)).toBeInTheDocument();
  });

  it('para quem não é administrador, não atribui o bloqueio ao banco', () => {
    papel.isAdmin = false;
    montar();

    expect(screen.getByText('Somente administradores')).toBeInTheDocument();
    expect(screen.queryByText(/bloqueada pelo banco/)).not.toBeInTheDocument();
  });

  it('máquinas: aceita sim/não em is_active e a técnica pelo nome', async () => {
    montar();
    await escolherOpcao(screen.getByRole('combobox'), 'Máquinas');
    await carregarEMapear(
      'code;name;technique_id;is_active\n' +
      'M1;Laser 1;laser uv;sim\nM2;Tampo 1;tampo;Não\nM3;Outra;bordado;sim\n',
    );
    confirmarEImportar();

    await screen.findByText(/2 importado\(s\), 1 com falha/);
    expect(insert).toHaveBeenCalledWith([
      { code: 'M1', name: 'Laser 1', technique_id: 'laser-uv', is_active: true },
      { code: 'M2', name: 'Tampo 1', technique_id: 'tampo', is_active: false },
    ]);
    expect(screen.getByText(/Linha 4: coluna "technique_id": técnica "bordado" não encontrada/))
      .toBeInTheDocument();
  });
});
