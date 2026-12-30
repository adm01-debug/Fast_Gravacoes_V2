import { Link } from 'react-router-dom';
import { Plus, Calendar, LayoutGrid, BarChart3 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from '@/features/auth';
import type { AppRole } from '@/features/auth';
import { ROUTE_PATHS } from '@/routes/routePaths';

// `roles` espelha o allowedRoles da rota em AppRoutes: sem isso o operador via
// tres atalhos que caem em "acesso negado". `admin` passa por cima de tudo,
// como no ProtectedRoute.
const actions: Array<{
  icon: typeof Plus;
  label: string;
  href: string;
  primary: boolean;
  roles: AppRole[];
}> = [
  { icon: Plus, label: 'Novo Job', href: ROUTE_PATHS.newJob, primary: true, roles: ['coordinator', 'manager'] },
  { icon: Calendar, label: 'Calendário', href: '/calendar/daily', primary: false, roles: ['coordinator', 'manager'] },
  { icon: LayoutGrid, label: 'Kanban', href: '/kanban', primary: false, roles: ['coordinator', 'manager', 'operator'] },
  { icon: BarChart3, label: 'KPIs', href: '/kpis', primary: false, roles: ['coordinator', 'manager'] },
];

export function QuickActions() {
  const { role, isLoading } = useAuth();

  if (isLoading) return null;

  const visibleActions = actions.filter(
    (action) => role === 'admin' || (role != null && action.roles.includes(role))
  );

  if (visibleActions.length === 0) return null;

  return (
    <Card className="glass-card card-interactive animate-fade-in-up opacity-0 [animation-fill-mode:forwards] [animation-delay:0.2s]">
      <CardHeader className="pb-2">
        <CardTitle className="text-title gradient-text">Ações Rápidas</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3">
        {visibleActions.map((action) => {
          const Icon = action.icon;
          return (
            // Etapa 274 (UI-24): asChild evita <a><button> aninhado.
            <Button
              key={action.href}
              asChild
              variant="outline"
              className={cn(
                "w-full h-auto py-4 flex-col gap-2 border-border/30 transition-all group press-scale",
                "hover:border-primary/50 hover:-translate-y-1 hover:shadow-lg",
                action.primary && "gradient-primary border-0 text-primary-foreground hover:opacity-90 animate-glow-pulse"
              )}
            >
              {/* A.18.140: o atalho repete o rotulo do item da sidebar; o nome
                  acessivel diz que e atalho, senao dois links "Kanban" aparecem. */}
              <Link to={action.href} aria-label={`Ir para ${action.label}`}>
                <Icon className="w-5 h-5 transition-transform group-hover:scale-110" />
                <span className="text-xs font-medium">{action.label}</span>
              </Link>
            </Button>
          );
        })}
      </CardContent>
    </Card>
  );
}
