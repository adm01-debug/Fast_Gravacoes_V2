import { useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, CheckCircle2, FileUp, RotateCcw, Upload } from 'lucide-react';
import { useDataImport } from '@/features/admin/hooks/useDataImport';
import { useAuth, useRBAC } from '@/features/auth';
import type { Database } from '@/integrations/supabase/types';

type TableName = keyof Database['public']['Tables'];

const UNMAPPED = '__ignorar__';

/** Colunas mapeaveis por tabela: so as colunas reais, para o CSV nao gravar lixo. */
const IMPORTABLE_TABLES: Array<{ value: TableName; label: string; columns: string[] }> = [
  {
    value: 'inventory_items',
    label: 'Itens de inventário',
    columns: ['name', 'category', 'unit', 'current_stock', 'min_stock_level', 'location', 'price_per_unit', 'specification'],
  },
  {
    value: 'machines',
    label: 'Máquinas',
    columns: ['name', 'code', 'technique_id', 'is_active'],
  },
];

/**
 * Etapa 290 (FUN-09): `useDataImport` estava pronto e sem tela. A tela de
 * auditoria — onde fica a exportação — passa a ter a importação, com
 * confirmação explícita porque escreve no banco.
 */
export function AuditDataImportPanel() {
  const { isAdmin } = useRBAC();
  const { user } = useAuth();
  const [tableName, setTableName] = useState<TableName>('inventory_items');
  const [confirmed, setConfirmed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { preview, parseFile, updateColumnMapping, executeImport, reset, isImporting, importResult } = useDataImport(tableName);

  const selected = IMPORTABLE_TABLES.find((t) => t.value === tableName);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setConfirmed(false);
    await parseFile(file);
  };

  const mappedCount = preview?.columns.filter((c) => c.mappedTo).length ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileUp className="h-5 w-5 text-primary" />
          Importar dados por CSV
        </CardTitle>
        <CardDescription>
          A planilha usa a primeira linha como cabeçalho. Delimitador aceito: vírgula ou ponto e vírgula.
          A importação grava direto no banco: confira o mapeamento antes de confirmar.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!isAdmin && (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Somente administradores</AlertTitle>
            <AlertDescription>Você pode visualizar a prévia, mas a importação é bloqueada pelo banco.</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <Select
            value={tableName}
            onValueChange={(value) => {
              setTableName(value as TableName);
              reset();
              setConfirmed(false);
            }}
          >
            <SelectTrigger className="sm:w-64">
              <SelectValue placeholder="Tabela de destino" />
            </SelectTrigger>
            <SelectContent>
              {IMPORTABLE_TABLES.map((table) => (
                <SelectItem key={table.value} value={table.value}>{table.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(event) => { void handleFile(event.target.files?.[0]); }}
          />
          <Button variant="outline" onClick={() => inputRef.current?.click()}>
            <Upload className="h-4 w-4 mr-2" />
            Selecionar arquivo
          </Button>
          {preview && (
            <Button variant="ghost" onClick={() => { reset(); setConfirmed(false); }}>
              <RotateCcw className="h-4 w-4 mr-2" />
              Limpar
            </Button>
          )}
        </div>

        {preview && preview.columns.length > 0 && (
          <>
            <div className="space-y-2">
              <p className="text-sm font-medium">
                Mapeie as colunas do arquivo para {selected?.label ?? 'a tabela'} ({preview.totalRows} linha(s))
              </p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {preview.columns.map((column) => (
                  <div key={column.index} className="flex items-center gap-2">
                    <Badge variant="outline" className="max-w-[45%] truncate" title={column.header}>{column.header}</Badge>
                    <Select
                      value={column.mappedTo ?? UNMAPPED}
                      onValueChange={(value) => updateColumnMapping(column.index, value === UNMAPPED ? null : value)}
                    >
                      <SelectTrigger className="h-8 flex-1">
                        <SelectValue placeholder="Ignorar" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={UNMAPPED}>Ignorar coluna</SelectItem>
                        {(selected?.columns ?? []).map((target) => (
                          <SelectItem key={target} value={target}>{target}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded-md border">
              <Table caption="Pre-visualizacao dos dados de importacao">
                <TableHeader>
                  <TableRow>
                    {preview.columns.map((column) => (
                      <TableHead key={column.index}>{column.header}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.rows.map((row, rowIndex) => (
                    <TableRow key={rowIndex}>
                      {row.map((cell, cellIndex) => (
                        <TableCell key={cellIndex} className="max-w-[220px] truncate" title={cell}>{cell}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                  {preview.rows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={preview.columns.length} className="text-center text-muted-foreground py-6">
                        O arquivo tem cabeçalho mas nenhuma linha de dados.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <p className="text-xs text-muted-foreground">Prévia das 10 primeiras linhas de {preview.totalRows}.</p>

            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Confirmação necessária</AlertTitle>
              <AlertDescription className="space-y-3">
                <p>
                  {mappedCount} coluna(s) mapeada(s). {preview.totalRows} linha(s) serão gravadas em
                  {' '}<strong>{selected?.label ?? tableName}</strong>.
                </p>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                    className="h-4 w-4"
                  />
                  Confirmo a importação e o registro do meu usuário na trilha de auditoria.
                </label>
                <Button onClick={executeImport} disabled={!confirmed || !isAdmin || isImporting || mappedCount === 0}>
                  <FileUp className="h-4 w-4 mr-2" />
                  {isImporting ? 'Importando…' : 'Importar agora'}
                </Button>
                {user?.email && <p className="text-xs text-muted-foreground">Conta: {user.email}</p>}
              </AlertDescription>
            </Alert>
          </>
        )}

        {importResult && (
          <Alert>
            {importResult.failed > 0 ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            <AlertTitle>
              {importResult.imported} importado(s), {importResult.failed} com falha
            </AlertTitle>
            <AlertDescription>
              {importResult.errors.length > 0 ? (
                <ul className="text-xs space-y-1 mt-2">
                  {importResult.errors.slice(0, 5).map((entry) => (
                    <li key={entry.row}>Linha {entry.row + 1}: {entry.error}</li>
                  ))}
                </ul>
              ) : (
                'Todas as linhas do arquivo foram gravadas.'
              )}
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}