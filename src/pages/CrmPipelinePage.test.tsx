import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const consultar = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (...a: unknown[]) => consultar(...a) } }));
vi.mock('@/components/layout/PageHeader', () => ({ PageHeader: ({ title }: { title: string }) => <h1>{title}</h1> }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn(), Link: () => null }));

import CrmPipelinePage from './CrmPipelinePage';

// O dono dos negocios e o Champions: o Fast nao cria, nao exclui e nao le tabela propria.
describe('CRM do Fast', () => {
  it('avisa que esta em preparacao, sem consultar o banco nem oferecer cadastro', () => {
    render(<CrmPipelinePage />);
    expect(screen.getByText('Em preparação')).toBeTruthy();
    expect(screen.getByText(/Promo Champions/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /novo neg/i })).toBeNull();
    expect(consultar).not.toHaveBeenCalled();
  });
});
