import { describe, it, expect, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import React from 'react';
import { MermaidDiagram } from './TechnicalArtifacts';

// A.16.56. O SVG do mermaid ia direto para dangerouslySetInnerHTML. O mock
// devolve um diagrama com script e handler inline, que o DOMPurify precisa
// remover antes de o markup chegar ao DOM.
vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn(async () => ({
      svg: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><text onclick="alert(2)">ok</text></svg>',
    })),
  },
}));

describe('MermaidDiagram - SVG do mermaid (A.16.56)', () => {
  it('injeta o diagrama sem script e sem handler inline', async () => {
    const { container } = render(<MermaidDiagram chart={'graph TD; A-->B'} />);

    await waitFor(() => expect(container.querySelector('svg')).not.toBeNull());
    expect(container.querySelector('script')).toBeNull();
    expect(container.innerHTML).not.toContain('onclick');
    expect(container.textContent).toContain('ok');
  });
});
