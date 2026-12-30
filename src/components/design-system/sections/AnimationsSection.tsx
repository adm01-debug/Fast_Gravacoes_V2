import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { RefreshCw } from 'lucide-react';
import {
  EntryAnimations,
  StaggerAnimations,
  HoverEffects,
  GlowEffects,
  GamificationAnimations,
  PulseGlowAnimation,
} from './animations';

export function AnimationsSection() {
  const [animationKey, setAnimationKey] = useState(0);

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="outline" onClick={() => setAnimationKey(prev => prev + 1)} className="gap-2">
          <RefreshCw className="h-4 w-4" />
          Replay Animações
        </Button>
      </div>

      <EntryAnimations animationKey={animationKey} />
      <StaggerAnimations animationKey={animationKey} />
      <HoverEffects />
      <GlowEffects />
      <GamificationAnimations animationKey={animationKey} />
      <PulseGlowAnimation />
    </div>
  );
}
