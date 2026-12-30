import { VisualToasters } from "@/features/notifications/components/VisualToasters";
import { PushNotificationPrompt } from "@/features/notifications/components/PushNotificationPrompt";
import { NetworkStatusToaster } from "@/components/offline/NetworkStatusToaster";
import { AppProviders } from "@/providers/AppProviders";
import { AnimatedRoutes } from "@/routes/AppRoutes";
import { GlobalErrorBoundary } from "@/components/error/GlobalErrorBoundary";
import { ScrollableRegionFocusGuard } from "@/components/a11y/ScrollableRegionFocusGuard";
import { MotionConfig } from "framer-motion";

const App = () => (
  <GlobalErrorBoundary>
    <AppProviders>
      {/*
        reducedMotion="user" respeita a preferência do sistema operacional.
        Sem isto o framer-motion anima sempre, mesmo quando o usuário pediu
        menos movimento — e `animations: 'disabled'` do Playwright só desliga
        transições CSS, não as animações JS. Era a causa raiz do snapshot
        `sidebar-expanded` falhar por pixels deslocados: `StaggeredList`
        entrava com `y: 10` + delay escalonado e o screenshot pegava um frame
        intermediário.
      */}
      <MotionConfig reducedMotion="user">
        <VisualToasters />
        <NetworkStatusToaster />
        <ScrollableRegionFocusGuard />
        <AnimatedRoutes />
        <PushNotificationPrompt delay={15000} />
      </MotionConfig>
    </AppProviders>
  </GlobalErrorBoundary>
);

export default App;
