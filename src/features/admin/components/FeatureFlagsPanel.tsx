import { useId, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ToggleLeft, Loader2, Plus } from 'lucide-react';
import { useFeatureFlags } from '../hooks/useFeatureFlags';

/**
 * Painel das feature flags de runtime (tabela public.feature_flags).
 *
 * Antes disso a tabela tinha leitura pelo hook e nenhuma tela: ligar ou desligar
 * uma flag exigia acesso direto ao banco. As regras `rules` (JSONB) continuam
 * servidas pela mesma linha e sao exibidas quando presentes.
 */
export function FeatureFlagsPanel() {
  const { flags, isLoading, setFlag, isUpdating, createFlag, isCreating } = useFeatureFlags();
  const campoUid = useId();
  const [novaFlag, setNovaFlag] = useState('');
  const [novaDescricao, setNovaDescricao] = useState('');
  const [novaLigada, setNovaLigada] = useState(true);

  // O menu le as flags pela mesma query (['feature-flags']): desligar aqui
  // invalida a query e o item do menu some sem recarregar a pagina.
  const cadastrar = () => {
    const nome = novaFlag.trim();
    if (!nome) return;
    createFlag({ name: nome, description: novaDescricao, enabled: novaLigada });
    setNovaFlag('');
    setNovaDescricao('');
    setNovaLigada(true);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-bold flex items-center gap-2">
          <ToggleLeft className="h-4 w-4 text-primary" />
          Feature Flags
          {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!isLoading && flags.length === 0 && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Nenhuma flag cadastrada em feature_flags.
          </p>
        )}
        <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
          <p className="text-xs font-medium">Cadastrar flag</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="space-y-1 flex-1">
              <Label htmlFor={`${campoUid}-nome`} className="text-[11px] text-muted-foreground">
                Nome (ex.: gamification)
              </Label>
              <Input
                id={`${campoUid}-nome`}
                value={novaFlag}
                onChange={(e) => setNovaFlag(e.target.value)}
                placeholder="nome_da_flag"
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1 flex-1">
              <Label htmlFor={`${campoUid}-descricao`} className="text-[11px] text-muted-foreground">
                Descrição
              </Label>
              <Input
                id={`${campoUid}-descricao`}
                value={novaDescricao}
                onChange={(e) => setNovaDescricao(e.target.value)}
                placeholder="O que esta flag controla"
                className="h-8 text-xs"
              />
            </div>
            <Button
              size="sm"
              className="sm:mt-5 h-8"
              onClick={cadastrar}
              disabled={!novaFlag.trim() || isCreating}
            >
              <Plus className="h-4 w-4 mr-1" />
              Cadastrar
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id={`${campoUid}-ligada`}
              checked={novaLigada}
              onCheckedChange={setNovaLigada}
              aria-label="Cadastrar flag já ligada"
            />
            <Label htmlFor={`${campoUid}-ligada`} className="text-[11px] text-muted-foreground">
              Já entra ligada
            </Label>
          </div>
        </div>
        <ul className="divide-y">
          {flags.map((flag) => {
            const regras = flag.rules && Object.keys(flag.rules).length > 0;
            return (
              <li key={flag.id} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm">{flag.name}</span>
                    {regras && <Badge variant="outline" className="text-[10px]">regras</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">{flag.description ?? 'Sem descricao'}</p>
                </div>
                <Switch
                  checked={flag.is_enabled}
                  disabled={isUpdating}
                  onCheckedChange={(v) => setFlag(flag.name, v)}
                  aria-label={`Ativar ${flag.name}`}
                />
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}