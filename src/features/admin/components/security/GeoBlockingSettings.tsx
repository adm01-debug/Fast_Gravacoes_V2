import { useState, useId } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Globe,
  Plus,
  Trash2,
  ShieldCheck,
  ShieldOff,
  AlertTriangle,
  History,
  MapPin
} from 'lucide-react';
import { useGeoBlockingSettings, useGeoBlockingRules, useGeoBlockingLogs, useUpdateGeoSettings, useAddCountryRule, useRemoveCountryRule, useToggleCountryRule, COMMON_COUNTRIES } from '@/features/admin/hooks/useGeoBlocking';
import type { GeoBlockingMode } from '@/features/admin/hooks/useGeoBlocking';
import { useAuth } from '@/features/auth';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { erroDeLimite, LIMITES_CONFIG, motivoSchema } from '@/lib/settingsLimits.schema';

const ROTULO_MODO: Record<GeoBlockingMode, string> = {
  blocklist: 'Lista negra (bloqueia só os países marcados)',
  allowlist: 'Lista branca (só os países marcados entram)',
};

const EXPLICACAO_MODO: Record<GeoBlockingMode, string> = {
  blocklist:
    'Lista negra: bloqueia apenas os países marcados como bloqueados na lista abaixo. Quem não estiver na lista continua entrando normalmente.',
  allowlist:
    'Lista branca: somente os países da lista abaixo entram no sistema. Todos os outros países são barrados, inclusive os que você nunca cadastrou.',
};

