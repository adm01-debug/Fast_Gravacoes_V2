import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const createSignedUrl = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: {
      from: () => ({ createSignedUrl }),
    },
  },
}));

import { ProductionPhotos } from './ProductionPhotos';

describe('ProductionPhotos — evidencia gravada como caminho', () => {
  beforeEach(() => {
    createSignedUrl.mockReset();
  });

  it('mostra a miniatura a partir da URL assinada, nao do caminho cru', async () => {
    createSignedUrl.mockResolvedValue({
      data: { signedUrl: 'https://proj.supabase.co/storage/v1/object/sign/production-photos/u1/foto.png?token=abc' },
      error: null,
    });

    render(<ProductionPhotos photos={['u1/foto.png']} />);

    await waitFor(() => {
      const img = screen.getByAltText('Produção 1') as HTMLImageElement;
      expect(img.getAttribute('src')).toContain('/storage/v1/object/sign/');
    });
    expect(createSignedUrl).toHaveBeenCalledWith('u1/foto.png', 600);
  });

  it('pede assinatura por foto, uma vez cada', async () => {
    createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://assim/novo' }, error: null });

    render(<ProductionPhotos photos={['u1/a.png', 'u2/b.png']} />);

    await waitFor(() => expect(createSignedUrl).toHaveBeenCalledTimes(2));
    expect(createSignedUrl).toHaveBeenCalledWith('u1/a.png', 600);
    expect(createSignedUrl).toHaveBeenCalledWith('u2/b.png', 600);
  });

  it('nao pede assinatura quando o valor gravado ja e URL externa', async () => {
    render(<ProductionPhotos photos={['https://drive.exemplo/foto.png']} />);

    const img = screen.getByAltText('Produção 1') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://drive.exemplo/foto.png');
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
