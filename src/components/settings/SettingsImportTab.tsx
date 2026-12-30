import { useMemo, useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Upload, FileDown, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import {
  useDataImport,
  buildFailedRowsCsv,
  type ImportColumnSpec,
  type ImportPreview,
} from '@/features/admin/hooks/useDataImport';
import type { Database } from '@/integrations/supabase/types';

type TableName = keyof Database['public']['Tables'];

const SEM_MAPEAMENTO = '__nenhum__';

interface ImportTarget {
  table: TableName;
  label: string;
  description: string;
  specs: ImportColumnSpec[];
}

/**
 * Tabelas que já tinham o hook de importação escrito e nunca ganharam tela
 * (#160/#186/#217). Só entram aqui as que aceitam inserção em lote com as
 * colunas abaixo — a lista cresce quando outra tabela tiver spec confiável.
 */
const TARGETS: ImportTarget[] = [
  {
    table: 'jobs',
    label: 'Jobs (ordens de produção)',
    description: 'Colunas obrigatórias: order_number, client, product, quantity, technique_id.',
    specs: [
      { name: 'order_number', type: 'text', notNull: true },
      { name: 'client', type: 'text', notNull: true },
      { name: 'product', type: 'text', notNull: true },
      { name: 'quantity', type: 'integer', notNull: true },
      { name: 'technique_id', type: 'uuid', notNull: true },
      { name: 'priority', type: 'text' },
      { name: 'status', type: 'text' },
      { name: 'scheduled_date', type: 'date' },
      { name: 'start_time', type: 'timestamp' },
      { name: 'end_time', type: 'timestamp' },
      { name: 'estimated_duration', type: 'integer' },
      { name: 'produced_quantity', type: 'integer' },
      { name: 'lost_pieces', type: 'integer' },
      { name: 'notes', type: 'text' },
      { name: 'external_ref', type: 'text' },
    ],
  },
  {
    table: 'machines',
    label: 'Máquinas',
    description: 'Colunas obrigatórias: code, name, technique_id.',
    specs: [
      { name: 'code', type: 'text', notNull: true },
      { name: 'name', type: 'text', notNull: true },
      { name: 'technique_id', type: 'uuid', notNull: true },
      { name: 'is_active', type: 'text' },
    ],
  },
];

export function SettingsImportTab() {
  const [targetIndex, setTargetIndex] = useState(0);
  const target = TARGETS[targetIndex];
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-4">
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-primary" />
            Importar Dados (CSV)
          </CardTitle>
          <CardDescription>
            Suba um arquivo, confira como cada coluna foi mapeada e importe. Linhas recusadas são
            devolvidas num CSV só com elas, para corrigir e reenviar sem duplicar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="import-target">Destino</Label>
            <Select
              value={String(targetIndex)}
              onValueChange={(v) => {
                setTargetIndex(Number(v));
                if (inputRef.current) inputRef.current.value = '';
              }}
            >
              <SelectTrigger id="import-target" className="w-full md:w-80">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TARGETS.map((t, i) => (
                  <SelectItem key={t.table} value={String(i)}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground">{target.description}</p>
          </div>
        </CardContent>
      </Card>

      {/* key remonta o importador ao trocar de destino: o preview de um CSV de
          jobs não pode ser reaproveitado numa importação de máquinas. */}
      <ImportPanel key={target.table} target={target} inputRef={inputRef} />
    </div>
  );
}

function MappingAndPreview({
  preview,
  target,
  usedTargets,
  isImporting,
  onMap,
  onImport,
}: {
  preview: ImportPreview;
  target: ImportTarget;
  usedTargets: Set<string>;
  isImporting: boolean;
  onMap: (columnIndex: number, mappedTo: string | null) => void;
  onImport: () => void;
}) {
  return (
    <>
      <div className="grid gap-3 md:grid-cols-2">
        {preview.columns.map((col) => (
          <div key={col.index} className="space-y-1">
            <Label htmlFor={`map-${col.index}`} className="text-sm">
              Coluna do arquivo: <span className="font-mono">{col.header}</span>
            </Label>
            <Select
              value={col.mappedTo ?? SEM_MAPEAMENTO}
              onValueChange={(v) => onMap(col.index, v === SEM_MAPEAMENTO ? null : v)}
            >
              <SelectTrigger id={`map-${col.index}`} aria-label={`Destino da coluna ${col.header}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM_MAPEAMENTO}>— não importar —</SelectItem>
                {target.specs.map((spec) => (
                  <SelectItem
                    key={spec.name}
                    value={spec.name}
                    disabled={usedTargets.has(spec.name) && col.mappedTo !== spec.name}
                  >
                    {spec.name}{spec.notNull ? ' *' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-md border">
        <Table caption="Pre-visualizacao dos dados importados">
          <TableHeader>
            <TableRow>
              {preview.headers.map((h, i) => (
                <TableHead key={i}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {preview.rows.map((row, ri) => (
              <TableRow key={ri}>
                {preview.headers.map((_, ci) => (
                  <TableCell key={ci} className="text-sm">
                    {row[ci] ?? ''}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Button onClick={onImport} disabled={isImporting || usedTargets.size === 0}>
        {isImporting ? (
          <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Importando…</>
        ) : (
          <><Upload className="h-4 w-4 mr-2" />Importar {preview.totalRows} linha(s)</>
        )}
      </Button>
    </>
  );
}

function ImportPanel({
  target,
  inputRef,
}: {
  target: ImportTarget;
  inputRef: React.RefObject<HTMLInputElement>;
}) {
  const importer = useDataImport(target.table, target.specs);
  const [fileName, setFileName] = useState<string | null>(null);

  const usedTargets = useMemo(
    () => new Set((importer.preview?.columns ?? []).map((c) => c.mappedTo).filter(Boolean) as string[]),
    [importer.preview],
  );

  const preview = importer.preview;
  const resultado = importer.importResult;
  const csvFalhas = resultado ? buildFailedRowsCsv(resultado) : null;

  const baixarFalhas = () => {
    if (!csvFalhas) return;
    const blob = new Blob([csvFalhas], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `falhas-${target.table}-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="text-base">1. Escolha o arquivo</CardTitle>
          <CardDescription>CSV com cabeçalho, separado por ponto e vírgula ou vírgula.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <input
            ref={inputRef}
            id="import-file"
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setFileName(f.name);
              await importer.parseFile(f);
            }}
          />
          <Button variant="outline" onClick={() => inputRef.current?.click()}>
            <Upload className="h-4 w-4 mr-2" />
            Selecionar CSV
          </Button>
          {fileName && (
            <p className="text-sm text-muted-foreground">
              {fileName}
              {preview && ` · ${preview.totalRows} linha(s) de dados`}
            </p>
          )}
        </CardContent>
      </Card>

      {preview && (
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="text-base">2. Confira o mapeamento</CardTitle>
            <CardDescription>
              A prévia mostra as 10 primeiras linhas. Coluna sem destino fica de fora.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <MappingAndPreview
              preview={preview}
              target={target}
              usedTargets={usedTargets}
              isImporting={importer.isImporting}
              onMap={importer.updateColumnMapping}
              onImport={importer.executeImport}
            />
          </CardContent>
        </Card>
      )}
      {resultado && (
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              {resultado.failed === 0 ? (
                <CheckCircle2 className="h-5 w-5 text-success" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-warning" />
              )}
              Resultado da importação
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">Total: {resultado.totalRows}</Badge>
              <Badge className="bg-success text-success-foreground">Importados: {resultado.imported}</Badge>
              {resultado.failed > 0 && (
                <Badge variant="destructive">Falharam: {resultado.failed}</Badge>
              )}
            </div>

            {resultado.failed > 0 && (
              <>
                <Alert>
                  <AlertTitle>Linhas recusadas</AlertTitle>
                  <AlertDescription>
                    Baixe o arquivo abaixo, corrija as linhas e reenvie só ele — subir o arquivo
                    original de novo duplica o que já entrou.
                  </AlertDescription>
                </Alert>
                <Button variant="outline" onClick={baixarFalhas} disabled={!csvFalhas}>
                  <FileDown className="h-4 w-4 mr-2" />
                  Baixar CSV das linhas que falharam
                </Button>
                <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-3">
                  {resultado.errors.slice(0, 50).map((e) => (
                    <p key={e.row} className="text-sm">
                      <span className="font-mono text-muted-foreground">linha {e.row + 2}:</span>{' '}
                      {e.error}
                    </p>
                  ))}
                  {resultado.errors.length > 50 && (
                    <p className="text-sm text-muted-foreground">
                      … e mais {resultado.errors.length - 50} linha(s). Use o CSV para ver todas.
                    </p>
                  )}
                </div>
              </>
            )}

            <Button variant="ghost" onClick={() => { importer.reset(); setFileName(null); }}>
              Importar outro arquivo
            </Button>
          </CardContent>
        </Card>
      )}
    </>
  );
}
