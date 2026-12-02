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
});
