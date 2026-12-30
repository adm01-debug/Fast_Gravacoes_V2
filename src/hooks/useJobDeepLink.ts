import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * A.18.125: `?modal=job&id=<uuid>` e' o endereco canonico do detalhe de uma OS.
 * Quem abre o detalhe escreve esses dois parametros; quem fecha apaga os dois.
 * Assim um link de alerta, de notificacao ou colado no chat reabre a mesma OS.
 */
export function useJobDeepLink<T extends { id: string }>(jobs: T[]) {
  const [searchParams, setSearchParams] = useSearchParams();
  const modalParam = searchParams.get('modal');
  const idParam = searchParams.get('id');

  // A.18.124: `?modal=checklist&id=` abre o checklist pre-producao da OS no
  // quiosque e no painel do operador (os dois nunca tem o detalhe da OS aberto).
  const jobId = modalParam === 'job' || modalParam === 'checklist' ? idParam : null;
  const modalKind = jobId ? (modalParam === 'checklist' ? 'checklist' : 'job') : null;

  const deepLinkJob = useMemo(
    () => (jobId ? jobs.find(j => j.id === jobId) ?? null : null),
    [jobId, jobs],
  );

  const clearDeepLink = useCallback(() => {
    if (!searchParams.has('modal') && !searchParams.has('id')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('modal');
    next.delete('id');
    next.delete('jobTab');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const openJob = useCallback(
    (id: string) => {
      const next = new URLSearchParams(searchParams);
      next.set('modal', 'job');
      next.set('id', id);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  return { jobId, modalKind, deepLinkJob, openJob, clearDeepLink };
}

/** Monta o endereco do detalhe de uma OS para reuso em links e notificacoes. */
export function jobDeepLinkUrl(basePath: string, jobId: string) {
  return `${basePath}?modal=job&id=${encodeURIComponent(jobId)}`;
}
