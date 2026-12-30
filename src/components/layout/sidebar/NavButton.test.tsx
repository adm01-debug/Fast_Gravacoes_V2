import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import { NavButton, type NavItem } from './NavButton';

vi.mock('@/lib/prefetch', () => ({ prefetchRoute: vi.fn() }));
vi.mock('@/lib/soundFeedback', () => ({ SoundFeedback: { navForward: vi.fn() } }));
vi.mock('@/hooks/use-haptic-feedback', () => ({ useHapticFeedback: () => ({ trigger: vi.fn() }) }));

const item: NavItem = { icon: () => <svg data-testid="icon" />, label: 'Agendamentos', href: '/jobs' };

const renderNav = (collapsed = false) =>
  render(
    <MemoryRouter>
      <NavButton item={item} collapsed={collapsed} isMobile={false} isActive={false} />
    </MemoryRouter>,
  );

describe('NavButton — botão dentro de link (etapas 111/273)', () => {
  it('rende um unico <a>, sem <button> aninhado dentro dele', () => {
    const { container } = renderNav();

    const anchor = container.querySelector('a');
    expect(anchor).not.toBeNull();
    expect(anchor?.getAttribute('href')).toBe('/jobs');
    expect(anchor?.querySelector('button')).toBeNull();
    expect(container.querySelectorAll('button')).toHaveLength(0);
  });

  it('anuncia o rotulo uma unica vez', () => {
    renderNav();

    expect(screen.getAllByRole('link', { name: 'Agendamentos' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Agendamentos' })).toBeNull();
  });


  it('mantem o layout do botao: inline-flex, nao block', () => {
    // Com asChild as classes do Button vao para o <a>. Passar `block` junto
    // sobrescrevia o `inline-flex` da base e desalinhava icone e rotulo — foi
    // o que a regressao visual do menu lateral pegou.
    const { container } = renderNav();

    const anchor = container.querySelector('a');
    expect(anchor?.className).toContain('inline-flex');
    expect(anchor?.className.split(/\s+/)).not.toContain('block');
    expect(anchor?.className).toContain('group/link');
  });

  it('marca o item ativo com aria-current="page" (A.18.39)', () => {
    const { container } = render(
      <MemoryRouter>
        <NavButton item={item} collapsed={false} isMobile={false} isActive />
      </MemoryRouter>,
    );

    expect(container.querySelector('a')?.getAttribute('aria-current')).toBe('page');
  });

  it('nao marca aria-current no item inativo (A.18.39)', () => {
    const { container } = renderNav();

    expect(container.querySelector('a')?.getAttribute('aria-current')).toBeNull();
  });
});
