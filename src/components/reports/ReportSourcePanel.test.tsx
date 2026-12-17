import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

const invoke = vi.fn();
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), functions: { invoke: (...a: unknown[]) => invoke(...a) } },
}));
// Select do Radix nao abre no jsdom: vira <select> nativo com o aria-label do gatilho.
vi.mock('@/components/ui/select', async () => {
  const R = await import('react');
  type Kids = { children?: React.ReactNode };
  const Select = ({ value, onValueChange, children }: Kids & { value?: string; onValueChange?: (v: string) => void }) => {
    let label: string | undefined;
    R.Children.forEach(children, (c) => {
      if (R.isValidElement(c)) {
        const l = (c.props as { 'aria-label'?: string })['aria-label'];
        if (l) label = l;
      }
    });
    return (
      <select aria-label={label} value={value} onChange={(e) => onValueChange?.(e.target.value)}>
        {children}
      </select>
    );
  };
  return {
    Select,
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: Kids) => <>{children}</>,
    SelectItem: ({ value, children }: Kids & { value: string }) => <option value={value}>{children}</option>,
  };
});

import { ReportSourcePanel, type SavedTemplateWithOwner } from './ReportSourcePanel';
import { toast } from 'sonner';

const MEU_ID = 'user-1';

function template(over: Partial<SavedTemplateWithOwner> = {}): SavedTemplateWithOwner {
  return {
    id: 'tpl-1',
    name: 'Produtividade Mensal',
    table_name: 'jobs',
    columns: ['order_number'],
    format_type: 'csv',
    filters: null,
    is_public: false,
    user_id: MEU_ID,
    owner_name: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...over,
  };
}

function renderPanel(over: Partial<React.ComponentProps<typeof ReportSourcePanel>> = {}) {
  const props = {
    selectedTable: 'jobs' as const,
    onTableChange: vi.fn(),
    onColumnsChange: vi.fn(),
    selectedStatus: 'all',
    onStatusChange: vi.fn(),
    dateRange: undefined,
    onDateRangeChange: vi.fn(),
    formatType: 'csv',
    onFormatChange: vi.fn(),
    templateName: '',
    onTemplateNameChange: vi.fn(),
    savedTemplates: [] as SavedTemplateWithOwner[],
    onSaveTemplate: vi.fn(),
    isSavingTemplate: false,
    onRenameTemplate: vi.fn(),
    onDeleteTemplate: vi.fn(),
    onToggleShareTemplate: vi.fn(),
    isLoadingTemplates: false,
    isErrorTemplates: false,
    onRetryTemplates: vi.fn(),
    currentUserId: MEU_ID,
    ...over,
  };
  render(<ReportSourcePanel {...props} />);
  return props;
}

// `report_templates.is_public` e a policy de SELECT ja permitiam template
// compartilhado, mas a tela nunca lia nem escrevia o campo.
describe('ReportSourcePanel — compartilhamento de template', () => {
  it('autor marca o proprio template como compartilhado', async () => {
    const props = renderPanel({ savedTemplates: [template({ is_public: false })] });

    await userEvent.click(
      screen.getByRole('button', { name: /Compartilhar o template Produtividade Mensal com a equipe/i }),
    );

    expect(props.onToggleShareTemplate).toHaveBeenCalledWith('tpl-1', true);
  });

  it('template compartilhado do autor mostra o aviso e permite desmarcar', async () => {
    const props = renderPanel({ savedTemplates: [template({ is_public: true })] });

    expect(screen.getByText(/Compartilhado com a equipe/i)).toBeTruthy();
    await userEvent.click(
      screen.getByRole('button', { name: /Deixar de compartilhar o template Produtividade Mensal/i }),
    );

    expect(props.onToggleShareTemplate).toHaveBeenCalledWith('tpl-1', false);
  });

  it('template compartilhado de outra pessoa diz de quem e e nao vira renomear/excluir', () => {
    renderPanel({
      savedTemplates: [
        template({ id: 'tpl-2', name: 'Perdas por Turno', is_public: true, user_id: 'user-2', owner_name: 'Maria Souza' }),
      ],
    });

    expect(screen.getByText(/Compartilhado por Maria Souza/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Renomear template Perdas por Turno/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Excluir template Perdas por Turno/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /compartilhar o template Perdas por Turno/i })).toBeNull();
  });

  it('template de outra pessoa sem perfil visivel ainda indica que veio da equipe', () => {
    renderPanel({
      savedTemplates: [template({ id: 'tpl-3', name: 'Setup Médio', is_public: true, user_id: 'user-3', owner_name: null })],
    });

    expect(screen.getByText(/Compartilhado por outro usuário/i)).toBeTruthy();
  });
});

