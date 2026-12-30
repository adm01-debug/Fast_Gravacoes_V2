import { describe, it, expect } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { jobDeepLinkUrl, useJobDeepLink } from './useJobDeepLink';

const jobs = [{ id: 'job-1' }, { id: 'job-2' }];

function wrapper(initial: string) {
  return function Wrap({ children }: { children: ReactNode }) {
    return <MemoryRouter initialEntries={[initial]}>{children}</MemoryRouter>;
  };
}

function render(initial: string) {
  return renderHook(() => ({ link: useJobDeepLink(jobs), location: useLocation() }), {
    wrapper: wrapper(initial),
  });
}

describe('useJobDeepLink (A.18.125)', () => {
  it('abre a OS indicada na URL', () => {
    const { result } = render('/alerts?modal=job&id=job-2');
    expect(result.current.link.deepLinkJob).toEqual({ id: 'job-2' });
  });

  it('ignora id sem modal=job e id inexistente', () => {
    expect(render('/alerts?id=job-1').result.current.link.deepLinkJob).toBeNull();
    expect(render('/alerts?modal=job&id=sumiu').result.current.link.deepLinkJob).toBeNull();
  });

  it('escreve e apaga os parametros na URL', () => {
    const { result } = render('/alerts');
    act(() => result.current.link.openJob('job-1'));
    expect(result.current.location.search).toBe('?modal=job&id=job-1');
    act(() => result.current.link.clearDeepLink());
    expect(result.current.location.search).toBe('');
  });

  // A.18.124: quiosque e painel do operador nao tem detalhe da OS; o modal que
  // eles abrem e o checklist pre-producao, entao o mesmo link com modal=checklist
  // precisa resolver para a mesma OS.
  it('modal=checklist resolve a OS e informa o tipo de modal', () => {
    const { result } = render('/kiosk?modal=checklist&id=job-1');
    expect(result.current.link.deepLinkJob).toEqual({ id: 'job-1' });
    expect(result.current.link.modalKind).toBe('checklist');
  });

  it('modal=job informa modalKind job', () => {
    const { result } = render('/kanban?modal=job&id=job-2');
    expect(result.current.link.modalKind).toBe('job');
  });

  it('sem modal na URL nao ha modalKind', () => {
    expect(render('/kiosk').result.current.link.modalKind).toBeNull();
  });

  it('monta o endereco do detalhe', () => {
    expect(jobDeepLinkUrl('/alerts', 'a b')).toBe('/alerts?modal=job&id=a%20b');
  });
});
