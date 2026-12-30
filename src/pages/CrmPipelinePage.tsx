import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus, Search, Handshake, Pencil, Trash2, FilePlus2, History, ArrowRight,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { useTechniques } from '@/features/jobs';
import {
  ESTAGIO_LABELS,
  ESTAGIOS,
  podeGerarOs,
  proximosEstagios,
  useAtualizarNegocio,
  useCriarNegocio,
  useCrmHistorico,
  useCrmNegocios,
  useExcluirNegocio,
  useGerarOsDoNegocio,
  useMudarEstagioNegocio,
  type CrmNegocio,
  type CrmNegocioHistorico,
  type EstagioNegocio,
  type NovoCrmNegocio,
} from '@/features/crm';

type PrioridadeNegocio = 'low' | 'medium' | 'high' | 'urgent';

const PRIORIDADE_LABEL: Record<PrioridadeNegocio, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
  urgent: 'Urgente',
};

const ESTAGIO_CLASS: Record<EstagioNegocio, string> = {
  novo: 'bg-slate-500/15 text-slate-300 border-slate-500/40',
  qualificado: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  proposta: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
  negociacao: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  ganho: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  perdido: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
};

const TIPO_HISTORICO_LABEL: Record<string, string> = {
  criacao: 'Negócio criado',
  edicao: 'Dados editados',
  mudanca_estagio: 'Estágio alterado',
  os_gerada: 'OS gerada',
  atualizacao_os: 'Status da OS atualizado',
  exclusao: 'Negócio excluído',
};

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function formatarMoeda(valor: number | null): string {
  return moeda.format(valor ?? 0);
}

function formatarData(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('pt-BR');
}

function esteAberto(estagio: string): boolean {
  return estagio !== 'ganho' && estagio !== 'perdido';
}

interface FormNegocio {
  titulo: string;
  cliente: string;
  contato: string;
  produto: string;
  quantidade: string;
  tecnica_id: string;
  prioridade: PrioridadeNegocio;
  cor_gravura: string;
  data_prevista: string;
  duracao_estimada_min: string;
  valor_estimado: string;
  observacoes: string;
}

const FORM_VAZIO: FormNegocio = {
  titulo: '',
  cliente: '',
  contato: '',
  produto: '',
  quantidade: '1',
  tecnica_id: '',
  prioridade: 'medium',
  cor_gravura: '',
  data_prevista: '',
  duracao_estimada_min: '60',
  valor_estimado: '',
  observacoes: '',
};

function formDoNegocio(n: CrmNegocio): FormNegocio {
  return {
    titulo: n.titulo,
    cliente: n.cliente,
    contato: n.contato ?? '',
    produto: n.produto,
    quantidade: String(n.quantidade),
    tecnica_id: n.tecnica_id ?? '',
    prioridade: (n.prioridade as PrioridadeNegocio) ?? 'medium',
    cor_gravura: n.cor_gravura ?? '',
    data_prevista: n.data_prevista ?? '',
    duracao_estimada_min: String(n.duracao_estimada_min),
    valor_estimado: n.valor_estimado != null ? String(n.valor_estimado) : '',
    observacoes: n.observacoes ?? '',
  };
}

function entradaDoForm(f: FormNegocio): NovoCrmNegocio {
  const valorTexto = f.valor_estimado.trim().replace(',', '.');
  const valor = valorTexto === '' ? null : Number(valorTexto);
  return {
    titulo: f.titulo,
    cliente: f.cliente,
    contato: f.contato || null,
    produto: f.produto,
    quantidade: Number.parseInt(f.quantidade, 10) || 0,
    tecnica_id: f.tecnica_id || null,
    prioridade: f.prioridade,
    cor_gravura: f.cor_gravura || null,
    data_prevista: f.data_prevista || null,
    duracao_estimada_min: Number.parseInt(f.duracao_estimada_min, 10) || 0,
    valor_estimado: valor != null && Number.isFinite(valor) ? valor : null,
    observacoes: f.observacoes || null,
  };
}

