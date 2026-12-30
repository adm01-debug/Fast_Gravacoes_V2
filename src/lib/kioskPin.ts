/**
 * A.18.135: PIN de saída do quiosque.
 *
 * Sem `VITE_KIOSK_EXIT_PIN` configurado a saída continua livre — travar sem PIN
 * definido deixaria a máquina presa sem ninguém saber o código.
 */
export function getKioskExitPin(): string | null {
  const bruto = import.meta.env.VITE_KIOSK_EXIT_PIN;
  const pin = typeof bruto === 'string' ? bruto.trim() : '';
  return pin.length > 0 ? pin : null;
}

export function isKioskExitPinValid(tentativa: string): boolean {
  const pin = getKioskExitPin();
  if (!pin) return true;
  return tentativa.trim() === pin;
}
