/**
 * Regras da manutenção autônoma (checklist do operador) — A.4.62 / g18.
 *
 * A migration 20261207170000_g18_manutencao_autonoma.sql criou
 * `autonomous_checklist_templates`, `autonomous_maintenance_checks` e
 * `listar_abnormalidades_autonomas(integer)`, e nenhuma linha do aplicativo
 * tocava nada disso: o laudo citado pela própria migration dizia que
 * "manutenção autônoma só existia como rótulo decorativo", e o que ficou foi
 * a camada de dados sem porta de entrada.
 *
 * Este módulo tem só as decisões — sem React e sem rede — para que a tela e o
 * teste usem exatamente a mesma regra:
 *
 *  - um item de medida fora da faixa do modelo é abnormalidade, não "ok";
 *  - qualquer item não-ok faz o registro inteiro virar `abnormalidade`
 *    (status) e `abnormality_found = true`, que é o que a função de listagem
 *    procura e o que o painel do gestor mostra;
 *  - item obrigatório sem resposta impede o envio, porque um checklist
 *    incompleto gravado como "concluido" mente para quem lê depois.
 */

export type StatusItem = 'ok' | 'nao_ok' | 'na';
export type StatusRegistro = 'concluido' | 'abnormalidade';
export type TipoItem = 'ok_nao_ok' | 'medida';

/** Um item do modelo de checklist (`autonomous_checklist_templates.items`). */
// `type` (e não `interface`) para caber em `Json` na gravação, sem cast.
export type ItemChecklist = {
  id: string;
  label: string;
  obrigatorio: boolean;
  tipo: TipoItem;
  unidade: string | null;
  min: number | null;
  max: number | null;
};

/** Uma resposta do operador (`autonomous_maintenance_checks.responses`). */
// `type` (e não `interface`) para caber em `Json` na gravação, sem cast.
export type RespostaItem = {
  item_id: string;
  label: string;
  status: StatusItem;
  valor: number | null;
  unidade: string | null;
};

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() !== '' ? valor : null;
}

