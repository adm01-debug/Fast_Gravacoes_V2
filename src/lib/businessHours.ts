/**
 * Janela operacional em minutos, lida de `business_config.operating_hours`.
 * O fallback só vale enquanto a configuração não carregou: antes cada tela
 * cravava o próprio número e a capacidade produtiva mudava de tela para tela
 * quando a jornada real era outra.
 */
export const DEFAULT_OPERATING_HOURS = { start: '07:00', end: '18:00' };

function toMinutes(value: string | undefined, fallback: string): number {
  const [h, m] = (value || fallback).split(':');
  const hours = parseInt(h ?? '', 10);
  const minutes = parseInt(m ?? '', 10);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return -1;
  return hours * 60 + minutes;
}

export function operatingWindowMinutes(
  hours: { start?: string; end?: string } | null | undefined,
): number {
  const start = toMinutes(hours?.start, DEFAULT_OPERATING_HOURS.start);
  const end = toMinutes(hours?.end, DEFAULT_OPERATING_HOURS.end);
  const span = end - start;
  if (!Number.isFinite(span) || span <= 0) {
    return operatingWindowMinutes(DEFAULT_OPERATING_HOURS);
  }
  return span;
}
