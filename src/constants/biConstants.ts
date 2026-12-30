export const CHART_COLORS = {
  primary: 'hsl(var(--primary))',
  primaryGlow: 'hsl(var(--primary-glow))',
  success: 'hsl(var(--success))',
  warning: 'hsl(var(--warning))',
  danger: 'hsl(var(--destructive))',
  purple: 'hsl(var(--accent-purple))',
  cyan: 'hsl(var(--accent-cyan))',
  pink: 'hsl(var(--accent-pink))',
  muted: 'hsl(var(--muted-foreground))',
  xp: 'hsl(var(--xp))',
  coins: 'hsl(var(--coins))',
  streak: 'hsl(var(--streak))',
};


export const GRADIENTS = {
  primary: 'from-primary/20 via-primary/5 to-transparent',
  success: 'from-success/20 via-success/5 to-transparent',
  warning: 'from-warning/20 via-warning/5 to-transparent',
  danger: 'from-destructive/20 via-destructive/5 to-transparent',
  purple: 'from-accent-purple/20 via-accent-purple/5 to-transparent',
};

export const PIE_COLORS = [
  'hsl(var(--success))',
  'hsl(var(--primary))',
  'hsl(var(--warning))',
  'hsl(var(--accent-purple))',
  'hsl(var(--accent-cyan))',
  'hsl(var(--accent-pink))',
];

// A segmentação por "Studio" não existe no banco: `public.techniques` tem 13
// técnicas com id em slug (`laser`, `uv`, `bordado`, `serigrafia`…) e nenhuma
// delas se chama Studio. O de-para antigo listava ids inventados
// (`laser-co2`, `uv-print`, `pad-printing`…) e o filtro zerava a tela.
// Um "Studio" aqui é apenas o agrupamento exibido de uma técnica real, tirado
// do próprio cadastro (`short_name`/`name`), para que selecionar um item sempre
// corresponda a jobs que existem.
export type StudioOption = { id: string; name: string };

type TechLike = { id: string; name?: string | null; short_name?: string | null };

/** Opções de segmento = técnicas reais do cadastro, sem nome fixo no código. */
export const buildStudioOptions = (techniques: TechLike[] | null | undefined): StudioOption[] =>
  (techniques ?? [])
    .map(t => ({ id: t.id, name: t.short_name || t.name || t.id }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

/** Ids de técnica correspondentes ao segmento escolhido. */
export const getStudioTechniqueIds = (
  segment: string,
  _techniques: TechLike[] | null | undefined,
): string[] => (segment === 'all' ? [] : [segment]);
