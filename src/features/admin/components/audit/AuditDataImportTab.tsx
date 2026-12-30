import { useEffect, useRef, useState } from 'react';
import { Upload, FileSpreadsheet, AlertTriangle, CheckCircle2, Download } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  useDataImport, buildFailedRowsCsv, type ImportColumnSpec,
} from '@/features/admin/hooks/useDataImport';
import { toast } from 'sonner';

const IGNORE_VALUE = '__ignorar__';

/**
 * Whitelist do ponto de integração: o hook `useDataImport` aceita qualquer
 * tabela do schema, então a tela fixa o destino em duas — `lot_components` e
 * `lot_quality_inspections`, as tabelas de lote que esta aba de auditoria
 * cobre. As duas têm trigger `audit_trigger_func` (`audit_lot_components` e
 * `audit_lot_quality_inspections`), então cada linha importada entra na trilha
 * com o autor da sessão; o trigger NÃO é o critério da escolha: em produção
 * seis tabelas o têm (`jobs`, `lot_components`, `lot_quality_inspections`,
 * `packaging_defects`, `packaging_task_checklist`, `packaging_tasks`).
 *
 * O que a RLS de escrita exige hoje nessas duas tabelas NÃO é igual:
 * - `lot_components`: só a policy `Coordinators can manage lot components`
 *   (ALL) cobre INSERT — exige coordinator ou manager.
 * - `lot_quality_inspections`: além da policy de coordinator, a policy
 *   permissiva `Active roles can manage inspections` (ALL,
 *   `has_any_active_role()`) também libera INSERT — hoje qualquer usuário com
 *   papel ativo grava aqui. A PR #437 restringe esse INSERT a
 *   coordinator/manager/admin; até ela entrar, a importação nesta tabela está
 *   aberta a qualquer papel ativo. Em ambos os casos a trilha registra quem foi.
 *
 * `id` e `created_at` ficam fora do mapeamento: são gerados pelo banco. O tipo
 * de cada coluna vai junto porque o hook converte a célula pelo tipo e recusa
 * a linha que não converte (nada de string vazia em coluna numérica ou uuid).
 */
const IMPORT_TABLES = [
  {
    name: 'lot_components' as const,
    label: 'Componentes de lote (lot_components)',
    columns: [
      { name: 'lot_id', type: 'uuid', notNull: true },
      { name: 'component_name', type: 'text', notNull: true },
      { name: 'quantity_used', type: 'numeric' },
      { name: 'unit', type: 'text' },
      { name: 'component_lot_id', type: 'uuid' },
      { name: 'material_id', type: 'uuid' },
      { name: 'supplier', type: 'text' },
      { name: 'batch_number', type: 'text' },
      { name: 'notes', type: 'text' },
    ] satisfies ImportColumnSpec[],
  },
  {
    name: 'lot_quality_inspections' as const,
    label: 'Inspeções de qualidade (lot_quality_inspections)',
    columns: [
      { name: 'lot_id', type: 'uuid', notNull: true },
      { name: 'inspection_type', type: 'text', notNull: true },
      { name: 'result', type: 'text', notNull: true },
      { name: 'sample_size', type: 'integer' },
      { name: 'defects_found', type: 'integer' },
      { name: 'inspector_name', type: 'text' },
      { name: 'inspected_at', type: 'timestamp' },
      { name: 'notes', type: 'text' },
    ] satisfies ImportColumnSpec[],
  },
];

type ImportTableName = (typeof IMPORT_TABLES)[number]['name'];

