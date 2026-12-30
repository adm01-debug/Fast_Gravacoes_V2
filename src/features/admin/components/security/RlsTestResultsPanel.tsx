import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Database, ShieldCheck, ShieldX } from 'lucide-react';

export interface RlsTestResult {
  id: string;
  test_name: string;
  table_name: string;
  role: string;
  operation: string;
  passed: boolean;
  error_message: string | null;
  created_at: string | null;
}

/**
 * Resultado dos testes de RLS gravados na tabela rls_test_results
 * (script de auditoria do banco). Antes a tabela só existia em types.ts e
 * ninguém conseguia ver um teste reprovado pela tela.
 */
export function RlsTestResultsPanel() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['rls-test-results'],
    queryFn: async (): Promise<RlsTestResult[]> => {
      const { data, error } = await supabase
        .from('rls_test_results')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 60_000,
  });

  // Cada tabela fica com o veredito do teste mais recente
  const porTabela = useMemo(() => {
    const mapa = new Map<string, RlsTestResult>();
    (data ?? []).forEach((r) => {
      const atual = mapa.get(r.table_name);
      if (!atual || (r.created_at ?? '') > (atual.created_at ?? '')) mapa.set(r.table_name, r);
    });
    return Array.from(mapa.values()).sort((a, b) => Number(a.passed) - Number(b.passed));
  }, [data]);

  const reprovadas = porTabela.filter((r) => !r.passed).length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Database className="h-4 w-4" />
          Testes de RLS
        </CardTitle>
        <CardDescription>
          Veredito mais recente por tabela. {reprovadas > 0
            ? `${reprovadas} tabela(s) com o último teste reprovado.`
            : 'Nenhuma tabela com teste reprovado.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : isError ? (
          <p className="text-sm text-destructive">Não foi possível carregar os resultados: {error instanceof Error ? error.message : 'erro desconhecido'}</p>
        ) : porTabela.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum teste de RLS registrado ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <caption className="sr-only">Resultados dos testes de RLS</caption>
              <thead>
                <tr className="text-left uppercase text-muted-foreground">
                  <th scope="col" className="py-2">Tabela</th>
                  <th scope="col" className="py-2">Teste</th>
                  <th scope="col" className="py-2">Papel</th>
                  <th scope="col" className="py-2">Operação</th>
                  <th scope="col" className="py-2 text-right">Resultado</th>
                </tr>
              </thead>
              <tbody>
                {porTabela.map((r) => (
                  <tr key={r.id} className="border-t">
                    <th scope="row" className="py-2 text-left font-mono font-semibold">{r.table_name}</th>
                    <td className="py-2">{r.test_name}</td>
                    <td className="py-2">{r.role}</td>
                    <td className="py-2 uppercase">{r.operation}</td>
                    <td className="py-2 text-right">
                      <Badge variant={r.passed ? 'default' : 'destructive'} className="gap-1">
                        {r.passed ? <ShieldCheck className="h-3 w-3" /> : <ShieldX className="h-3 w-3" />}
                        {r.passed ? 'Passou' : 'Falhou'}
                      </Badge>
                      {!r.passed && r.error_message && (
                        <p className="mt-1 text-[10px] text-destructive">{r.error_message}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
