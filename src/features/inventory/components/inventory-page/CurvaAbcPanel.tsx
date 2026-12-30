import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { BarChart3, Info, PackageX } from 'lucide-react';
import { useInventory, useInventoryMovements } from '../../hooks/useInventory';
import { calcularCurvaAbc, type ClasseAbc } from '../../utils/curvaAbc';

const PERIODOS = [
  { valor: '30', label: 'Últimos 30 dias' },
  { valor: '90', label: 'Últimos 90 dias' },
  { valor: '180', label: 'Últimos 180 dias' },
  { valor: '365', label: 'Últimos 12 meses' },
];

const CORES: Record<ClasseAbc, string> = {
  A: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  B: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  C: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
};

const DESCRICAO: Record<ClasseAbc, string> = {
  A: 'Até 80% do valor consumido — controlar de perto, evitar falta',
  B: 'Entre 80% e 95% — controle intermediário',
  C: 'Últimos 5% ou sem consumo no período — revisar antes de comprar',
};

function formatarMoeda(valor: number) {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarNumero(valor: number) {
  return valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

export function CurvaAbcPanel() {
  const [periodo, setPeriodo] = useState('90');
  const { items, isLoading: carregandoItens } = useInventory();
  const { data: movements, isLoading: carregandoMovimentos, isError: erroMovimentos, refetch: recarregarMovimentos } = useInventoryMovements();

  const resumo = useMemo(
    () => calcularCurvaAbc(items, movements ?? [], { dias: Number(periodo) }),
    [items, movements, periodo],
  );

  if (carregandoItens || carregandoMovimentos) {
    return (
      <Card className="glass-card">
        <CardContent className="p-6 text-sm text-muted-foreground">
          Calculando a curva ABC…
        </CardContent>
      </Card>
    );
  }

  // Sem as movimentacoes a curva sai toda classe C — pior que nao mostrar.
  if (erroMovimentos) {
    return (
      <Card className="glass-card">
        <CardContent className="p-0">
          <EmptyState
            variant="error"
            size="sm"
            title="Curva ABC indisponível"
            description="As movimentações de estoque não foram lidas, então a classificação sairia errada."
            action={{ label: "Tentar de novo", onClick: () => recarregarMovimentos() }}
          />
        </CardContent>
      </Card>
    );
  }

  const classes: ClasseAbc[] = ['A', 'B', 'C'];

  return (
    <div className="space-y-4">
      <Card className="glass-card">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Curva ABC de estoque
            </CardTitle>
            <CardDescription>
              Classificação pelo valor consumido no período
              {resumo.totalValorConsumido > 0 && (
                <> — {formatarMoeda(resumo.totalValorConsumido)} em {resumo.linhas.length} itens ativos</>
              )}
            </CardDescription>
          </div>
          <Select value={periodo} onValueChange={setPeriodo}>
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODOS.map((p) => (
                <SelectItem key={p.valor} value={p.valor}>{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          {resumo.semConsumo ? (
            <Alert>
              <Info className="h-4 w-4" />
              <AlertTitle>Sem saídas de material no período</AlertTitle>
              <AlertDescription>
                A curva ABC usa os movimentos de saída (OUT) do estoque. Nenhum item teve saída nos
                últimos {resumo.diasPeriodo} dias, então não há como classificar consumo —
                todos os itens ativos aparecem como classe C.
              </AlertDescription>
            </Alert>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              {classes.map((classe) => (
                <div key={classe} className={`rounded-lg border p-4 ${CORES[classe]}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-2xl font-bold">Classe {classe}</span>
                    <Badge variant="outline">{resumo.porClasse[classe].itens} itens</Badge>
                  </div>
                  <p className="mt-2 text-lg font-semibold">
                    {formatarMoeda(resumo.porClasse[classe].valor)}
                  </p>
                  <p className="text-xs">
                    {resumo.porClasse[classe].percentual.toFixed(1)}% do valor consumido
                  </p>
                  <p className="mt-2 text-xs opacity-80">{DESCRICAO[classe]}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardContent className="p-0">
          <div className="max-h-[520px] overflow-auto">
            <Table caption="Itens da curva ABC">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">ABC</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Consumido</TableHead>
                  <TableHead className="text-right">Valor consumido</TableHead>
                  <TableHead className="text-right">%</TableHead>
                  <TableHead className="text-right">Acumulado</TableHead>
                  <TableHead className="text-right">Estoque atual</TableHead>
                  <TableHead className="text-right">Cobertura</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {resumo.linhas.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                      <PackageX className="mx-auto mb-2 h-6 w-6" />
                      Nenhum item ativo no estoque.
                    </TableCell>
                  </TableRow>
                ) : (
                  resumo.linhas.map((linha) => (
                    <TableRow key={linha.itemId}>
                      <TableCell>
                        <span className={`inline-flex h-6 w-6 items-center justify-center rounded border text-xs font-bold ${CORES[linha.classe]}`}>
                          {linha.classe}
                        </span>
                      </TableCell>
                      <TableCell className="font-medium">
                        {linha.nome}
                        <span className="ml-2 text-xs text-muted-foreground">{linha.categoria}</span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatarNumero(linha.quantidadeConsumida)} {linha.unidade}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatarMoeda(linha.valorConsumido)}</TableCell>
                      <TableCell className="text-right tabular-nums">{linha.percentual.toFixed(1)}%</TableCell>
                      <TableCell className="text-right tabular-nums">{linha.percentualAcumulado.toFixed(1)}%</TableCell>
                      <TableCell className="text-right tabular-nums">{formatarNumero(linha.estoqueAtual)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {linha.coberturaDias === null
                          ? <span className="text-muted-foreground">sem consumo</span>
                          : `${Math.round(linha.coberturaDias)} d`}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
