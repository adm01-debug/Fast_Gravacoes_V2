import { describe, it, expect } from 'vitest';
import { parseQrPayload } from './qrPayload';

describe('parseQrPayload', () => {
  it('reconhece o cracha de operador gerado por OperatorQRBadgeDialog', () => {
    const p = parseQrPayload(JSON.stringify({ id: 'u-1', name: 'Ana', type: 'operator_badge' }));
    expect(p).toEqual({ kind: 'operator_badge', id: 'u-1', name: 'Ana' });
  });

  it('reconhece a etiqueta de estoque do QRLabelModal', () => {
    const p = parseQrPayload(JSON.stringify({ type: 'inventory', id: 'inv-9' }));
    expect(p).toEqual({ kind: 'inventory', id: 'inv-9' });
  });

  it('reconhece a etiqueta de lote gerada pelo LotQRCode', () => {
    const p = parseQrPayload(JSON.stringify({ type: 'LOT', id: 'lot-3', lot_number: 'LT-001' }));
    expect(p).toEqual({ kind: 'lot', id: 'lot-3' });
  });

  it('reconhece o JSON de job legado', () => {
    const p = parseQrPayload(JSON.stringify({ type: 'job', id: 'job-7' }));
    expect(p).toEqual({ kind: 'job_id', id: 'job-7' });
  });

  it('aceita a URL do JobQRCode e prioriza j= sobre q=', () => {
    const p = parseQrPayload('https://app.exemplo/track?q=PV-100&j=job-abc');
    expect(p).toEqual({ kind: 'job_id', id: 'job-abc' });
  });

  it('cai para o numero do pedido quando a URL so tem q=', () => {
    expect(parseQrPayload('https://app.exemplo/track?q=PV-100')).toEqual({
      kind: 'job_order',
      orderNumber: 'PV-100',
    });
  });

  it('decodifica valores escapados na URL', () => {
    expect(parseQrPayload('https://x/track?q=PV%2F100')).toEqual({ kind: 'job_order', orderNumber: 'PV/100' });
  });

  it('recusa JSON desconhecido, texto livre e vazio', () => {
    expect(parseQrPayload('{"type":"job"}')).toEqual({ kind: 'invalid' });
    expect(parseQrPayload('{"type":"outro","id":"1"}')).toEqual({ kind: 'invalid' });
    expect(parseQrPayload('apenas um texto')).toEqual({ kind: 'invalid' });
    expect(parseQrPayload('   ')).toEqual({ kind: 'invalid' });
  });

  it('ignora espacos ao redor do conteudo lido', () => {
    expect(parseQrPayload('  https://x/track?j=job-1  ')).toEqual({ kind: 'job_id', id: 'job-1' });
  });
});
