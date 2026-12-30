import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Calendar, Clock, Eye, Pencil, Phone, Power, QrCodeIcon, Settings2, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { formatLastSeen } from '@/components/operators/operator-utils';
import type { OperatorWithProfile } from '@/features/production/hooks/useOperators';
import type { Machine as DbMachine } from '@/features/production/services/machinesService';
import type { MfaStatus } from '@/features/admin/hooks/useMfaStatus';

/**
 * Situacao do 2FA do operador para o gestor. Prop ausente = quem esta vendo nao
 * tem papel para ler o espelho (policy de coordinator/manager), entao nada e
 * exibido. Dentro dela, `status` undefined = sem registro no espelho, que vale
 * como "nao ativado/desconhecido", nunca como erro.
 */
export interface OperatorMfaView {
  isLoading: boolean;
  unavailable: boolean;
  status: MfaStatus | undefined;
}

interface OperatorCardProps {
  operator: OperatorWithProfile;
  index: number;
  assignedMachines: DbMachine[];
  isOnline: boolean;
  lastSeen: Date | undefined;
  mfa?: OperatorMfaView;
  onOpenDetails: () => void;
  onOpenSkills: () => void;
  onOpenEdit: () => void;
  onOpenAssignment: () => void;
  onShowQR: () => void;
  onToggle: () => void;
  onRemove: () => void;
}

export function OperatorCard({ operator, index, assignedMachines, isOnline, lastSeen, mfa, onOpenDetails, onOpenSkills, onOpenEdit, onOpenAssignment, onShowQR, onToggle, onRemove }: OperatorCardProps) {
  return (
    <div
                    data-focus-id={operator.user_id}
                    className={`flex items-center gap-4 p-4 rounded-lg border border-border/50 bg-card/50 hover:bg-accent/5 transition-colors animate-fade-in ${
                      !operator.is_active ? 'opacity-60' : ''
                    }`}
                    style={{ animationDelay: `${index * 50}ms` }}
                  >
                    <div className="relative">
                      <Avatar className="h-12 w-12">
                        <AvatarImage src={operator.avatar_url || undefined} />
                        <AvatarFallback className="bg-primary/10 text-primary">
                          {operator.full_name
                            ? operator.full_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
                            : 'OP'}
                        </AvatarFallback>
                      </Avatar>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span
                              className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-background cursor-default ${
                                isOnline ? 'bg-success' : 'bg-muted-foreground/50'
                              }`}
                            />
                          </TooltipTrigger>
                          <TooltipContent>
                            {isOnline
                              ? 'Online agora'
                              : lastSeen
                                ? `Visto ${formatLastSeen(lastSeen)}`
                                : 'Offline'
                            }
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium truncate">
                          {operator.full_name || 'Nome não informado'}
                        </p>
                        {!operator.is_active && (
                          <Badge variant="outline" className="text-warning border-warning/50 text-xs">
                            Inativo
                          </Badge>
                        )}
                        {mfa && (
                          mfa.isLoading ? (
                            <Badge variant="outline" className="text-muted-foreground text-xs">
                              2FA...
                            </Badge>
                          ) : mfa.unavailable ? (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Badge variant="outline" className="text-muted-foreground text-xs cursor-default">
                                    2FA indisponível
                                  </Badge>
                                </TooltipTrigger>
                                <TooltipContent>
                                  Não foi possível ler o status de 2FA agora; o quadro real pode ser outro.
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          ) : mfa.status?.enabled ? (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Badge variant="outline" className="text-success border-success/50 text-xs cursor-default gap-1">
                                    <ShieldCheck className="h-3 w-3" />
                                    2FA ativo
                                  </Badge>
                                </TooltipTrigger>
                                <TooltipContent>
                                  {mfa.status.verifiedAt
                                    ? `Ativo desde ${format(new Date(mfa.status.verifiedAt), "dd/MM/yyyy", { locale: ptBR })}`
                                    : 'Ativo (data de ativação não registrada)'}
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          ) : (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Badge variant="outline" className="text-warning border-warning/50 text-xs cursor-default gap-1">
                                    <ShieldOff className="h-3 w-3" />
                                    2FA não ativado
                                  </Badge>
                                </TooltipTrigger>
                                <TooltipContent>
                                  Sem registro de 2FA para este operador. Quem ativou fora da tela de segurança pode não aparecer aqui.
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )
                        )}
                      </div>
                      <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                        {operator.phone && (
                          <span className="flex items-center gap-1">
                            <Phone className="h-3 w-3" />
                            {operator.phone}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          Desde {format(new Date(operator.created_at), "MMM yyyy", { locale: ptBR })}
                        </span>
                        {!isOnline && lastSeen && (
                          <span className="flex items-center gap-1 text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            Visto {formatLastSeen(lastSeen)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                      {assignedMachines.length > 0 ? (
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {assignedMachines.slice(0, 3).map((machine) => (
                            <TooltipProvider key={machine.id}>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Badge variant="secondary" className="text-xs cursor-default">
                                    {machine.code}
                                  </Badge>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>{machine.name}</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          ))}
                          {assignedMachines.length > 3 && (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Badge variant="outline" className="text-xs cursor-default">
                                    +{assignedMachines.length - 3}
                                  </Badge>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>
                                    {assignedMachines
                                      .slice(3)
                                      .map(m => m.name)
                                      .join(', ')}
                                  </p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )}
                        </div>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground">
                          Sem máquinas
                        </Badge>
                      )}
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => onToggle()}
                              aria-label={operator.is_active ? `Desativar ${operator.full_name || 'operador'}` : `Reativar ${operator.full_name || 'operador'}`}
                              className={`h-8 w-8 ${
                                operator.is_active
                                  ? 'text-muted-foreground hover:text-warning hover:bg-warning/10'
                                  : 'text-success hover:text-success hover:bg-success/10'
                              }`}
                            >
                              <Power className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            {operator.is_active ? 'Desativar operador' : 'Reativar operador'}
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => onRemove()}
                              aria-label={`Remover ${operator.full_name || 'operador'}`}
                              className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Remover operador</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => onShowQR()}
                              aria-label={`Crachá digital (QR) de ${operator.full_name || 'operador'}`}
                              className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-primary/10"
                            >
                              <QrCodeIcon className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Crachá Digital (QR)</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>

                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => {
                                onOpenDetails();

                              }}
                              aria-label={`Visualizar perfil de ${operator.full_name || 'operador'}`}
                              className="h-8 w-8 text-primary"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Visualizar Perfil</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>

                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={onOpenSkills}
                              aria-label={`Competências técnicas de ${operator.full_name || 'operador'}`}
                              className="h-8 w-8 text-primary hover:bg-primary/10"
                            >
                              <ShieldCheck className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Competências Técnicas</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>

                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => onOpenEdit()}
                              aria-label={`Editar ${operator.full_name || 'operador'}`}
                              className="h-8 w-8"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Editar Operador</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onOpenAssignment()}
                      >
                        <Settings2 className="h-4 w-4 mr-1" />
                        Atribuir
                      </Button>
                    </div>
                  </div>
  );
}
