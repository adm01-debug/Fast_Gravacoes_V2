import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

const invoke = vi.fn();

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } },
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

import { ReportSourcePanel } from './ReportSourcePanel';
import { toast } from 'sonner';

const baseProps = {
  selectedTable: 'jobs' as const,
  onTableChange: vi.fn(),
  onColumnsChange: vi.fn(),
  selectedStatus: 'all',
  onStatusChange: vi.fn(),
  dateRange: undefined,
  onDateRangeChange: vi.fn(),
  formatType: 'pdf',
  onFormatChange: vi.fn(),
  templateName: '',
  onTemplateNameChange: vi.fn(),
  savedTemplates: undefined,
  onSaveTemplate: vi.fn(),
  isSavingTemplate: false,
  onRenameTemplate: vi.fn(),
  onDeleteTemplate: vi.fn(),
  userEmail: 'gestor@fast.com.br',
};

// A edge send-email-report responde `sent: false, preview: true` quando o
// projeto nao tem RESEND_API_KEY. O painel ignorava esse sinal e dizia
// "envio de teste entregue" / "Primeiro relatorio enviado para <email>".
describe('ReportSourcePanel — ativar automação sem provedor de e-mail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('resposta de prévia (sem RESEND_API_KEY) vira aviso, não sucesso', async () => {
    invoke.mockResolvedValue({
      data: { success: true, sent: false, preview: true, message: 'Email não enviado - RESEND_API_KEY não configurada' },
      error: null,
    });
    render(<ReportSourcePanel {...baseProps} />);

    await userEvent.click(screen.getByRole('button', { name: /Ativar Automação/i }));

    await waitFor(() => expect(toast.warning).toHaveBeenCalledTimes(1));
    expect(vi.mocked(toast.warning).mock.calls[0][0]).toMatch(/sem provedor configurado/i);
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.queryByText(/Automação ativa para/i)).toBeNull();
  });

  it('entrega confirmada pelo servidor continua anunciando sucesso', async () => {
    invoke.mockResolvedValue({ data: { success: true, sent: 1, failed: 0 }, error: null });
    render(<ReportSourcePanel {...baseProps} />);

    await userEvent.click(screen.getByRole('button', { name: /Ativar Automação/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(vi.mocked(toast.success).mock.calls[0][0]).toMatch(/Automação diária ativada/i);
    expect(toast.warning).not.toHaveBeenCalled();
    expect(screen.getByText(/Automação ativa para/i)).toBeTruthy();
  });

  it('servidor que não entregou a ninguém não afirma envio', async () => {
    invoke.mockResolvedValue({ data: { success: true, sent: 0, failed: 1 }, error: null });
    render(<ReportSourcePanel {...baseProps} />);

    await userEvent.click(screen.getByRole('button', { name: /Ativar Automação/i }));

    await waitFor(() => expect(toast.warning).toHaveBeenCalledTimes(1));
    expect(vi.mocked(toast.warning).mock.calls[0][0]).toMatch(/nenhum e-mail foi entregue/i);
    expect(toast.success).not.toHaveBeenCalled();
  });
});