export function AuditDataImportTab() {
  const [tableName, setTableName] = useState<ImportTableName>(IMPORT_TABLES[0].name);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const target = IMPORT_TABLES.find(t => t.name === tableName) ?? IMPORT_TABLES[0];
  const {
    preview, file, parseFile, updateColumnMapping, executeImport, reset, isImporting, importResult,
  } = useDataImport(tableName, target.columns);

  const mapeadas = preview?.columns.filter(c => c.mappedTo !== null).map(c => c.mappedTo) ?? [];
  const faltando = target.columns
    .filter(c => c.notNull && !mapeadas.includes(c.name))
    .map(c => c.name);
  const podeImportar = (preview?.totalRows ?? 0) > 0 && faltando.length === 0;

  const limpar = () => {
    reset();
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // O hook descarta o preview depois de gravar (guarda contra reimportar o
  // mesmo CSV com um segundo clique). Limpa também o input: sem isso,
  // reescolher o mesmo arquivo não dispara `change` e a tela fica travada.
  useEffect(() => {
    if (!preview && fileInputRef.current) fileInputRef.current.value = '';
  }, [preview]);

  const handleTableChange = (value: string) => {
    setTableName(value as ImportTableName);
    limpar();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selecionado = event.target.files?.[0];
    if (!selecionado) return;
    try {
      const parsed = await parseFile(selecionado);
      if (parsed.totalRows === 0) {
        toast.error('O arquivo não tem linhas de dados além do cabeçalho.');
      }
    } catch {
      toast.error('Não foi possível ler o arquivo CSV selecionado.');
    }
  };

  const handleConfirmImport = () => {
    setConfirmOpen(false);
    executeImport();
  };

  // Devolve as linhas recusadas em CSV para o usuário corrigir e reenviar só
  // elas: sem isso a única saída seria subir o arquivo inteiro de novo,
  // duplicando o que já entrou (estas tabelas não têm chave única).
  const baixarLinhasQueFalharam = () => {
    const conteudo = importResult && buildFailedRowsCsv(importResult);
    if (!conteudo) return;
    const url = URL.createObjectURL(new Blob([conteudo], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `linhas-que-falharam-${target.name}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card className="glass-card">
      <CardHeader>
        <CardTitle className="text-sm font-bold flex items-center gap-2">
          <Upload className="h-4 w-4" />
          Importação de Dados (CSV)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <p className="text-xs text-muted-foreground">
          A importação grava direto em produção. Cada linha importada fica registrada nesta
          trilha de auditoria, com o seu usuário como autor.
        </p>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="import-table">Tabela de destino</Label>
            <Select value={tableName} onValueChange={handleTableChange}>
              <SelectTrigger id="import-table" aria-label="Tabela de destino">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {IMPORT_TABLES.map(t => (
                  <SelectItem key={t.name} value={t.name}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="import-file">Arquivo CSV</Label>
            <Input
              id="import-file"
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              disabled={isImporting}
            />
          </div>
        </div>

        {!preview && (
          <div className="text-sm text-muted-foreground text-center py-12 border border-dashed border-border rounded-md">
            Nenhum arquivo carregado. Selecione um CSV com cabeçalho para mapear as colunas.
          </div>
        )}

        {preview && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant="outline" className="font-mono text-[10px]">
                <FileSpreadsheet className="h-3 w-3 mr-1" />
                {file?.name}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {preview.totalRows} linha(s) de dados · {preview.headers.length} coluna(s)
              </span>
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={limpar} disabled={isImporting}>
                Limpar
              </Button>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                Mapeamento de colunas
              </p>
              <div className="grid gap-3 md:grid-cols-2">
                {preview.columns.map(column => (
                  <div key={column.index} className="flex items-center gap-2">
                    <span className="text-xs font-mono truncate flex-1" title={column.header}>
                      {column.header || `(coluna ${column.index + 1})`}
                    </span>
                    <Select
                      value={column.mappedTo ?? IGNORE_VALUE}
                      onValueChange={(value) =>
                        updateColumnMapping(column.index, value === IGNORE_VALUE ? null : value)
                      }
                    >
                      <SelectTrigger
                        className="w-[200px] h-8 text-xs"
                        aria-label={`Destino da coluna ${column.header || column.index + 1}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={IGNORE_VALUE}>Ignorar</SelectItem>
                        {target.columns.map(dest => (
                          <SelectItem key={dest.name} value={dest.name}>{dest.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>

            {preview.rows.length > 0 && (
              <div className="overflow-x-auto">
                <Table caption="Pre-visualizacao dos dados de importacao">
                  <TableHeader>
                    <TableRow>
                      {preview.headers.map((header, idx) => (
                        <TableHead key={idx} className="text-[10px] uppercase">{header}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.rows.map((row, rowIdx) => (
                      <TableRow key={rowIdx}>
                        {preview.headers.map((_, colIdx) => (
                          <TableCell key={colIdx} className="text-xs font-mono">{row[colIdx] ?? ''}</TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {faltando.length > 0 && (
              <div className="text-xs text-warning flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5" />
                Mapeie as colunas obrigatórias: {faltando.join(', ')}.
              </div>
            )}

            <Button
              className="gap-2"
              onClick={() => setConfirmOpen(true)}
              disabled={!podeImportar || isImporting}
            >
              <Upload className="h-4 w-4" />
              {isImporting ? 'Importando...' : `Importar ${preview.totalRows} linha(s)`}
            </Button>
          </section>
        )}

        {importResult && (
          <section className="space-y-2 border-t border-border/60 pt-4">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              Resultado da importação
            </p>
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <span className="flex items-center gap-1 text-success">
                <CheckCircle2 className="h-4 w-4" /> {importResult.imported} importada(s)
              </span>
              <span className={importResult.failed > 0 ? 'text-destructive' : 'text-muted-foreground'}>
                {importResult.failed} falha(s)
              </span>
            </div>
            {importResult.errors.length > 0 && (
              <>
                <ul className="text-xs text-destructive space-y-1">
                  {importResult.errors.slice(0, 5).map((erro, idx) => (
                    <li key={idx}>Linha {erro.row + 1}: {erro.error}</li>
                  ))}
                  {importResult.errors.length > 5 && (
                    <li>… e mais {importResult.errors.length - 5} linha(s) no CSV abaixo.</li>
                  )}
                </ul>
                <p className="text-xs text-muted-foreground">
                  Corrija e reenvie <strong>só este arquivo</strong>. Subir o CSV completo outra vez
                  insere de novo as {importResult.imported} linha(s) que já entraram.
                </p>
                <Button variant="outline" size="sm" className="gap-2 h-8 text-xs" onClick={baixarLinhasQueFalharam}>
                  <Download className="h-3.5 w-3.5" />
                  Baixar CSV das {importResult.errors.length} linha(s) que falharam
                </Button>
              </>
            )}
          </section>
        )}
      </CardContent>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar importação em produção</AlertDialogTitle>
            <AlertDialogDescription>
              {preview?.totalRows ?? 0} linha(s) serão inseridas em <strong>{target.name}</strong> no
              banco de produção. A operação não tem desfazer automático e cada linha será registrada
              na trilha de auditoria com o seu usuário.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmImport}>Importar agora</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
