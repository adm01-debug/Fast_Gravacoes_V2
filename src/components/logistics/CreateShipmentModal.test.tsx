import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';
import { CreateShipmentModal } from './CreateShipmentModal';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
const { infoSpy } = vi.hoisted(() => ({ infoSpy: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: (...a: unknown[]) => infoSpy(...a) } }));
vi.mock('lucide-react', () => ({ Truck: () => null }));

// A.18.122: o rascunho do embarque e gravado por usuario.
// A.18.43: guarda de saida do embarque.
const { dirtySpy } = vi.hoisted(() => ({ dirtySpy: vi.fn() }));
vi.mock('@/contexts/DirtyFormContext', () => ({
  useDirtyForm: (dirty: boolean, onDiscard?: () => void) => {
    dirtySpy(dirty, onDiscard);
  },
}));

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'usuario-de-teste' } }),
}));

const mutate = vi.fn();
vi.mock('@/features/inventory', () => ({
  useLogistics: () => ({
    providers: { data: [{ id: 'prov-1', name: 'Rodonaves', is_active: true }] },
    createShipment: { mutate, isPending: false },
  }),
}));

vi.mock('@/features/jobs', () => ({
  useJobs: () => ({
    data: [{ id: 'job-1', order_number: 'OS-001', client: 'Cliente A', status: 'finished', shipment_id: null }],
  }),
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogHeader: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogTitle: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogDescription: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));
vi.mock('@/components/ui/button', () => ({
  Button: (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...p} />,
}));
vi.mock('@/components/ui/input', () => ({
  Input: (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} />,
}));
vi.mock('@/components/ui/label', () => ({
  Label: ({ children }: React.PropsWithChildren) => <label>{children}</label>,
}));
vi.mock('@/components/ui/select', () => ({
  Select: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectTrigger: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectValue: () => <span />,
  SelectContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectItem: (p: { value: string; children: React.ReactNode }) => <div>{p.children}</div>,
}));

const CHAVE = 'fg-form-draft:create-shipment:v1:usuario-de-teste';
const onOpenChange = vi.fn();

function abrir() {
  return render(<CreateShipmentModal open onOpenChange={onOpenChange} />);
}

describe('CreateShipmentModal (A.18.122 - rascunho do embarque)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('devolve o que estava sendo digitado quando o modal abre', () => {
    localStorage.setItem(
      CHAVE,
      JSON.stringify({
        values: {
          jobId: '',
          providerId: '',
          trackingCode: 'LOG-999',
          destination: 'Campinas - SP',
          freightCost: '42.5',
          insuranceCost: '0',
          taxCost: '0',
        },
        saved_at: '2026-12-15T10:00:00.000Z',
      }),
    );

    const { container } = abrir();

    expect((container.querySelector('#tracking') as HTMLInputElement).value).toBe('LOG-999');
    expect((container.querySelector('#dest') as HTMLInputElement).value).toBe('Campinas - SP');
    expect((container.querySelector('#freight') as HTMLInputElement).value).toBe('42.5');
  });

  it('oferece Descartar no aviso de rascunho restaurado e limpa os campos', async () => {
    localStorage.setItem(
      CHAVE,
      JSON.stringify({
        values: {
          jobId: '',
          providerId: '',
          trackingCode: 'LOG-999',
          destination: 'Campinas - SP',
          freightCost: '42.5',
          insuranceCost: '0',
          taxCost: '0',
        },
        saved_at: '2026-12-15T10:00:00.000Z',
      }),
    );

    const { container } = abrir();
    const chamada = infoSpy.mock.calls.find((c) => String(c[0]).includes('Rascunho restaurado'));
    expect(chamada).toBeTruthy();
    const acao = (chamada![1] as { action?: { label: string; onClick: () => void } }).action;
    expect(acao?.label).toBe('Descartar');

    await act(async () => {
      acao!.onClick();
    });

    expect(localStorage.getItem(CHAVE)).toBeNull();
    expect((container.querySelector('#tracking') as HTMLInputElement).value).toBe('');
    expect((container.querySelector('#dest') as HTMLInputElement).value).toBe('');
  });

  it('mantem o rascunho quando o envio falha', async () => {
    mutate.mockImplementation((_payload: unknown, opcoes: { onError?: () => void }) => {
      opcoes?.onError?.();
    });

    const { container } = abrir();
    await act(async () => {
      fireEvent.change(container.querySelector('#dest') as HTMLInputElement, { target: { value: 'Sorocaba - SP' } });
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
    });

    await act(async () => {
      fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    });

    expect(mutate).toHaveBeenCalledTimes(1);
    // Envio que falhou nao pode apagar o que o usuario digitou.
    expect(localStorage.getItem(CHAVE)).toContain('Sorocaba - SP');
  });

  it('avisa o guarda de saida ao digitar e o descarte limpa o rascunho', async () => {
    const { container } = abrir();
    expect(dirtySpy).toHaveBeenLastCalledWith(false, expect.any(Function));

    await act(async () => {
      fireEvent.change(container.querySelector('#dest') as HTMLInputElement, { target: { value: 'Jundiai - SP' } });
    });
    await waitFor(() => expect(dirtySpy).toHaveBeenLastCalledWith(true, expect.any(Function)), { timeout: 2000 });
    await waitFor(() => expect(localStorage.getItem(CHAVE)).toContain('Jundiai - SP'), { timeout: 2000 });

    const ultimo = dirtySpy.mock.calls[dirtySpy.mock.calls.length - 1];
    await act(async () => {
      (ultimo[1] as () => void)();
    });

    // "Sair sem salvar": nada fica guardado para a proxima abertura.
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });

  it('grava o que foi digitado e descarta o rascunho depois de enviar', async () => {
    const { container } = abrir();
    const dest = container.querySelector('#dest') as HTMLInputElement;

    fireEvent.change(dest, { target: { value: 'Sorocaba - SP' } });

    await waitFor(() => expect(localStorage.getItem(CHAVE)).toContain('Sorocaba - SP'), { timeout: 2000 });

    await act(async () => {
      fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    });

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0][0].destination).toBe('Sorocaba - SP');

    // O descarte acontece no retorno do envio (onSuccess), nao no clique.
    const [, opcoes] = mutate.mock.calls[0];
    await act(async () => {
      opcoes.onSuccess();
    });
    expect(localStorage.getItem(CHAVE)).toBeNull();
    // Saida ja concluida nao pede confirmacao de descarte.
    expect(dirtySpy).toHaveBeenLastCalledWith(false, expect.any(Function));
  });
});