function numeroOuNulo(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

/**
 * Lê `items` do modelo. O campo é jsonb livre no banco, então aqui ele é
 * normalizado: item sem `id` ou sem `label` é descartado (não daria para
 * responder nem para registrar), e o que falta ganha o padrão documentado no
 * comentário da coluna.
 */
export function lerItensDoTemplate(items: unknown): ItemChecklist[] {
  if (!Array.isArray(items)) return [];

  const lidos: ItemChecklist[] = [];
  for (const bruto of items) {
    if (typeof bruto !== 'object' || bruto === null) continue;
    const linha = bruto as Record<string, unknown>;
    const id = texto(linha.id);
    const label = texto(linha.label);
    if (!id || !label) continue;

    lidos.push({
      id,
      label,
      obrigatorio: linha.obrigatorio !== false,
      tipo: linha.tipo === 'medida' ? 'medida' : 'ok_nao_ok',
      unidade: texto(linha.unidade),
      min: numeroOuNulo(linha.min),
      max: numeroOuNulo(linha.max),
    });
  }
  return lidos;
}

/**
 * Status de um item de medida a partir do valor digitado. Sem valor é 'na'
 * (não aferido); fora de [min, max] é 'nao_ok'. Faixa ausente aceita qualquer
 * número — o modelo é que define o limite, não a tela.
 */
export function avaliarMedida(item: Pick<ItemChecklist, 'min' | 'max'>, valor: number | null): StatusItem {
  if (valor === null) return 'na';
  if (item.min !== null && valor < item.min) return 'nao_ok';
  if (item.max !== null && valor > item.max) return 'nao_ok';
  return 'ok';
}

/**
 * O registro inteiro. Um único item não-ok basta: é isso que o gestor precisa
 * ver no painel, e é o que `listar_abnormalidades_autonomas` filtra por
 * `abnormality_found`.
 */
export function statusDoRegistro(respostas: readonly RespostaItem[]): {
  status: StatusRegistro;
  abnormality_found: boolean;
} {
  const achou = respostas.some((r) => r.status === 'nao_ok');
  return { status: achou ? 'abnormalidade' : 'concluido', abnormality_found: achou };
}

/** Contagem por status, para o resumo da tela. */
export function resumoRespostas(respostas: readonly RespostaItem[]): { ok: number; nao_ok: number; na: number } {
  return {
    ok: respostas.filter((r) => r.status === 'ok').length,
    nao_ok: respostas.filter((r) => r.status === 'nao_ok').length,
    na: respostas.filter((r) => r.status === 'na').length,
  };
}

/**
 * Impedimentos para enviar. Lista vazia = pode gravar. As mensagens são as que
 * a tela mostra, uma por item, em português.
 */
export function validarRespostas(
  itens: readonly ItemChecklist[],
  respostas: readonly RespostaItem[],
): string[] {
  const porItem = new Map(respostas.map((r) => [r.item_id, r]));
  const erros: string[] = [];

  for (const item of itens) {
    const resposta = porItem.get(item.id);

    if (!item.obrigatorio) continue;

    if (!resposta || resposta.status === 'na') {
      erros.push(
        item.tipo === 'medida'
          ? `Informe a medida de "${item.label}".`
          : `Responda "${item.label}".`,
      );
      continue;
    }

    if (item.tipo === 'medida' && resposta.valor === null) {
      erros.push(`Informe a medida de "${item.label}".`);
    }
  }

  return erros;
}

/**
 * Monta as respostas a gravar a partir do que está na tela. `bruto` é o que o
 * operador preencheu: para 'ok_nao_ok' o status escolhido, para 'medida' o
 * valor digitado — o status da medida sai da faixa do modelo, nunca do clique.
 */
export function montarRespostas(
  itens: readonly ItemChecklist[],
  bruto: Readonly<Record<string, { status?: StatusItem; valor?: string | number | null }>>,
): RespostaItem[] {
  return itens.map((item) => {
    const entrada = bruto[item.id] ?? {};

    if (item.tipo === 'medida') {
      const valor = numeroOuNulo(entrada.valor);
      return {
        item_id: item.id,
        label: item.label,
        status: avaliarMedida(item, valor),
        valor,
        unidade: item.unidade,
      };
    }

    return {
      item_id: item.id,
      label: item.label,
      status: entrada.status ?? 'na',
      valor: null,
      unidade: null,
    };
  });
}

/** Prefixo da linha que registra o encerramento feito pela gestão. */
const PREFIXO_ENCERRAMENTO = 'Encerrada pela gestão: ';

/**
 * Nota do encerramento da abnormalidade pela gestão.
 *
 * `status` só aceita 'concluido' | 'abnormalidade' (CHECK da tabela), então
 * encerrar é voltar o registro para 'concluido' — e o que foi feito só fica
 * registrado se a nota do operador for preservada: a conclusão da gestão é
 * somada abaixo dela, nunca por cima.
 */
export function notaDeEncerramento(notasAtuais: string | null, conclusao: string): string {
  const anterior = notasAtuais?.trim() ?? '';
  const encerramento = `${PREFIXO_ENCERRAMENTO}${conclusao.trim()}`;
  return anterior === '' ? encerramento : `${anterior}\n${encerramento}`;
}

/**
 * Separa a observação do operador das linhas de encerramento da gestão.
 *
 * Não existe `closed_by`/`closed_at` na tabela: a linha "Encerrada pela gestão"
 * é a única prova de que a ocorrência foi tratada. Como o encerramento sempre
 * soma no fim, tudo a partir da primeira linha com o prefixo é da gestão.
 */
export function separarNotas(notas: string | null): { operador: string; encerramento: string } {
  const linhas = (notas ?? '').split('\n');
  const inicio = linhas.findIndex((linha) => linha.startsWith(PREFIXO_ENCERRAMENTO));
  if (inicio === -1) return { operador: notas ?? '', encerramento: '' };
  return {
    operador: linhas.slice(0, inicio).join('\n'),
    encerramento: linhas.slice(inicio).join('\n'),
  };
}

/**
 * Observação a gravar numa correção: o texto editado na tela volta por cima
 * apenas da parte do operador — o que a gestão escreveu ao encerrar continua no
 * registro, porque quem corrige não é quem encerrou.
 */
export function notasDaCorrecao(notasAtuais: string | null, observacao: string): string | null {
  const { encerramento } = separarNotas(notasAtuais);
  const junto = [observacao.trim(), encerramento].filter((parte) => parte !== '').join('\n');
  return junto === '' ? null : junto;
}

/**
 * Par (`status`, `abnormality_found`) a gravar numa correção.
 *
 * Recalcular sempre pelas respostas desfaz o encerramento da gestão: ela zera
 * `abnormality_found` mas as respostas continuam com o item 'nao_ok' que o
 * operador encontrou (não se reescreve o que ele viu). Registro já encerrado é
 * justamente esse par — sem pendência e com item não-ok —, e salvar uma
 * correção nele não pode ressuscitar a ocorrência já tratada. Só item não-ok
 * que ainda não estava assim no encerramento reabre.
 */
export function estadoDaCorrecao(
  anteriores: readonly RespostaItem[],
  abnormalidadeAnterior: boolean,
  corrigidas: readonly RespostaItem[],
): { status: StatusRegistro; abnormality_found: boolean } {
  const recalculado = statusDoRegistro(corrigidas);
  if (!recalculado.abnormality_found) return recalculado;

  const encerrada = !abnormalidadeAnterior && anteriores.some((r) => r.status === 'nao_ok');
  if (!encerrada) return recalculado;

  const jaEncerrados = new Set(
    anteriores.filter((r) => r.status === 'nao_ok').map((r) => r.item_id),
  );
  const reabre = corrigidas.some((r) => r.status === 'nao_ok' && !jaEncerrados.has(r.item_id));
  return reabre ? recalculado : { status: 'concluido', abnormality_found: false };
}


/**
 * Rascunho de um item na tela da coordenação. Tudo texto porque vem de
 * `<input>`; `id` vazio = item novo, que ainda vai ganhar identificador.
 */
export interface RascunhoItem {
  id: string;
  label: string;
  obrigatorio: boolean;
  tipo: TipoItem;
  unidade: string;
  min: string;
  max: string;
}

/** Item existente de volta para a tela de edição. */
export function rascunhoDoItem(item: ItemChecklist): RascunhoItem {
  return {
    id: item.id,
    label: item.label,
    obrigatorio: item.obrigatorio,
    tipo: item.tipo,
    unidade: item.unidade ?? '',
    min: item.min === null ? '' : String(item.min),
    max: item.max === null ? '' : String(item.max),
  };
}

function identificadorDoRotulo(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

/**
 * Converte o rascunho no `items` que vai para o jsonb do modelo.
 *
 * O `item_id` das respostas já gravadas aponta para este `id`, então item que
 * já existia conserva o seu: renomear o rótulo não pode desconectar o
 * histórico. Item novo ganha identificador derivado do rótulo, único dentro do
 * modelo. Linha sem rótulo é descartada — é a linha em branco do formulário.
 */
export function montarItensDoModelo(rascunhos: readonly RascunhoItem[]): ItemChecklist[] {
  const usados = new Set<string>();
  const itens: ItemChecklist[] = [];

  for (const rascunho of rascunhos) {
    const label = rascunho.label.trim();
    if (label === '') continue;

    const base = rascunho.id.trim() || identificadorDoRotulo(label) || 'item';
    let id = base;
    let sufixo = 2;
    while (usados.has(id)) {
      id = `${base}_${sufixo}`;
      sufixo += 1;
    }
    usados.add(id);

    const medida = rascunho.tipo === 'medida';
    itens.push({
      id,
      label,
      obrigatorio: rascunho.obrigatorio,
      tipo: rascunho.tipo,
      unidade: medida ? texto(rascunho.unidade) : null,
      min: medida ? numeroOuNulo(rascunho.min) : null,
      max: medida ? numeroOuNulo(rascunho.max) : null,
    });
  }

  return itens;
}

/**
 * Impedimentos para salvar o modelo. Lista vazia = pode gravar.
 *
 * A faixa invertida tem de travar aqui: o banco não a valida e `avaliarMedida`
 * marcaria toda medida como 'nao_ok', enchendo o painel de abnormalidade falsa.
 */
export function validarModelo(nome: string, rascunhos: readonly RascunhoItem[]): string[] {
  const erros: string[] = [];

  if (nome.trim() === '') erros.push('Dê um nome ao modelo de checklist.');

  const itens = montarItensDoModelo(rascunhos);
  if (itens.length === 0) erros.push('Inclua pelo menos um item com descrição.');

  for (const item of itens) {
    if (item.tipo === 'medida' && item.min !== null && item.max !== null && item.min > item.max) {
      erros.push(`A faixa de "${item.label}" está invertida: o mínimo é maior que o máximo.`);
    }
  }

  return erros;
}