export function GeoBlockingSettings() {
  const campoUid = useId();
  const { isCoordinator } = useAuth();
  const { data: settings, isLoading: loadingSettings } = useGeoBlockingSettings();
  const { data: rules, isLoading: loadingRules } = useGeoBlockingRules();
  const { data: logs } = useGeoBlockingLogs();
  const updateSettings = useUpdateGeoSettings();
  const addCountry = useAddCountryRule();
  const removeCountry = useRemoveCountryRule();
  const toggleCountry = useToggleCountryRule();
  // A tabela lista as regras visiveis; a coluna "Permitido" alterna entre
  // liberar e bloquear sem remover a regra (o registro fica para auditoria).
  const toggleCountryRule = (ruleId: string, isAllowed: boolean) => {
    toggleCountry.mutate({ ruleId, isAllowed });
  };

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [reason, setReason] = useState('');

  // Todas as regras cadastradas: a tabela lista permitidos E bloqueados, senão
  // o país marcado como bloqueado some da tela sem como desfazer.
  const regras = rules ?? [];
  // Países permitidos (no modo allowlist, is_blocked=false significa permitido)
  const allowedCountries = regras.filter(r => !r.is_blocked || r.block_type === 'allow');

  // Modo gravado no banco; o padrão do banco é 'blocklist'.
  const modo: GeoBlockingMode = settings?.mode ?? 'blocklist';
  const temPaisBloqueado = rules?.some(r => r.is_blocked) ?? false;
  // Lista branca ligada sem nenhum país permitido barra todo mundo no login.
  const trancaTodoMundo = Boolean(settings?.is_enabled) && modo === 'allowlist' && allowedCountries.length === 0;
  // Lista negra ligada sem nenhum país bloqueado só não barra ninguém se o
  // login de IP sem país resolvido também passar: com "Bloquear Países
  // Desconhecidos" ligado a edge function barra esse IP nos dois modos
  // (check-login-lockout/index.ts:122-127).
  const naoBarraNinguem =
    Boolean(settings?.is_enabled) &&
    modo === 'blocklist' &&
    !temPaisBloqueado &&
    !settings?.block_unknown_countries;

  // Países disponíveis para adicionar
  const availableCountries = COMMON_COUNTRIES.filter(
    c => !rules?.some(r => r.country_code === c.code)
  );

  const handleAddCountry = async () => {
    const country = COMMON_COUNTRIES.find(c => c.code === selectedCountry);
    if (!country) return;
    const erro = erroDeLimite(motivoSchema, reason);
    if (erro) {
      toast.error(erro);
      return;
    }

    await addCountry.mutateAsync({
      countryCode: country.code,
      countryName: country.name,
      isAllowed: modo === 'allowlist',
      reason: reason || undefined
    });

    setSelectedCountry('');
    setReason('');
    setIsAddDialogOpen(false);
  };

  const handleRemoveCountry = async (ruleId: string) => {
    await removeCountry.mutateAsync(ruleId);
  };

  const handleToggleEnabled = async (enabled: boolean) => {
    await updateSettings.mutateAsync({ is_enabled: enabled });
  };

  const handleChangeMode = async (novoModo: GeoBlockingMode) => {
    if (novoModo === modo) return;
    // Ligar a lista branca sem nenhum país permitido derruba o login de todo
    // mundo, o dono incluído: não grava sem antes ter um país permitido.
    if (novoModo === 'allowlist' && allowedCountries.length === 0) {
      toast.error(
        'Marque como permitido ao menos um país da lista (ou cadastre um) antes de ligar a lista branca: sem isso ninguém entra no sistema.',
      );
      return;
    }
    await updateSettings.mutateAsync({ mode: novoModo });
  };

  const handleToggleBlockUnknown = async (block: boolean) => {
    await updateSettings.mutateAsync({ block_unknown_countries: block });
  };

  const handleToggleLogging = async (log: boolean) => {
    await updateSettings.mutateAsync({ log_blocked_attempts: log });
  };

  if (!isCoordinator) return null;
  if (loadingSettings || loadingRules) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          Carregando configurações...
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Configurações Gerais */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="h-5 w-5" />
              <div>
                <CardTitle>Bloqueio Geográfico</CardTitle>
                <CardDescription>
                  Controle de acesso baseado em localização geográfica
                </CardDescription>
              </div>
            </div>
            <Badge variant={settings?.is_enabled ? 'default' : 'secondary'}>
              {settings?.is_enabled ? 'Ativo' : 'Inativo'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Toggle Principal */}
          <div className="flex items-center justify-between p-4 border rounded-lg">
            <div className="space-y-0.5">
              <Label htmlFor="geo-bloqueio-ativo" className="text-base font-medium">Ativar Bloqueio Geográfico</Label>
              <p className="text-sm text-muted-foreground">
                {modo === 'allowlist'
                  ? 'Quando ativo, apenas os países da lista de permitidos terão acesso'
                  : 'Quando ativo, os países marcados como bloqueados perdem o acesso'}
              </p>
            </div>
            <Switch
              id="geo-bloqueio-ativo"
              aria-label="Ativar Bloqueio Geográfico"
              checked={settings?.is_enabled || false}
              onCheckedChange={handleToggleEnabled}
            />
          </div>

          {/* Modo da lista */}
          <div className="p-4 border rounded-lg bg-muted/50 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-green-500" />
              <Label htmlFor="geo-modo-lista" className="text-base font-medium">Modo da lista</Label>
            </div>
            <Select
              value={modo}
              onValueChange={(valor) => handleChangeMode(valor as GeoBlockingMode)}
              disabled={updateSettings.isPending}
            >
              <SelectTrigger id="geo-modo-lista" aria-label="Modo da lista" className="md:w-[28rem]">
                <SelectValue placeholder="Selecione o modo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="blocklist">{ROTULO_MODO.blocklist}</SelectItem>
                <SelectItem value="allowlist">{ROTULO_MODO.allowlist}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground">{EXPLICACAO_MODO[modo]}</p>
          </div>

          {trancaTodoMundo && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                Lista branca ligada sem nenhum país permitido: ninguém consegue entrar no sistema.
                Cadastre os países permitidos abaixo ou volte para a lista negra.
              </AlertDescription>
            </Alert>
          )}

          {naoBarraNinguem && (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                Lista negra ligada sem nenhum país bloqueado: nenhum país está sendo barrado.
                Cadastre o país que deve perder o acesso ou desmarque "Permitido" em um país da lista.
              </AlertDescription>
            </Alert>
          )}

          {/* Opções Adicionais */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div className="space-y-0.5">
                <Label htmlFor="geo-bloquear-desconhecidos">Bloquear Países Desconhecidos</Label>
                <p className="text-xs text-muted-foreground">
                  Bloquear quando não for possível identificar o país
                </p>
              </div>
              <Switch
                id="geo-bloquear-desconhecidos"
                aria-label="Bloquear Países Desconhecidos"
                checked={settings?.block_unknown_countries || false}
                onCheckedChange={handleToggleBlockUnknown}
              />
            </div>

            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div className="space-y-0.5">
                <Label htmlFor="geo-log-tentativas">Registrar Tentativas Bloqueadas</Label>
                <p className="text-xs text-muted-foreground">
                  Manter log de acessos bloqueados
                </p>
              </div>
              <Switch
                id="geo-log-tentativas"
                aria-label="Registrar Tentativas Bloqueadas"
                checked={settings?.log_blocked_attempts || false}
                onCheckedChange={handleToggleLogging}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Lista de Países Permitidos */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              <div>
                <CardTitle>Países da Lista</CardTitle>
                <CardDescription>
                  {modo === 'allowlist'
                    ? 'Somente os países marcados como permitidos têm acesso ao sistema'
                    : 'Os países marcados como bloqueados perdem o acesso ao sistema'}
                </CardDescription>
              </div>
            </div>
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4 mr-2" />
                  Adicionar País
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>
                    {modo === 'allowlist'
                      ? 'Adicionar País à Lista de Permitidos'
                      : 'Adicionar País à Lista de Bloqueados'}
                  </DialogTitle>
                  <DialogDescription>
                    {modo === 'allowlist'
                      ? 'Selecione um país para permitir acesso ao sistema'
                      : 'Selecione um país para bloquear o acesso ao sistema'}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor={`${campoUid}-1`}>País</Label>
                    <Select value={selectedCountry} onValueChange={setSelectedCountry}>
                      <SelectTrigger id={`${campoUid}-1`}>
                        <SelectValue placeholder="Selecione um país" />
                      </SelectTrigger>
                      <SelectContent>
                        <ScrollArea className="h-[200px]">
                          {availableCountries.map((country) => (
                            <SelectItem key={country.code} value={country.code}>
                              {country.name} ({country.code})
                            </SelectItem>
                          ))}
                        </ScrollArea>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`${campoUid}-2`}>Motivo (opcional)</Label>
                    <Input id={`${campoUid}-2`}
                      value={reason}
                      maxLength={LIMITES_CONFIG.motivoMax}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Ex: Sede da empresa"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                    Cancelar
                  </Button>
                  <Button
                    onClick={handleAddCountry}
                    disabled={!selectedCountry || addCountry.isPending}
                  >
                    Adicionar
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {regras.length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                Nenhum país cadastrado na lista.
                {trancaTodoMundo && ' Com a lista branca ligada, nenhum acesso será permitido.'}
              </AlertDescription>
            </Alert>
          ) : (
            <>
              {settings?.is_enabled && modo === 'allowlist' && allowedCountries.length > 0 && (
                <Alert className="mb-4 border-green-500/50 bg-green-500/10">
                  <ShieldCheck className="h-4 w-4 text-green-500" />
                  <AlertDescription className="text-green-700 dark:text-green-300">
                    <strong>Lista branca ativa:</strong> Apenas os {allowedCountries.length} país(es)
                    marcado(s) como permitido(s) têm permissão de acesso.
                  </AlertDescription>
                </Alert>
              )}
              <Table caption="Paises bloqueados">
                <TableHeader>
                  <TableRow>
                    <TableHead>País</TableHead>
                    <TableHead>Código</TableHead>
                    <TableHead>Motivo</TableHead>
                    <TableHead>Adicionado em</TableHead>
                    <TableHead className="text-center">Permitido</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {regras.map((rule) => {
                    const permitido = !rule.is_blocked && rule.block_type !== 'block';
                    return (
                    <TableRow key={rule.id}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          {permitido ? (
                            <ShieldCheck className="h-4 w-4 text-green-500" />
                          ) : (
                            <ShieldOff className="h-4 w-4 text-destructive" />
                          )}
                          {rule.country_name}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{rule.country_code}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {rule.reason || '-'}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {format(new Date(rule.created_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                      </TableCell>
                      <TableCell className="text-center">
                        <Switch
                          checked={permitido}
                          onCheckedChange={(novoPermitido) => toggleCountryRule(rule.id, novoPermitido)}
                          disabled={toggleCountry.isPending}
                          aria-label={`Permitir acesso de ${rule.country_name}`}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleRemoveCountry(rule.id)}
                         aria-label="Excluir">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </>
          )}
        </CardContent>
      </Card>

      {/* Logs de Bloqueio */}
      {settings?.log_blocked_attempts && logs && logs.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <History className="h-5 w-5" />
              <div>
                <CardTitle>Histórico de Bloqueios</CardTitle>
                <CardDescription>
                  Últimas tentativas de acesso bloqueadas
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[300px]">
              <Table caption="Tentativas bloqueadas por pais">
                <TableHeader>
                  <TableRow>
                    <TableHead>Data/Hora</TableHead>
                    <TableHead>IP</TableHead>
                    <TableHead>País</TableHead>
                    <TableHead>Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-muted-foreground">
                        {format(new Date(log.created_at), 'dd/MM/yyyy HH:mm:ss', { locale: ptBR })}
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {String(log.ip_address) === '0.0.0.0'
                          ? <span className="text-muted-foreground italic">IP não identificado</span>
                          : String(log.ip_address)}
                      </TableCell>
                      <TableCell>
                        {log.country_name ? (
                          <Badge variant="outline">
                            {log.country_name} ({log.country_code})
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Desconhecido</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={log.action === 'blocked' ? 'destructive' : 'default'}
                        >
                          {log.action === 'blocked' ? 'Bloqueado' : log.action}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
