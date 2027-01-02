import { Reward } from '@/hooks/useGamification';
import { useTranslation } from 'react-i18next';
import { MainLayout } from '@/components/layout/MainLayout';
import { QueryState } from '@/components/ui/query-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { GamificationHeader } from '@/components/gamification/GamificationHeader';
import { RewardsShop } from '@/components/gamification/RewardsShop';
import { RedemptionHistory } from '@/components/gamification/RedemptionHistory';
import { Podium } from '@/components/gamification/Podium';
import { RankingBoard } from '@/components/gamification/RankingBoard';
import { useGamification } from '@/hooks/useGamification';
import { useTabParam } from '@/hooks/use-tab-param';
import { useAuth } from '@/features/auth';
import { toast } from 'sonner';
import { ptBR, enUS, es } from 'date-fns/locale';

export default function GamificationPage() {
  const { t, i18n } = useTranslation();
  // O periodo tambem mora na URL, para o link abrir o mesmo ranking.
  const [period, setPeriod] = useTabParam<'daily' | 'weekly' | 'monthly'>('weekly', ['daily', 'weekly', 'monthly'] as const, 'periodo');
  // A.18.46 (onda 2): a aba aberta mora em ?tab=.
  const [activeTab, setActiveTab] = useTabParam<'ranking' | 'rewards' | 'history'>('ranking', ['ranking', 'rewards', 'history'] as const);

  const dateLocale = i18n.language === 'en-US' ? enUS : i18n.language === 'es-ES' ? es : ptBR;

  const {
    rankings,
    achievements,
    rewards,
    balance,
    isLoading,
    error,
    refetchAll,
    periodStart,
    periodEnd,
    redeemReward,
    redemptionsQuery,
    pendingRedemptionsQuery,
    reviewRedemption,
    calculateRankings,
    isCalculating
  } = useGamification(period);

  const { isAdmin, isCoordinator } = useAuth();
  const canRecalculateRankings = isAdmin || isCoordinator;

  const handleRedeem = (reward: Reward) => {
    if (balance >= reward.cost_points) {
      redeemReward.mutate(reward);
    } else {
      toast.error(t('gamification.insufficientBalance'));
    }
  };

  // Etapa 080: a falha de leitura caia no render normal com ranking vazio,
  // zero conquista e saldo 0 — o operador lia isso como "perdi meus pontos".
  if (error || isLoading) {
    return (
      <MainLayout>
        <div className="p-6">
          <QueryState
            error={error}
            isLoading={isLoading}
            errorTitle="Não foi possível carregar o ranking"
            errorDescription="A leitura do ranking, das conquistas ou das recompensas falhou. Os números desta tela não são os seus de verdade — nada foi alterado, e seus pontos continuam no sistema. Tente novamente."
            onRetry={() => void refetchAll()}
            skeleton={
              <div className="space-y-6">
                <Skeleton className="h-10 w-64" />
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <Skeleton className="h-96 lg:col-span-2" />
                  <Skeleton className="h-96" />
                </div>
              </div>
            }
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 animate-fade-in-up">
        <Breadcrumbs />

        {/* Header */}
        <GamificationHeader
          periodStart={periodStart}
          periodEnd={periodEnd}
          dateLocale={dateLocale}
          balance={balance}
          canRecalculateRankings={canRecalculateRankings}
          isCalculating={isCalculating}
          calculateRankings={() => calculateRankings()}
          period={period}
          setPeriod={setPeriod}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
        />

        {/* Main Content Area */}
        {activeTab === 'rewards' && (
          <RewardsShop rewards={rewards} balance={balance} redeemReward={redeemReward} handleRedeem={handleRedeem} />
        )}

        {activeTab === 'history' && (
          <RedemptionHistory
            canRecalculateRankings={canRecalculateRankings}
            redemptionsQuery={redemptionsQuery}
            pendingRedemptionsQuery={pendingRedemptionsQuery}
            reviewRedemption={reviewRedemption}
            dateLocale={dateLocale}
          />
        )}

        {activeTab === 'ranking' && (
          <>
            <Podium topThree={rankings.slice(0, 3)} />
            <RankingBoard rankings={rankings} achievements={achievements} />
          </>
        )}
      </div>
    </MainLayout>
  );
}
