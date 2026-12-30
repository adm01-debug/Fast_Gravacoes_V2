import { Trophy, Medal, Award, Crown } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { useGamification } from '@/hooks/useGamification';

export function Podium({ topThree }: { topThree: ReturnType<typeof useGamification>['rankings'] }) {
  return (
    <Card className="glass-card overflow-hidden">
      <CardHeader className="pb-2 bg-gradient-to-r from-amber-500/10 via-gray-500/10 to-orange-500/10">
        <CardTitle className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-warning" />
          Pódio
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-6">
        <div className="flex items-end justify-center gap-4 sm:gap-8">
          {/* 2nd Place */}
          {topThree[1] && (
            <div className="flex flex-col items-center">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-gray-300 to-gray-400 flex items-center justify-center mb-2 shadow-lg">
                <Medal className="w-8 h-8 sm:w-10 sm:h-10 text-gray-700" />
              </div>
              <div className="text-center">
                <p className="font-bold text-sm sm:text-base truncate max-w-[100px]">
                  {topThree[1].profile?.full_name}
                </p>
                <p className="text-xs text-muted-foreground">{topThree[1].total_points} pts</p>
              </div>
              <div className="w-20 sm:w-24 h-16 sm:h-20 bg-gray-400 rounded-t-lg mt-2 flex items-center justify-center">
                <span className="text-2xl font-bold text-gray-700">2</span>
              </div>
            </div>
          )}

          {/* 1st Place */}
          {topThree[0] && (
            <div className="flex flex-col items-center -mt-4">
              <Crown className="w-8 h-8 text-warning mb-1 animate-bounce" />
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center mb-2 shadow-xl ring-4 ring-amber-300/50">
                <Trophy className="w-10 h-10 sm:w-12 sm:h-12 text-warning" />
              </div>
              <div className="text-center">
                <p className="font-bold text-base sm:text-lg truncate max-w-[120px]">
                  {topThree[0].profile?.full_name}
                </p>
                <p className="text-sm text-warning font-semibold">{topThree[0].total_points} pts</p>
              </div>
              <div className="w-24 sm:w-28 h-24 sm:h-28 bg-gradient-to-t from-amber-600 to-amber-500 rounded-t-lg mt-2 flex items-center justify-center">
                <span className="text-3xl font-bold text-warning">1</span>
              </div>
            </div>
          )}

          {/* 3rd Place */}
          {topThree[2] && (
            <div className="flex flex-col items-center">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center mb-2 shadow-lg">
                <Award className="w-8 h-8 sm:w-10 sm:h-10 text-orange-900" />
              </div>
              <div className="text-center">
                <p className="font-bold text-sm sm:text-base truncate max-w-[100px]">
                  {topThree[2].profile?.full_name}
                </p>
                <p className="text-xs text-muted-foreground">{topThree[2].total_points} pts</p>
              </div>
              <div className="w-20 sm:w-24 h-12 sm:h-16 bg-orange-600 rounded-t-lg mt-2 flex items-center justify-center">
                <span className="text-2xl font-bold text-orange-900">3</span>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
