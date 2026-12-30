import { useTranslation } from 'react-i18next';
import { Trophy, Star, Zap, Award, TrendingUp, Package } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ProgressMilestone } from '@/components/ui/celebration';
import type { useGamification } from '@/hooks/useGamification';
import { cn } from '@/lib/utils';
import { achievementIcons } from './icons';

type Gamification = ReturnType<typeof useGamification>;

interface RankingBoardProps {
  rankings: Gamification['rankings'];
  achievements: Gamification['achievements'];
}

export function RankingBoard({ rankings, achievements }: RankingBoardProps) {
  const { t } = useTranslation();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Full Rankings */}
      <Card className="glass-card lg:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-green-500" />
            Ranking Completo
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {rankings.map((r, index) => (
              <div
                key={r.id}
                className={cn(
                  "flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl transition-all border group",
                  index < 3 ? "bg-primary/5 border-primary/20 shadow-sm" : "hover:bg-muted/30 border-transparent"
                )}
              >
                <div className="flex items-center w-full gap-4">
                  <div className={cn(
                    "w-12 h-12 rounded-full flex items-center justify-center font-black text-xl shadow-inner",
                    index === 0 ? "bg-amber-400 text-amber-950 ring-4 ring-amber-400/20" :
                    index === 1 ? "bg-gray-300 text-gray-950 ring-4 ring-gray-300/20" :
                    index === 2 ? "bg-orange-500 text-orange-950 ring-4 ring-orange-500/20" :
                    "bg-muted text-muted-foreground"
                  )}>
                    {r.position}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-base truncate">{r.profile?.full_name}</p>
                      <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black h-5">
                        {t('gamification.level', { level: r.level })}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><Package className="h-3 w-3" /> {r.total_produced.toLocaleString()}</span>
                      <span>•</span>
                      <span className="flex items-center gap-1"><Zap className="h-3 w-3" /> {r.total_points} pontos</span>
                    </div>
                  </div>

                  <div className="text-right hidden sm:block">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase mb-1">{t('gamification.xpProgress')}</p>
                    <div className="w-32">
                      {/* A.8.22: a barra simples não avisava a troca de nível; o
                          ProgressMilestone anuncia 25/50/75/100% da meta de XP. */}
                      <ProgressMilestone
                        current={r.xp_progress ?? 0}
                        total={r.xp_target || 1}
                        className="h-1.5"
                      />
                      <p className="text-[11px] text-muted-foreground mt-1">
                        {r.xp_progress} / {r.xp_target} XP
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {rankings.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                <Trophy className="h-12 w-12 mx-auto mb-2 opacity-30" />
                <p>{t('gamification.noRanking')}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Achievements */}
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Star className="h-5 w-5 text-warning" />
            {t('gamification.recentAchievements')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {achievements.slice(0, 8).map((a) => {
              const Icon = achievementIcons[a.icon] || Trophy;
              return (
                <div key={a.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/30">
                  <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-warning" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{a.achievement_name}</p>
                    <p className="text-xs text-muted-foreground truncate">{a.description}</p>
                  </div>
                  <Badge variant="secondary" className="shrink-0">
                    +{a.points}
                  </Badge>
                </div>
              );
            })}

            {achievements.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                <Award className="h-12 w-12 mx-auto mb-2 opacity-30" />
                <p>{t('gamification.noAchievements')}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
