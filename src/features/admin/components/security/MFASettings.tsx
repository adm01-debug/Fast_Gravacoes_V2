import { useState } from 'react';
import { useMFA } from '@/features/auth';
import { useReauth } from '@/contexts/ReauthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog';
import { Shield, ShieldCheck, ShieldOff, Loader2, Trash2, Key } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MFAEnroll } from './MFAEnroll';

export function MFASettings() {
  const { factors, isLoading, isMFAEnabled, unenroll, refreshFactors } = useMFA();
    const { requireReauth } = useReauth();
  const [factorToRemove, setFactorToRemove] = useState<string | null>(null);
  const [codigoDesativacao, setCodigoDesativacao] = useState('');
  const [isRemoving, setIsRemoving] = useState(false);

    const removeFactor = async (factorId: string, code: string) => {
    setIsRemoving(true);
      const success = await unenroll(factorId, code);
    if (success) {
      setFactorToRemove(null);
      setCodigoDesativacao('');
    }
    setIsRemoving(false);
  };

    const handleRemove = () => {
      if (!factorToRemove) return;
      const factorId = factorToRemove;
      // Remover o autenticador tira uma camada de proteção da conta: exige a senha
      // do dono, não só a sessão aberta neste computador (AUT-10).
      requireReauth('disable_mfa', () => {
        void removeFactor(factorId, codigoDesativacao);
      });
    };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  const verifiedFactors = factors.filter(f => f.status === 'verified');

  return (
    <div className="space-y-6">
      {/* Status Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {isMFAEnabled ? (
                <div className="p-2 rounded-full bg-green-500/10">
                  <ShieldCheck className="h-6 w-6 text-green-500" />
                </div>
              ) : (
                <div className="p-2 rounded-full bg-warning/10">
                  <ShieldOff className="h-6 w-6 text-warning" />
                </div>
              )}
              <div>
                <CardTitle>Autenticação de Dois Fatores</CardTitle>
                <CardDescription>
                  {isMFAEnabled
                    ? 'Sua conta está protegida com 2FA'
                    : 'Adicione uma camada extra de segurança'
                  }
                </CardDescription>
              </div>
            </div>
            <Badge variant={isMFAEnabled ? 'default' : 'secondary'}>
              {isMFAEnabled ? 'Ativo' : 'Inativo'}
            </Badge>
          </div>
        </CardHeader>
      </Card>

      {/* Active Factors */}
      {verifiedFactors.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Key className="h-5 w-5" />
              Dispositivos Configurados
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {verifiedFactors.map((factor) => (
                <div
                  key={factor.id}
                  className="flex items-center justify-between p-4 border rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    <Shield className="h-5 w-5 text-primary" />
                    <div>
                      <p className="font-medium">
                        {factor.friendly_name || 'Autenticador TOTP'}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Configurado em {format(new Date(factor.created_at), "dd 'de' MMM 'de' yyyy", { locale: ptBR })}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={() => setFactorToRemove(factor.id)}
                   aria-label="Excluir">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Enrollment */}
      {!isMFAEnabled && <MFAEnroll />}

      {/* Add Another Factor */}
      {isMFAEnabled && (
        <Card>
          <CardContent className="pt-6">
            <Button
              variant="outline"
              className="w-full"
              onClick={refreshFactors}
            >
              <Shield className="h-4 w-4 mr-2" />
              Adicionar Outro Autenticador
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Remove Confirmation Dialog */}
      <AlertDialog
        open={!!factorToRemove}
        onOpenChange={(aberto) => {
          if (!aberto && !isRemoving) {
            setFactorToRemove(null);
            setCodigoDesativacao('');
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover Autenticador?</AlertDialogTitle>
            <AlertDialogDescription>
              Isso irá desativar a autenticação de dois fatores para este dispositivo.
              Sua conta ficará menos segura.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="mfa-codigo-desativacao">Código do aplicativo autenticador</Label>
            <Input
              id="mfa-codigo-desativacao"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={codigoDesativacao}
              onChange={(e) => setCodigoDesativacao(e.target.value.replace(/\D/g, ''))}
              disabled={isRemoving}
            />
            <p className="text-xs text-muted-foreground">
              Abra seu app autenticador e digite os 6 dígitos atuais. Sem o código o autenticador não pode ser removido.
            </p>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                // Sem o código o challenge falharia: segura o diálogo aberto
                // em vez de fechar e mostrar só um toast de erro.
                e.preventDefault();
                if (codigoDesativacao.length !== 6) return;
                handleRemove();
              }}
              disabled={isRemoving || codigoDesativacao.length !== 6}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isRemoving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Removendo...
                </>
              ) : (
                'Remover'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
