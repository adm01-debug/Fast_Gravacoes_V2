import { useEffect, useState } from 'react';
import {
  assinarPreferenciaGestoVoltar,
  lerPreferenciaGestoVoltar,
} from '@/lib/preferencia-gesto-voltar';

/** A.18b.7: preferencia do dispositivo para o gesto de "Voltar" da borda. */
export function useGestoVoltarPreferencia(): boolean {
  const [ativo, setAtivo] = useState(() => lerPreferenciaGestoVoltar());

  useEffect(() => assinarPreferenciaGestoVoltar(setAtivo), []);

  return ativo;
}
