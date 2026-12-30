import { useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, CheckCircle2, Download, FileUp, RotateCcw, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useDataImport, buildFailedRowsCsv, type ImportColumnSpec } from '@/features/admin/hooks/useDataImport';
import { useAuth, useRBAC } from '@/features/auth';
import { useTechniques, type Technique } from '@/features/jobs';
import type { Database } from '@/integrations/supabase/types';

type TableName = keyof Database['public']['Tables'];

const UNMAPPED = '__ignorar__';

/** Colunas mapeaveis por tabela: so as colunas reais, para o CSV nao gravar lixo. */
const IMPORTABLE_TABLES: Array<{ value: TableName; label: string; columns: ImportColumnSpec[] }> = [
  {
    value: 'inventory_items',
    label: 'Itens de inventário',
    columns: [
      { name: 'name', type: 'text', notNull: true },
      { name: 'category', type: 'text', notNull: true },
      { name: 'unit', type: 'text', notNull: true },
      { name: 'current_stock', type: 'numeric' },
      { name: 'min_stock_level', type: 'numeric' },
      { name: 'location', type: 'text' },
      { name: 'price_per_unit', type: 'numeric' },
      { name: 'specification', type: 'text' },
    ],
  },
  {
    value: 'machines',
    label: 'Máquinas',
    columns: [
      { name: 'name', type: 'text', notNull: true },
      { name: 'code', type: 'text', notNull: true },
      { name: 'technique_id', type: 'text', notNull: true },
      { name: 'is_active', type: 'boolean' },
    ],
  },
];

const semAcento = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** A planilha pode trazer o nome da técnica; a coluna guarda o id. */
function resolverTecnica(tecnicas: Technique[], raw: string): { value: string } | { error: string } {
  const alvo = semAcento(raw);
  const porId = tecnicas.filter((t) => semAcento(t.id) === alvo);
  const achadas = porId.length
    ? porId
    : tecnicas.filter((t) => [t.name, t.short_name].some((nome) => semAcento(nome) === alvo));
  if (achadas.length === 1) return { value: achadas[0].id };
  return {
    error: achadas.length
      ? `"${raw}" serve para mais de uma técnica: informe o id`
      : `técnica "${raw}" não encontrada`,
  };
}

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
  const { data: techniques = [], isLoading: carregandoTecnicas, isError: erroTecnicas } = useTechniques();
  const selected = IMPORTABLE_TABLES.find((t) => t.value === tableName);
  const specs = (selected?.columns ?? []).map((spec) =>
    spec.name === 'technique_id'
      ? { ...spec, converter: (raw: string) => resolverTecnica(techniques, raw) }
      : spec,
  );
  const { preview, parseFile, updateColumnMapping, executeImport, reset, isImporting, importResult } = useDataImport(tableName, specs);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setConfirmed(false);
    try {
      const { headers, totalRows } = await parseFile(file);
      if (headers.length === 0) toast.error('O arquivo está vazio.');
      else if (totalRows === 0) toast.error('O arquivo tem cabeçalho, mas nenhuma linha de dados.');
    } catch {
      toast.error('Não foi possível ler o arquivo CSV selecionado.');
    }
  };

  const baixarFalhas = () => {
    const conteudo = importResult && buildFailedRowsCsv(importResult);
    if (!conteudo) return;
    const url = URL.createObjectURL(new Blob(['\uFEFF', conteudo], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `linhas-que-falharam-${tableName}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const mappedCount = preview?.columns.filter((c) => c.mappedTo).length ?? 0;
  const faltando = specs
    .filter((spec) => spec.notNull && !preview?.columns.some((c) => c.mappedTo === spec.name))
    .map((spec) => spec.name);
  const semTecnicas = tableName === 'machines' && techniques.length === 0;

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
            <AlertDescription>Você pode visualizar a prévia, mas só administradores importam por esta tela.</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <Select
            value={tableName}
            disabled={isImporting}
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
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Sem limpar, escolher o mesmo arquivo de novo não dispara `change`.
              event.target.value = '';
              void handleFile(file);
            }}
          />
          <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={isImporting}>
            <Upload className="h-4 w-4 mr-2" />
            Selecionar arquivo
          </Button>
          {preview && (
            <Button variant="ghost" onClick={() => { reset(); setConfirmed(false); }} disabled={isImporting}>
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
                        {specs.map((spec) => (
                          <SelectItem key={spec.name} value={spec.name}>{spec.name}{spec.notNull ? ' *' : ''}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">* obrigatória.</p>
              {tableName === 'machines' && techniques.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Em technique_id, informe o nome ou o id da técnica ({techniques.map((t) => t.name).join(', ')}).
                  Em is_active, use sim ou não.
                </p>
              )}
              {faltando.length > 0 && (
                <p className="text-xs text-warning">Mapeie as colunas obrigatórias: {faltando.join(', ')}.</p>
              )}
              {semTecnicas && (
                <p className="text-xs text-warning">
                  {carregandoTecnicas
                    ? 'Carregando as técnicas cadastradas…'
                    : erroTecnicas
                      ? 'Não foi possível carregar as técnicas. Recarregue a página para importar máquinas.'
                      : 'Nenhuma técnica cadastrada: cadastre uma antes de importar máquinas.'}
                </p>
              )}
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
                  Confirmo a importação. Ela grava direto em produção e não tem desfazer automático.
                </label>
                <Button
                  onClick={executeImport}
                  disabled={!confirmed || !isAdmin || isImporting || preview.totalRows === 0 || faltando.length > 0 || semTecnicas}
                >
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
                    <li key={entry.row}>Linha {entry.row + 2}: {entry.error}</li>
                  ))}
                  {importResult.errors.length > 5 && <li>… e mais {importResult.errors.length - 5}</li>}
                </ul>
              ) : (
                'Todas as linhas do arquivo foram gravadas.'
              )}
              {importResult.errors.length > 0 && (
                <Button variant="outline" size="sm" className="mt-3" onClick={baixarFalhas}>
                  <Download className="h-4 w-4 mr-2" />
                  Baixar CSV das linhas que falharam
                </Button>
              )}
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}