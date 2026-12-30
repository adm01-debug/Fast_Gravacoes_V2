import type { ElementType } from 'react';
import { Trophy, Medal, Star, Target, Zap, Award, Crown } from 'lucide-react';

export const achievementIcons: Record<string, ElementType> = {
  trophy: Trophy,
  medal: Medal,
  star: Star,
  target: Target,
  zap: Zap,
  award: Award,
  crown: Crown,
};

export const getRewardIcon = (iconName: string) => {
  return achievementIcons[iconName] || Trophy;
};
