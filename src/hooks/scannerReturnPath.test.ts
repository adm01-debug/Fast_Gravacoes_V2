import { describe, expect, it } from 'vitest';
import { SCANNER_PATH, scannerReturnPath, withScannerReturnLink } from './scannerReturnPath';

describe('scannerReturnPath (A.6.7 - Voltar do quadro devolve ao scanner)', () => {
  it('le a origem embutida no link do scanner', () => {
    const params = new URLSearchParams('modal=job&id=abc&origem=%2Fscanner');
    expect(scannerReturnPath(params)).toBe(SCANNER_PATH);
  });

  it('sem origem nao interfere no Voltar padrao', () => {
    expect(scannerReturnPath(new URLSearchParams('modal=job&id=abc'))).toBeNull();
  });

  it('recusa destino externo ou protocolo relativo vindo de QR adulterado', () => {
    expect(scannerReturnPath(new URLSearchParams('origem=https://evil.example'))).toBeNull();
    expect(scannerReturnPath(new URLSearchParams('origem=%2F%2Fevil.example'))).toBeNull();
  });

  it('monta o link do scanner preservando a origem quando ela ja existe', () => {
    const preservado = withScannerReturnLink(new URLSearchParams('origem=%2Fkanban'));
    expect(preservado).toBe('/scanner?origem=%2Fkanban');
    expect(withScannerReturnLink(new URLSearchParams())).toBe('/scanner?origem=%2Fscanner');
  });
});
