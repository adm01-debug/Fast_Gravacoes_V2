import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import type { Locale } from 'date-fns';
import { History, ClipboardCheck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { useGamification } from '@/hooks/useGamification';
import { cn } from '@/lib/utils';
import { getRewardIcon } from './icons';

type Gamification = ReturnType<typeof useGamification>;

interface RedemptionHistoryProps {
  canRecalculateRankings: boolean;
  redemptionsQuery: Gamification['redemptionsQuery'];
  pendingRedemptionsQuery: Gamification['pendingRedemptionsQuery'];
  reviewRedemption: Gamification['reviewRedemption'];
  dateLocale: Locale;
}

export function RedemptionHistory({
  canRecalculateRankings, redemptionsQuery, pendingRedemptionsQuery, reviewRedemption, dateLocale,
}: RedemptionHistoryProps) {
  const { t } = useTranslation();

  return (
    <>
      {canRecalculateRankings && (
        <Card className="glass-card animate-fade-in-up">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-primary" />
              Resgates aguardando aprovação
              {(pendingRedemptionsQuery.data?.length ?? 0) > 0 && (
                <Badge variant="secondary">{pendingRedemptionsQuery.data?.length}</Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {pendingRedemptionsQuery.data?.map((redemption) => (
                <div
                  key={redemption.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-muted/30 border border-border/50"
                >
                  <div className="flex items-center gap-4">
                    <div className={cn('p-2 rounded-lg bg-primary/10', redemption.reward?.color_class)}>
                      {(() => {
                        const Icon = getRewardIcon(redemption.reward?.icon || 'trophy');
                        return <Icon className="h-5 w-5" />;
                      })()}
                    </div>
                    <div>
                      <p className="font-bold">{redemption.reward?.name || '---'}</p>
                      <p className="text-xs text-muted-foreground">
                        {redemption.operator_name || 'Operador'} ·{' '}
                        {format(new Date(redemption.created_at || new Date()), "dd 'de' MMMM 'às' HH:mm", {
                          locale: dateLocale,
                        })}{' '}
                        · {redemption.points_spent} PTS
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => reviewRedemption.mutate({ id: redemption.id, status: 'approved' })}
                      disabled={reviewRedemption.isPending}
                    >
                      Aprovar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => reviewRedemption.mutate({ id: redemption.id, status: 'cancelled' })}
                      disabled={reviewRedemption.isPending}
                    >
                      Recusar
                    </Button>
                  </div>
                </div>
              ))}
              {(pendingRedemptionsQuery.data?.length ?? 0) === 0 && (
                <p className="text-muted-foreground text-sm">Nenhum resgate pendente de aprovação.</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="glass-card animate-fade-in-up">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            {t('gamification.history')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {redemptionsQuery.data?.map((redemption) => (
              <div key={redemption.id} className="flex items-center justify-between p-4 rounded-xl bg-muted/30 border border-border/50 group hover:bg-muted/50 transition-all">
                <div className="flex items-center gap-4">
                  <div className={cn("p-2 rounded-lg bg-primary/10", redemption.reward?.color_class)}>
                    {(() => {
                      const Icon = getRewardIcon(redemption.reward?.icon || 'trophy');
                      return <Icon className="h-5 w-5" />;
                    })()}
                  </div>
                  <div>
                    <p className="font-bold">{redemption.reward?.name || '---'}</p>
                    <p className="text-xs text-muted-foreground">
                      {format(new Date(redemption.created_at || new Date()), "dd 'de' MMMM 'às' HH:mm", { locale: dateLocale })}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <Badge className={cn(
                    "font-black text-[10px] uppercase",
                    redemption.status === 'pending' ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20' :
                    redemption.status === 'approved' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                    'bg-red-500/10 text-red-500 border-red-500/20'
                  )}>
                    {redemption.status === 'pending' ? t('maintenance.pending') :
                     redemption.status === 'approved' ? t('common.confirm') : t('jobs.statuses.cancelled')}
                  </Badge>
                  <p className="text-xs font-bold mt-1">-{redemption.points_spent} PTS</p>
                </div>
              </div>
            ))}
            {(!redemptionsQuery.data || redemptionsQuery.data.length === 0) && (
              <div className="text-center py-20">
                <History className="h-12 w-12 mx-auto mb-4 opacity-20" />
                <p className="text-muted-foreground">{t('gamification.noRedemptions')}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