function detalheDoHistorico(h: CrmNegocioHistorico): string {
  const d = (h.detalhes ?? {}) as Record<string, unknown>;
  if (h.tipo === 'mudanca_estagio') {
    const de = h.estagio_anterior ? ESTAGIO_LABELS[h.estagio_anterior as EstagioNegocio] : '—';
    const para = h.estagio_novo ? ESTAGIO_LABELS[h.estagio_novo as EstagioNegocio] : '—';
    const motivo = typeof d.motivo_perda === 'string' && d.motivo_perda ? ` Motivo: ${d.motivo_perda}.` : '';
    return `${de} → ${para}.${motivo}`;
  }
  if (h.tipo === 'atualizacao_os') {
    return `OS: ${String(d.status_anterior ?? '?')} → ${String(d.status_novo ?? '?')}.`;
  }
  if (h.tipo === 'edicao') {
    const campos = Object.keys(d);
    return campos.length > 0 ? `Campos: ${campos.join(', ')}.` : '';
  }
  if (h.tipo === 'criacao') {
    return `${String(d.produto ?? '')} · ${String(d.quantidade ?? '')} un.`;
  }
  return '';
}

function NegocioFormDialog({
  open,
  onOpenChange,
  negocio,
}: {
  open: boolean;
  onOpenChange: (aberto: boolean) => void;
  negocio: CrmNegocio | null;
}) {
  const { data: tecnicas = [] } = useTechniques();
  const criar = useCriarNegocio();
  const atualizar = useAtualizarNegocio();
  const [form, setForm] = useState<FormNegocio>(() => (negocio ? formDoNegocio(negocio) : FORM_VAZIO));

  const enviando = criar.isPending || atualizar.isPending;

  const alterar = <K extends keyof FormNegocio>(campo: K, valor: FormNegocio[K]) => {
    setForm(anterior => ({ ...anterior, [campo]: valor }));
  };

  const submeter = async (e: FormEvent) => {
    e.preventDefault();
    const entrada = entradaDoForm(form);
    try {
      if (negocio) await atualizar.mutateAsync({ id: negocio.id, mudancas: entrada });
      else await criar.mutateAsync(entrada);
      onOpenChange(false);
    } catch {
      // A mutation já mostrou o erro no toast; o diálogo permanece aberto para corrigir.
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{negocio ? `Editar negócio ${negocio.numero}` : 'Novo negócio'}</DialogTitle>
          <DialogDescription>
            O negócio acompanha o funil comercial. Ao marcar como ganho ele pode virar OS.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submeter} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="crm-titulo">Título *</Label>
              <Input id="crm-titulo" value={form.titulo} onChange={e => alterar('titulo', e.target.value)} required maxLength={200} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="crm-cliente">Cliente *</Label>
              <Input id="crm-cliente" value={form.cliente} onChange={e => alterar('cliente', e.target.value)} required maxLength={200} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="crm-contato">Contato</Label>
              <Input id="crm-contato" value={form.contato} onChange={e => alterar('contato', e.target.value)} maxLength={200} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="crm-produto">Produto *</Label>
              <Input id="crm-produto" value={form.produto} onChange={e => alterar('produto', e.target.value)} required maxLength={200} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="crm-quantidade">Quantidade *</Label>
              <Input id="crm-quantidade" type="number" min={1} value={form.quantidade} onChange={e => alterar('quantidade', e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="crm-tecnica">Técnica</Label>
              <Select value={form.tecnica_id || 'nenhuma'} onValueChange={v => alterar('tecnica_id', v === 'nenhuma' ? '' : v)}>
                <SelectTrigger id="crm-tecnica">
                  <SelectValue placeholder="Selecionar técnica" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nenhuma">Definir depois</SelectItem>
                  {tecnicas.map(t => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="crm-prioridade">Prioridade</Label>
              <Select value={form.prioridade} onValueChange={v => alterar('prioridade', v as PrioridadeNegocio)}>
                <SelectTrigger id="crm-prioridade">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(PRIORIDADE_LABEL) as PrioridadeNegocio[]).map(p => (
                    <SelectItem key={p} value={p}>{PRIORIDADE_LABEL[p]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="crm-cor">Cor de gravação</Label>
              <Input id="crm-cor" value={form.cor_gravura} onChange={e => alterar('cor_gravura', e.target.value)} maxLength={50} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="crm-data">Data prevista</Label>
              <Input id="crm-data" type="date" value={form.data_prevista} onChange={e => alterar('data_prevista', e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="crm-duracao">Duração estimada (min) *</Label>
              <Input id="crm-duracao" type="number" min={1} value={form.duracao_estimada_min} onChange={e => alterar('duracao_estimada_min', e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="crm-valor">Valor estimado (R$)</Label>
              <Input id="crm-valor" type="number" min={0} step="0.01" value={form.valor_estimado} onChange={e => alterar('valor_estimado', e.target.value)} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="crm-observacoes">Observações</Label>
              <Textarea id="crm-observacoes" value={form.observacoes} onChange={e => alterar('observacoes', e.target.value)} maxLength={2000} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={enviando}>Cancelar</Button>
            <Button type="submit" disabled={enviando}>{enviando ? 'Salvando...' : negocio ? 'Salvar alterações' : 'Criar negócio'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NegocioDetalheDialog({
  negocio,
  onOpenChange,
  onEditar,
}: {
  negocio: CrmNegocio;
  onOpenChange: (aberto: boolean) => void;
  onEditar: (negocio: CrmNegocio) => void;
}) {
  const [proximo, setProximo] = useState<EstagioNegocio | ''>('');
  const [motivoPerda, setMotivoPerda] = useState('');
  const mudarEstagio = useMudarEstagioNegocio();
  const gerarOs = useGerarOsDoNegocio();
  const excluir = useExcluirNegocio();
  const { data: historico = [], isLoading: carregandoHistorico } = useCrmHistorico(negocio?.id ?? null);

  const estagio = negocio.estagio as EstagioNegocio;
  const opcoes = proximosEstagios(estagio);
  const pedindo = mudarEstagio.isPending;

  const aplicarEstagio = async () => {
    if (!proximo) return;
    try {
      await mudarEstagio.mutateAsync({ id: negocio.id, estagio: proximo, motivoPerda: motivoPerda || undefined });
      setProximo('');
      setMotivoPerda('');
    } catch {
      // erro já exibido no toast
    }
  };

  const excluirNegocio = async () => {
    try {
      await excluir.mutateAsync(negocio.id);
      onOpenChange(false);
    } catch {
      // erro já exibido no toast
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 flex-wrap">
            <DialogTitle>{negocio.numero} · {negocio.titulo}</DialogTitle>
            <Badge variant="outline" className={ESTAGIO_CLASS[estagio]}>{ESTAGIO_LABELS[estagio]}</Badge>
            {negocio.job_id && <Badge variant="outline">OS vinculada</Badge>}
          </div>
          <DialogDescription>
            {negocio.cliente} · {negocio.produto} · {negocio.quantidade} un. · {formatarMoeda(negocio.valor_estimado)}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2 text-sm">
          <div><span className="text-muted-foreground">Contato:</span> {negocio.contato || '—'}</div>
          <div><span className="text-muted-foreground">Prioridade:</span> {PRIORIDADE_LABEL[(negocio.prioridade as PrioridadeNegocio) ?? 'medium']}</div>
          <div><span className="text-muted-foreground">Cor de gravação:</span> {negocio.cor_gravura || '—'}</div>
          <div><span className="text-muted-foreground">Data prevista:</span> {formatarData(negocio.data_prevista)}</div>
          <div><span className="text-muted-foreground">Duração estimada:</span> {negocio.duracao_estimada_min} min</div>
          <div><span className="text-muted-foreground">Origem:</span> {negocio.origem === 'importado_bitrix' ? 'Importado do Bitrix24' : 'Sistema'}</div>
          {negocio.motivo_perda && (
            <div className="sm:col-span-2"><span className="text-muted-foreground">Motivo da perda:</span> {negocio.motivo_perda}</div>
          )}
          {negocio.observacoes && (
            <div className="sm:col-span-2"><span className="text-muted-foreground">Observações:</span> {negocio.observacoes}</div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onEditar(negocio)} disabled={Boolean(negocio.job_id)}>
            <Pencil className="h-4 w-4" aria-hidden="true" /> Editar
          </Button>
          {podeGerarOs({ estagio, job_id: negocio.job_id }) && (
            <Button type="button" size="sm" onClick={() => void gerarOs.mutateAsync(negocio.id)} disabled={gerarOs.isPending}>
              <FilePlus2 className="h-4 w-4" aria-hidden="true" /> {gerarOs.isPending ? 'Gerando OS...' : 'Gerar OS'}
            </Button>
          )}
          {negocio.job_id && (
            <Button asChild type="button" variant="outline" size="sm">
              <Link to="/kanban">Ver OS no Kanban</Link>
            </Button>
          )}
          {!negocio.job_id && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="destructive" size="sm" disabled={excluir.isPending}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" /> Excluir
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Excluir o negócio {negocio.numero}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    O negócio e sua linha do tempo serão apagados. Não é possível desfazer.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void excluirNegocio()}>Excluir</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>

        {opcoes.length > 0 && (
          <div className="rounded-lg border border-border p-3 space-y-3">
            <p className="text-sm font-medium flex items-center gap-2">
              <ArrowRight className="h-4 w-4" aria-hidden="true" /> Mover no funil
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-2">
                <Label htmlFor="crm-proximo-estagio">Próximo estágio</Label>
                <Select value={proximo || ''} onValueChange={v => setProximo(v as EstagioNegocio)}>
                  <SelectTrigger id="crm-proximo-estagio">
                    <SelectValue placeholder="Escolher estágio" />
                  </SelectTrigger>
                  <SelectContent>
                    {opcoes.map(o => (
                      <SelectItem key={o} value={o}>{ESTAGIO_LABELS[o]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="button" onClick={() => void aplicarEstagio()} disabled={!proximo || pedindo}>
                {pedindo ? 'Aplicando...' : 'Aplicar estágio'}
              </Button>
            </div>
            {proximo === 'perdido' && (
              <div className="space-y-2">
                <Label htmlFor="crm-motivo-perda">Motivo da perda *</Label>
                <Input id="crm-motivo-perda" value={motivoPerda} onChange={e => setMotivoPerda(e.target.value)} maxLength={500} />
              </div>
            )}
          </div>
        )}

        <div className="space-y-2">
          <p className="text-sm font-medium flex items-center gap-2">
            <History className="h-4 w-4" aria-hidden="true" /> Linha do tempo
          </p>
          {carregandoHistorico && <p className="text-sm text-muted-foreground">Carregando histórico...</p>}
          {!carregandoHistorico && historico.length === 0 && (
            <p className="text-sm text-muted-foreground">Nenhum registro ainda.</p>
          )}
          <ol className="space-y-2">
            {historico.map(h => (
              <li key={h.id} className="rounded-md border border-border/60 p-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{TIPO_HISTORICO_LABEL[h.tipo] ?? h.tipo}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(h.criado_em).toLocaleString('pt-BR')}
                  </span>
                </div>
                {detalheDoHistorico(h) && (
                  <p className="text-xs text-muted-foreground mt-1">{detalheDoHistorico(h)}</p>
                )}
              </li>
            ))}
          </ol>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Desligado: o dono dos negocios e o Promo Champions, e o Fast nao mantem cadastro
 * proprio. As tabelas deste funil nao existem no banco (ver
 * docs/pendencias/CRM-negocios-substituto-bitrix24.sql). Ao ligar, a lista tem de vir do
 * Champions e o funil abaixo vira so leitura: sem criar, editar nem excluir aqui. A rota
 * volta a exigir a permissao crm:read, que tambem nao existe no banco.
 */
const NEGOCIOS_DO_CHAMPIONS_LIGADOS: boolean = false;

const CrmPipelinePage = () => (NEGOCIOS_DO_CHAMPIONS_LIGADOS ? <FunilDeNegocios /> : <CrmEmPreparacao />);

const CrmEmPreparacao = () => (
  <div className="space-y-6">
    <PageHeader title="CRM / Negócios" description="Negócios que viram ordem de serviço no Fast." />
    <EmptyState
      variant="maintenance"
      title="Em preparação"
      description="Os negócios são cadastrados e acompanhados no Promo Champions. Esta tela vai mostrar os de lá, sem cadastro repetido aqui."
    />
  </div>
);

const FunilDeNegocios = () => {
  const { data: negocios = [], isLoading, isError, error, refetch } = useCrmNegocios();
  const [busca, setBusca] = useState('');
  const [estagioFiltro, setEstagioFiltro] = useState<'todos' | EstagioNegocio>('todos');
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState<CrmNegocio | null>(null);
  const [detalheId, setDetalheId] = useState<string | null>(null);

  const detalhe = negocios.find(n => n.id === detalheId) ?? null;

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return negocios.filter(n => {
      if (estagioFiltro !== 'todos' && n.estagio !== estagioFiltro) return false;
      if (!termo) return true;
      return [n.numero, n.titulo, n.cliente, n.produto]
        .some(v => String(v).toLowerCase().includes(termo));
    });
  }, [negocios, busca, estagioFiltro]);

  const kpis = useMemo(() => {
    const abertos = negocios.filter(n => esteAberto(n.estagio));
    const ganhos = negocios.filter(n => n.estagio === 'ganho').length;
    const perdidos = negocios.filter(n => n.estagio === 'perdido').length;
    const decididos = ganhos + perdidos;
    return {
      abertos: abertos.length,
      valorAberto: abertos.reduce((soma, n) => soma + (n.valor_estimado ?? 0), 0),
      ganhos,
      conversao: decididos > 0 ? Math.round((ganhos / decididos) * 100) : 0,
    };
  }, [negocios]);

  const colunas = estagioFiltro === 'todos' ? ESTAGIOS : [estagioFiltro];

  const abrirNovo = () => {
    setEditando(null);
    setFormAberto(true);
  };

  const abrirEdicao = (negocio: CrmNegocio) => {
    setDetalheId(null);
    setEditando(negocio);
    setFormAberto(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="CRM / Negócios"
        description="Funil comercial nativo: o negócio nasce aqui, avança de estágio e vira OS quando é ganho."
        actions={
          <Button type="button" onClick={abrirNovo}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Novo negócio
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Negócios abertos</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{kpis.abertos}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Valor em aberto</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{formatarMoeda(kpis.valorAberto)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Negócios ganhos</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{kpis.ganhos}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Taxa de conversão</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{kpis.conversao}%</p></CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Input
            aria-label="Buscar negócios"
            placeholder="Buscar por número, título, cliente ou produto"
            className="pl-9"
            value={busca}
            onChange={e => setBusca(e.target.value)}
          />
        </div>
        <div className="w-full sm:w-56">
          <Select value={estagioFiltro} onValueChange={v => setEstagioFiltro(v as 'todos' | EstagioNegocio)}>
            <SelectTrigger aria-label="Filtrar por estágio">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os estágios</SelectItem>
              {ESTAGIOS.map(e => (
                <SelectItem key={e} value={e}>{ESTAGIO_LABELS[e]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading && (
        <div className="grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map(i => <div key={i} className="h-40 rounded-lg bg-muted/40 animate-pulse" />)}
        </div>
      )}

      {isError && (
        <Card className="border-destructive/50">
          <CardContent className="p-4 space-y-2">
            <p className="text-sm text-destructive">
              Não foi possível carregar os negócios{error instanceof Error ? `: ${error.message}` : '.'}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>Tentar novamente</Button>
          </CardContent>
        </Card>
      )}

      {!isLoading && !isError && negocios.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <Handshake className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
            <div>
              <p className="font-medium">Nenhum negócio no funil ainda.</p>
              <p className="text-sm text-muted-foreground">
                Cadastre a primeira oportunidade comercial. Ela vira OS com um clique ao ser ganha.
              </p>
            </div>
            <Button type="button" onClick={abrirNovo}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Criar primeiro negócio
            </Button>
          </CardContent>
        </Card>
      )}

      {!isLoading && !isError && negocios.length > 0 && (
        <div className="flex gap-4 overflow-x-auto pb-2" role="list" aria-label="Funil de negócios">
          {colunas.map(estagio => {
            const itens = filtrados.filter(n => n.estagio === estagio);
            const soma = itens.reduce((total, n) => total + (n.valor_estimado ?? 0), 0);
            return (
              <section key={estagio} className="min-w-[250px] flex-1 rounded-lg border border-border bg-muted/20 p-3" aria-label={ESTAGIO_LABELS[estagio]}>
                <header className="mb-3 flex items-center justify-between gap-2">
                  <Badge variant="outline" className={ESTAGIO_CLASS[estagio]}>{ESTAGIO_LABELS[estagio]}</Badge>
                  <span className="text-xs text-muted-foreground">{itens.length} · {formatarMoeda(soma)}</span>
                </header>
                <div className="space-y-2">
                  {itens.length === 0 && (
                    <p className="text-xs text-muted-foreground py-4 text-center">Nenhum negócio neste estágio.</p>
                  )}
                  {itens.map(n => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setDetalheId(n.id)}
                      className="w-full rounded-lg border border-border bg-card p-3 text-left transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono text-muted-foreground">{n.numero}</span>
                        <span className="text-xs text-muted-foreground">{PRIORIDADE_LABEL[(n.prioridade as PrioridadeNegocio) ?? 'medium']}</span>
                      </div>
                      <p className="mt-1 text-sm font-medium truncate">{n.titulo}</p>
                      <p className="text-xs text-muted-foreground truncate">{n.cliente}</p>
                      <p className="text-xs text-muted-foreground truncate">{n.produto} · {n.quantidade} un.</p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{formatarMoeda(n.valor_estimado)}</span>
                        {n.job_id && <Badge variant="outline" className="text-[10px]">OS gerada</Badge>}
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">Previsto: {formatarData(n.data_prevista)}</p>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {formAberto && (
        <NegocioFormDialog
          key={editando?.id ?? 'novo'}
          open={formAberto}
          onOpenChange={setFormAberto}
          negocio={editando}
        />
      )}
      {detalhe && (
        <NegocioDetalheDialog
          key={detalhe.id}
          negocio={detalhe}
          onOpenChange={aberto => { if (!aberto) setDetalheId(null); }}
          onEditar={abrirEdicao}
        />
      )}
    </div>
  );
};

export default CrmPipelinePage;
