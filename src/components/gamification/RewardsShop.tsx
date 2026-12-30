import { useTranslation } from 'react-i18next';
import { Zap, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { Reward, useGamification } from '@/hooks/useGamification';
import { cn } from '@/lib/utils';
import { getRewardIcon } from './icons';

interface RewardsShopProps {
  rewards: Reward[];
  balance: number;
  redeemReward: ReturnType<typeof useGamification>['redeemReward'];
  handleRedeem: (reward: Reward) => void;
}

export function RewardsShop({ rewards, balance, redeemReward, handleRedeem }: RewardsShopProps) {
  const { t } = useTranslation();

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-fade-in-up">
      {rewards.map((reward) => {
        const Icon = getRewardIcon(reward.icon);
        return (
          <Card key={reward.id} className="glass-card group hover:border-primary/50 transition-all overflow-hidden border-2 border-transparent relative">
            <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
              <Icon className="h-24 w-24" />
            </div>
            <CardHeader className={cn("pb-2", reward.color_class)}>
              <div className="flex justify-between items-start">
                <div className="p-3 rounded-2xl bg-white/20 backdrop-blur-md shadow-lg">
                  <Icon className="h-6 w-6 text-white" />
                </div>
                <Badge variant="secondary" className="bg-white/30 text-white border-none font-black px-3 py-1 text-xs">
                  {reward.cost_points.toLocaleString()} PTS
                </Badge>
              </div>
              <CardTitle className="mt-6 text-xl font-black text-white">{reward.name}</CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground mb-8 h-12 line-clamp-2 leading-relaxed">
                {reward.description}
              </p>
              <Button
                className={cn(
                  "w-full h-12 rounded-xl font-bold transition-all duration-300",
                  balance >= reward.cost_points ? "gradient-primary shadow-lg shadow-primary/20" : "bg-muted"
                )}
                disabled={balance < reward.cost_points || redeemReward.isPending}
                onClick={() => handleRedeem(reward)}
              >
                {redeemReward.isPending && redeemReward.variables?.id === reward.id ? (
                  <Loader2 className="h-5 w-5 animate-spin mr-2" />
                ) : (
                  <Zap className="h-4 w-4 mr-2" />
                )}
                {redeemReward.isPending && redeemReward.variables?.id === reward.id ? t('gamification.redeeming') : t('gamification.redeem')}
              </Button>
              <div className="mt-4 flex items-center justify-between text-[10px] font-black uppercase tracking-widest">
                <span className={balance < reward.cost_points ? 'text-destructive' : 'text-success'}>
                  {balance < reward.cost_points ? t('gamification.pointsNeeded', { points: (reward.cost_points - balance).toLocaleString() }) : t('gamification.sufficientBalance')}
                </span>
                <span className="text-muted-foreground">{reward.stock ? t('gamification.stock', { stock: reward.stock }) : t('gamification.infiniteStock')}</span>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
