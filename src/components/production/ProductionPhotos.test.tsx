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

// As fotos de producao passaram a gravar so o caminho do objeto (etapa 021).
// A tela montava `<img src={photo}>` com esse caminho cru, entao a evidencia
// nao abria na OS (JobDetailsModal.tsx:541) nem no lote (LotDetailsModal.tsx:86).
describe('ProductionPhotos com caminho gravado', () => {
  beforeEach(() => {
    createSignedUrl.mockReset();
  });

  it('mostra a foto pela URL assinada, nao pelo caminho cru', async () => {
    createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://assinado/foto.png' }, error: null });

    render(<ProductionPhotos photos={['user-1/lote/foto.png']} jobId="job-123" />);

    const foto = await screen.findByAltText('Produção 1');
    await waitFor(() => expect(foto.getAttribute('src')).toBe('https://assinado/foto.png'));
    expect(createSignedUrl).toHaveBeenCalledWith('user-1/lote/foto.png', 600);
  });

  it('mantem abrindo a URL externa ja gravada', () => {
    render(<ProductionPhotos photos={['https://drive.exemplo/foto.png']} />);

    expect(screen.getByAltText('Produção 1').getAttribute('src')).toBe('https://drive.exemplo/foto.png');
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
