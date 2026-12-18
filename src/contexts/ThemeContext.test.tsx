import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'next-themes';
import { ThemeContextProvider, useThemeContext } from './ThemeContext';

const Espiao = () => {
  const { setTheme, themes } = useThemeContext();
  return (
    <button type="button" onClick={() => setTheme('light')}>
      temas:{themes.length}
    </button>
  );
};

describe('ThemeContext — camada unica de tema (A.18b.12)', () => {
  it('fornece a API do next-themes dentro do provider', () => {
    render(
      <ThemeProvider attribute="class">
        <ThemeContextProvider>
          <Espiao />
        </ThemeContextProvider>
      </ThemeProvider>,
    );
    expect(screen.getByRole('button')).toHaveTextContent(/temas:\d+/);
  });

  it('funciona fora do provider, sem quebrar a arvore do teste', () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<Espiao />);
    expect(screen.getByRole('button')).toBeInTheDocument();
    erro.mockRestore();
  });
});
