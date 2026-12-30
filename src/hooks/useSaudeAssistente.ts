import { useCallback, useEffect, useState } from 'react';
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

  const verificar = useCallback(async () => {
    try {
      const resp = await edgeFunctionFetch('technical-assistant?action=health');
      if (resp.status === 503) {
        const corpo = (await resp.json().catch(() => ({}))) as RespostaHealth;
        setSaude(corpo.provedor_configurado === false ? 'sem-provedor' : 'indisponivel');
        return;
      }
      const corpo = (await resp.json().catch(() => ({}))) as RespostaHealth;
      setSaude(resp.ok && corpo.ok ? 'operacional' : 'indisponivel');
    } catch {
      setSaude('indisponivel');
    }
  }, []);

  useEffect(() => {
<<<<<<< HEAD
    let vivo = true;
    const rodar = () => {
      verificar().catch(() => {
        if (vivo) setSaude('indisponivel');
      });
=======
    const rodar = () => {
      // verificar() ja trata erro e nunca rejeita; o catch aqui e so cinto.
      void verificar().catch(() => setSaude('indisponivel'));
>>>>>>> 5183cb051e (fix(assistente): status do painel reflete a saude real da IA (A.11.19, A.11.47, A.11.48))
    };
    rodar();
    const id = setInterval(rodar, intervaloMs);
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') rodar();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
<<<<<<< HEAD
      vivo = false;
=======
>>>>>>> 5183cb051e (fix(assistente): status do painel reflete a saude real da IA (A.11.19, A.11.47, A.11.48))
      clearInterval(id);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [verificar, intervaloMs]);

  return { saude, verificar };
}
