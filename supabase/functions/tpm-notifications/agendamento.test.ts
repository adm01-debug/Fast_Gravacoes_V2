import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { planejarItemTpm, severidadeDoPrazo, NOTIFICACAO_ANTECEDENCIA_HORAS } from './agendamento.ts';

const template = (severity: string) => ({
  id: `tpl-${severity}`,
  channel: 'email',
  severity,
  subject: 'Manutencao {{machine_code}}',
  template_body: 'A maquina {{machine_code}} vence em {{due_date}} ({{severity}}).',
});

const AGORA = new Date('2026-12-06T12:00:00.000Z');
const emHoras = (h: number) => new Date(AGORA.getTime() + h * 3_600_000).toISOString();

Deno.test('severidadeDoPrazo: sem prazo nao notifica', () => {
  assertEquals(severidadeDoPrazo(null, AGORA), null);
  assertEquals(severidadeDoPrazo('nao-e-data', AGORA), null);
});

Deno.test('severidadeDoPrazo: prazo vencido e overdue', () => {
  assertEquals(severidadeDoPrazo(emHoras(-1), AGORA), 'overdue');
});

Deno.test('severidadeDoPrazo: dentro da antecedencia e warning', () => {
  assertEquals(severidadeDoPrazo(emHoras(NOTIFICACAO_ANTECEDENCIA_HORAS - 1), AGORA), 'warning');
});

Deno.test('severidadeDoPrazo: fora da antecedencia nao notifica', () => {
  assertEquals(severidadeDoPrazo(emHoras(NOTIFICACAO_ANTECEDENCIA_HORAS + 1), AGORA), null);
});

Deno.test('planejarItemTpm: monta item com template publicado da severidade', () => {
  const plano = planejarItemTpm(
    { id: 's1', machine_id: 'm1', next_due_at: emHoras(-2), is_active: true },
    [template('overdue'), template('warning')],
    ['tecnico@empresa.com'],
    AGORA,
    { codigoMaquina: 'MAQ-01', nomeMaquina: 'Prensa' },
  );
  assertEquals(plano.tipo, 'enfileirar');
  if (plano.tipo !== 'enfileirar') return;
  assertEquals(plano.item.severity, 'overdue');
  assertEquals(plano.item.recipient, 'tecnico@empresa.com');
  assertEquals(plano.item.template_id, 'tpl-overdue');
  assertEquals(plano.item.payload.subject, 'Manutencao MAQ-01');
  assertEquals(plano.item.payload.html.includes('MAQ-01'), true);
});

Deno.test('planejarItemTpm: sem template publicado nao enfileira e diz o motivo', () => {
  const plano = planejarItemTpm(
    { id: 's1', machine_id: 'm1', next_due_at: emHoras(-2) },
    [template('warning')],
    ['tecnico@empresa.com'],
    AGORA,
  );
  assertEquals(plano, { tipo: 'ignorar', motivo: 'sem_template', severity: 'overdue' });
});

Deno.test('planejarItemTpm: sem destinatario nao enfileira', () => {
  const plano = planejarItemTpm(
    { id: 's1', machine_id: 'm1', next_due_at: emHoras(-2) },
    [template('overdue')],
    [],
    AGORA,
  );
  assertEquals(plano, { tipo: 'ignorar', motivo: 'sem_destinatario', severity: 'overdue' });
});

Deno.test('planejarItemTpm: agendamento inativo nao enfileira', () => {
  const plano = planejarItemTpm(
    { id: 's1', machine_id: 'm1', next_due_at: emHoras(-2), is_active: false },
    [template('overdue')],
    ['tecnico@empresa.com'],
    AGORA,
  );
  assertEquals(plano, { tipo: 'ignorar', motivo: 'adiado' });
});