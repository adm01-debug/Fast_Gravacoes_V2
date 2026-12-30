import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import type { Locale } from 'date-fns';
import { Star, Zap, Command, Loader2, History, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FavoriteButton, FavoritesDropdown } from '@/components/navigation/FavoritesManager';
import { VoiceButton } from '@/components/voice/VoiceCommands';

export type GamificationPeriod = 'daily' | 'weekly' | 'monthly';
export type GamificationTab = 'ranking' | 'rewards' | 'history';

interface GamificationHeaderProps {
  periodStart: Date;
  periodEnd: Date;
  dateLocale: Locale;
  balance: number;
  canRecalculateRankings: boolean;
  isCalculating: boolean;
  calculateRankings: () => void;
  period: GamificationPeriod;
  setPeriod: (period: GamificationPeriod) => void;
  activeTab: GamificationTab;
  setActiveTab: (tab: GamificationTab) => void;
}

export function GamificationHeader({
  periodStart, periodEnd, dateLocale, balance, canRecalculateRankings, isCalculating,
  calculateRankings, period, setPeriod, activeTab, setActiveTab,
}: GamificationHeaderProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl sm:text-3xl text-title font-bold">
            <span className="gradient-text">{t('gamification.ranking')}</span>
          </h1>
          <FavoriteButton
            path="/gamification"
            name={t('gamification.ranking')}
          />
        </div>
        <p className="text-muted-foreground">
          {format(periodStart, "dd 'de' MMMM", { locale: dateLocale })} - {format(periodEnd, "dd 'de' MMMM", { locale: dateLocale })}
        </p>
      </div>

      <div className="flex items-center gap-4 p-3 bg-primary/5 border border-primary/20 rounded-2xl animate-pulse-glow">
        <div className="p-2 rounded-lg bg-primary/20">
          <Zap className="h-5 w-5 text-primary" />
        </div>
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-primary/70">{t('gamification.balance')}</p>
          <p className="text-xl font-black text-primary">{balance.toLocaleString()} PTS</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {canRecalculateRankings && (
          <Button
            variant="outline"
            size="sm"
            className="gap-2 rounded-xl"
            disabled={isCalculating}
            onClick={() => calculateRankings()}
            title={t('gamification.recalculateHint')}
          >
            {isCalculating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {t('gamification.recalculate')}
          </Button>
        )}
        <VoiceButton />
        <FavoritesDropdown onNavigate={(url) => navigate(url)} />
        <Badge variant="outline" className="gap-1 text-xs hidden sm:flex">
          <Command className="h-3 w-3" />K para buscar
        </Badge>
        <Tabs value={activeTab === 'ranking' ? period : activeTab} onValueChange={(v) => {
          if (['daily', 'weekly', 'monthly'].includes(v)) {
            setPeriod(v as 'daily' | 'weekly' | 'monthly');
            setActiveTab('ranking');
          } else {
            setActiveTab(v as 'ranking' | 'rewards' | 'history');
          }
        }}>
          <TabsList className="bg-muted/50 p-1 rounded-xl">
            <TabsTrigger value="daily">{t('common.today')}</TabsTrigger>
            <TabsTrigger value="weekly">{t('common.week')}</TabsTrigger>
            <TabsTrigger value="monthly">{t('common.month')}</TabsTrigger>
            <TabsTrigger value="rewards" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Star className="h-4 w-4 mr-2" />
              {t('gamification.shop')}
            </TabsTrigger>
            <TabsTrigger value="history" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <History className="h-4 w-4 mr-2" />
              {t('gamification.history')}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
    </div>
  );
}