describe('ReportSourcePanel — estados da lista de templates', () => {
  it('carregando mostra aviso em vez de lista vazia', () => {
    renderPanel({ isLoadingTemplates: true, savedTemplates: undefined });
    expect(screen.getByText(/Carregando templates/i)).toBeTruthy();
    expect(screen.queryByText(/Nenhum template salvo ainda/i)).toBeNull();
  });

  it('falha mostra erro com nova tentativa', async () => {
    const props = renderPanel({ isErrorTemplates: true, savedTemplates: undefined });
    expect(screen.getByText(/Não foi possível carregar os templates salvos/i)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Tentar de novo/i }));
    expect(props.onRetryTemplates).toHaveBeenCalledTimes(1);
  });

  it('lista vazia diz que nao ha template salvo', () => {
    renderPanel({ savedTemplates: [] });
    expect(screen.getByText(/Nenhum template salvo ainda/i)).toBeTruthy();
  });
});

// A edge send-email-report responde `sent: false, preview: true` quando o
// projeto nao tem RESEND_API_KEY. O painel ignorava esse sinal e dizia
// "envio de teste entregue" / "Primeiro relatorio enviado para <email>".
// (testes da main, adaptados ao renderPanel daqui)
describe('ReportSourcePanel ? ativar automacao sem provedor de e-mail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('resposta de previa (sem RESEND_API_KEY) vira aviso, nao sucesso', async () => {
    invoke.mockResolvedValue({
      data: { success: true, sent: false, preview: true, message: 'Email nao enviado - RESEND_API_KEY nao configurada' },
      error: null,
    });
    renderPanel({ userEmail: "gestor@fast.com.br" });

    await userEvent.click(screen.getByRole('button', { name: /Ativar Automa/i }));

    await waitFor(() => expect(toast.warning).toHaveBeenCalledTimes(1));
    expect(vi.mocked(toast.warning).mock.calls[0][0]).toMatch(/sem provedor configurado/i);
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.queryByText(/Automa.*o ativa para/i)).toBeNull();
  });

  it('entrega confirmada pelo servidor continua anunciando sucesso', async () => {
    invoke.mockResolvedValue({ data: { success: true, sent: 1, failed: 0 }, error: null });
    renderPanel({ userEmail: "gestor@fast.com.br" });

    await userEvent.click(screen.getByRole('button', { name: /Ativar Automa/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(vi.mocked(toast.success).mock.calls[0][0]).toMatch(/Automa.*o di.ria ativada/i);
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('servidor que nao entregou a ninguem nao afirma envio', async () => {
    invoke.mockResolvedValue({ data: { success: true, sent: 0, failed: 1 }, error: null });
    renderPanel({ userEmail: "gestor@fast.com.br" });

    await userEvent.click(screen.getByRole('button', { name: /Ativar Automa/i }));

    await waitFor(() => expect(toast.warning).toHaveBeenCalledTimes(1));
    expect(vi.mocked(toast.warning).mock.calls[0][0]).toMatch(/nenhum e-mail foi entregue/i);
    expect(toast.success).not.toHaveBeenCalled();
  });
});
