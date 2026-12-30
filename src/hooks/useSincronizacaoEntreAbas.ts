import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { assinarAtualizacoes, type EscopoDeDados } from '@/lib/crossTabSync';

/**
 * A.10.13 — mantem os contadores (sino de notificacoes, alertas de manutencao,
 * SLA de embalagem) iguais entre as abas abertas. Quem le a tela registra os
 * escopos que exibe; quando outra aba publica uma mudanca, o cache local
 * daquele escopo e descartado e a proxima leitura traz o numero novo.
 */
export function useSincronizacaoEntreAbas(escopos: EscopoDeDados[]) {
  const queryClient = useQueryClient();
  const chave = escopos.join(',');

  useEffect(() => {
    const meus = chave.split(',') as EscopoDeDados[];
    return assinarAtualizacoes((recebidos) => {
      const afetados = recebidos.filter((escopo) => meus.includes(escopo));
      afetados.forEach((escopo) => {
        void queryClient.invalidateQueries({ queryKey: [escopo] });
      });
    });
  }, [chave, queryClient]);
}