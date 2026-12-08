import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

const preferencias = vi.hoisted(() => ({ altoContraste: false }));
vi.mock('@/contexts/UserPreferencesContext', () => ({
  useUserPreferences: () => ({ preferences: { highContrastEnabled: preferencias.altoContraste }, updatePreference: vi.fn() }),
}));

import { HighContrastObserver } from './HighContrastObserver';

describe('HighContrastObserver — alto contraste manual (A.18.104)', () => {
  it('liga a classe high-contrast no <html> quando a preferencia esta ativa', () => {
    preferencias.altoContraste = true;
    render(<HighContrastObserver />);

    expect(document.documentElement.classList.contains('high-contrast')).toBe(true);
    preferencias.altoContraste = false;
  });

  it('sem a preferencia o <html> fica sem a classe', () => {
    render(<HighContrastObserver />);

    expect(document.documentElement.classList.contains('high-contrast')).toBe(false);
  });
});
