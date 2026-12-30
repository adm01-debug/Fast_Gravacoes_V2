import { useCallback, useEffect, useRef, useState } from 'react';
import { edgeFunctionFetch } from '@/lib/edgeFunctionFetch';

export type SaudeAssistente = 'verificando' | 'operacional' | 'sem-provedor' | 'indisponivel';

interface RespostaHealth {
  ok?: boolean;
  provedor_configurado?: boolean;
}

/**
 * A.11.47/A.11.48: "Sincronizado com SPC" era texto fixo — a edge podia estar
 * sem provedor de IA e a tela continuava dizendo que estava tudo certo.
 * Aqui a UI mede o que de fato importa: a funcao responde e tem provedor.
 */
export function useSaudeAssistente(intervaloMs = 60_000) {
  const [saude, setSaude] = useState<SaudeAssistente>('verificando');
  // Edge sem `?action=health` responde 400 e conta no teto de perguntas: parar.
  const semHealth = useRef(false);

  const verificar = useCallback(async () => {
    const semConsulta = document.visibilityState === 'hidden' || !navigator.onLine;
    if (semHealth.current || semConsulta) return;
    try {
      const resp = await edgeFunctionFetch('technical-assistant?action=health', {}, { respostaCrua: true });
      const corpo = (await resp.json().catch(() => ({}))) as RespostaHealth;
      // 503 + provedor_configurado=false e o "sem IA" explicito da edge; ok=false
      // com 200 significa que ela respondeu porem nao esta saudavel.
      if (corpo.provedor_configurado === false) {
        setSaude('sem-provedor');
      } else if (corpo.ok === false) {
        setSaude('indisponivel');
      } else if (typeof corpo.provedor_configurado === 'boolean') {
        setSaude('operacional');
      } else if (resp.status === 400) {
        semHealth.current = true;
      } else if (resp.status >= 500) {
        setSaude('indisponivel');
      }
    } catch {
      setSaude('indisponivel');
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    const rodar = () => {
      // verificar() ja trata erro e nunca rejeita; o catch aqui e so cinto.
      void verificar().catch(() => {
        if (vivo) setSaude('indisponivel');
      });
    };
    rodar();
    const id = setInterval(rodar, intervaloMs);
    document.addEventListener('visibilitychange', rodar);
    window.addEventListener('online', rodar);
    return () => {
      vivo = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', rodar);
      window.removeEventListener('online', rodar);
    };
  }, [verificar, intervaloMs]);

  return { saude, verificar };
}
