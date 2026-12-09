import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';

// A.18.40: a barra era decorativa — mostrava 500ms fixos a cada troca de rota,
// inclusive quando a tela ja tinha vindo do cache, e nao aparecia no
// carregamento lento que realmente trava a pagina. Agora ela segue o
// carregamento real: aparece enquanto alguma consulta ainda nao tem dado
// (primeira carga de verdade) e some quando a ultima termina. Refetch de fundo
// nao acende a barra — ja existe dado na tela.
const TEMPO_MINIMO_MS = 350;

export function TopProgressBar() {
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const ligouEm = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const calcular = () => {
      const carregandoInicial = queryClient
        .getQueryCache()
        .getAll()
        .some(
          (query) =>
            query.state.fetchStatus === 'fetching' && query.state.dataUpdatedAt === 0
        );

      if (carregandoInicial) {
        ligouEm.current = Date.now();
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        setLoading(true);
        return;
      }

      const decorrido = ligouEm.current ? Date.now() - ligouEm.current : TEMPO_MINIMO_MS;
      const restante = Math.max(0, TEMPO_MINIMO_MS - decorrido);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setLoading(false);
        ligouEm.current = null;
        timerRef.current = null;
      }, restante);
    };

    calcular();
    const inscricao = queryClient.getQueryCache().subscribe(calcular);
    return () => {
      inscricao();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [queryClient]);

  return (
    <AnimatePresence>
      {loading && (
        <motion.div
          data-testid="top-progress"
          initial={{ width: 0, opacity: 1 }}
          animate={{ width: '100%', opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: 'easeInOut' }}
          className="fixed top-0 left-0 h-0.5 bg-primary z-[9999] shadow-[0_0_10px_rgba(var(--primary-rgb),0.5)]"
        />
      )}
    </AnimatePresence>
  );
}