import { describe, it, expect } from 'vitest';
import {
  avaliarMedida,
  estadoDaCorrecao,
  lerItensDoTemplate,
  montarItensDoModelo,
  montarRespostas,
  notaDeEncerramento,
  notasDaCorrecao,
  resumoRespostas,
  separarNotas,
  statusDoRegistro,
  validarModelo,
  validarRespostas,
  type ItemChecklist,
  type RespostaItem,
} from './manutencaoAutonoma';

const ITEM_OK_NAO_OK: ItemChecklist = {
  id: 'limpeza', label: 'Limpeza da mesa', obrigatorio: true,
  tipo: 'ok_nao_ok', unidade: null, min: null, max: null,
};

const ITEM_MEDIDA: ItemChecklist = {
  id: 'pressao', label: 'Pressão da linha', obrigatorio: true,
  tipo: 'medida', unidade: 'bar', min: 4, max: 6,
};

describe('lerItensDoTemplate', () => {
  it('normaliza o jsonb do modelo com os padrões documentados na coluna', () => {
    expect(lerItensDoTemplate([{ id: 'a', label: 'Nível de óleo' }])).toEqual([{
      id: 'a', label: 'Nível de óleo', obrigatorio: true,
      tipo: 'ok_nao_ok', unidade: null, min: null, max: null,
    }]);
  });

  it('descarta item sem id ou sem label, que não daria para responder', () => {
    const itens = lerItensDoTemplate([
      { label: 'sem id' },
      { id: 'sem-label' },
      { id: 'bom', label: 'Ruído' },
    ]);
    expect(itens.map((i) => i.id)).toEqual(['bom']);
  });

  it('aceita items ausente ou com formato inesperado sem quebrar a tela', () => {
    expect(lerItensDoTemplate(null)).toEqual([]);
    expect(lerItensDoTemplate({})).toEqual([]);
    expect(lerItensDoTemplate(['texto solto'])).toEqual([]);
  });

  it('lê faixa de medida numérica mesmo vinda como string do jsonb', () => {
    const [item] = lerItensDoTemplate([
      { id: 'p', label: 'Pressão', tipo: 'medida', unidade: 'bar', min: '4', max: '6' },
    ]);
    expect(item.tipo).toBe('medida');
    expect(item.min).toBe(4);
    expect(item.max).toBe(6);
  });
});

describe('avaliarMedida', () => {
  it('dentro da faixa é ok; fora é abnormalidade, não "ok"', () => {
    expect(avaliarMedida(ITEM_MEDIDA, 5)).toBe('ok');
    expect(avaliarMedida(ITEM_MEDIDA, 4)).toBe('ok');
    expect(avaliarMedida(ITEM_MEDIDA, 6)).toBe('ok');
    expect(avaliarMedida(ITEM_MEDIDA, 3.9)).toBe('nao_ok');
    expect(avaliarMedida(ITEM_MEDIDA, 6.1)).toBe('nao_ok');
  });

  it('sem valor é não aferido, e faixa ausente aceita qualquer número', () => {
    expect(avaliarMedida(ITEM_MEDIDA, null)).toBe('na');
    expect(avaliarMedida({ min: null, max: null }, -273)).toBe('ok');
  });
});

describe('statusDoRegistro', () => {
  const resposta = (status: RespostaItem['status']): RespostaItem =>
    ({ item_id: 'x', label: 'x', status, valor: null, unidade: null });

  it('um item não-ok basta para o registro virar abnormalidade', () => {
    expect(statusDoRegistro([resposta('ok'), resposta('ok'), resposta('nao_ok')]))
      .toEqual({ status: 'abnormalidade', abnormality_found: true });
  });

  it('tudo ok fecha como concluido', () => {
    expect(statusDoRegistro([resposta('ok'), resposta('ok')]))
      .toEqual({ status: 'concluido', abnormality_found: false });
  });

  it("item 'na' sozinho não inventa abnormalidade", () => {
    expect(statusDoRegistro([resposta('ok'), resposta('na')]))
      .toEqual({ status: 'concluido', abnormality_found: false });
  });

  it('checklist vazio não é abnormalidade', () => {
    expect(statusDoRegistro([])).toEqual({ status: 'concluido', abnormality_found: false });
  });
});

describe('validarRespostas', () => {
  it('item obrigatório sem resposta impede o envio', () => {
    expect(validarRespostas([ITEM_OK_NAO_OK], [])).toEqual(['Responda "Limpeza da mesa".']);
  });

  it("obrigatório respondido como 'na' também impede", () => {
    const respostas: RespostaItem[] = [
      { item_id: 'limpeza', label: 'Limpeza da mesa', status: 'na', valor: null, unidade: null },
    ];
    expect(validarRespostas([ITEM_OK_NAO_OK], respostas)).toHaveLength(1);
  });

  it('medida obrigatória exige o valor, não só o status', () => {
    const respostas: RespostaItem[] = [
      { item_id: 'pressao', label: 'Pressão da linha', status: 'ok', valor: null, unidade: 'bar' },
    ];
    expect(validarRespostas([ITEM_MEDIDA], respostas)).toEqual(['Informe a medida de "Pressão da linha".']);
  });

  it('item opcional em branco não impede', () => {
    const opcional: ItemChecklist = { ...ITEM_OK_NAO_OK, obrigatorio: false };
    expect(validarRespostas([opcional], [])).toEqual([]);
  });

  it('não-ok é resposta válida: a abnormalidade é o registro, não um erro de preenchimento', () => {
    const respostas: RespostaItem[] = [
      { item_id: 'limpeza', label: 'Limpeza da mesa', status: 'nao_ok', valor: null, unidade: null },
    ];
    expect(validarRespostas([ITEM_OK_NAO_OK], respostas)).toEqual([]);
  });
});

describe('montarRespostas', () => {
  it('o status da medida sai da faixa do modelo, nunca do clique do operador', () => {
    const respostas = montarRespostas([ITEM_MEDIDA], { pressao: { status: 'ok', valor: '9' } });
    expect(respostas).toEqual([{
      item_id: 'pressao', label: 'Pressão da linha', status: 'nao_ok', valor: 9, unidade: 'bar',
    }]);
  });

  it('item não respondido entra como na, preservando a ordem do modelo', () => {
    const respostas = montarRespostas([ITEM_OK_NAO_OK, ITEM_MEDIDA], { limpeza: { status: 'nao_ok' } });
    expect(respostas.map((r) => [r.item_id, r.status])).toEqual([
      ['limpeza', 'nao_ok'],
      ['pressao', 'na'],
    ]);
  });

  it('medida com texto não numérico não vira 0: fica sem valor', () => {
    const respostas = montarRespostas([ITEM_MEDIDA], { pressao: { valor: 'cinco' } });
    expect(respostas[0].valor).toBeNull();
    expect(respostas[0].status).toBe('na');
  });
});

describe('resumoRespostas', () => {
  it('conta por status para o resumo da tela', () => {
    const r = (status: RespostaItem['status'], id: string): RespostaItem =>
      ({ item_id: id, label: id, status, valor: null, unidade: null });
    expect(resumoRespostas([r('ok', 'a'), r('ok', 'b'), r('nao_ok', 'c'), r('na', 'd')]))
      .toEqual({ ok: 2, nao_ok: 1, na: 1 });
  });
});

<<<<<<< HEAD
describe('notaDeEncerramento', () => {
  it('soma o encerramento da gestão abaixo da observação do operador', () => {
    expect(notaDeEncerramento('Vazamento na mangueira', 'Mangueira trocada.'))
      .toBe('Vazamento na mangueira\nEncerrada pela gestão: Mangueira trocada.');
  });

  it('registro sem observação fica só com a nota do encerramento', () => {
    expect(notaDeEncerramento(null, 'Ajustado no local.')).toBe('Encerrada pela gestão: Ajustado no local.');
    expect(notaDeEncerramento('   ', 'Ajustado no local.')).toBe('Encerrada pela gestão: Ajustado no local.');
  });
});

describe('separarNotas e notasDaCorrecao', () => {
  it('separa a observação do operador da linha do encerramento', () => {
    expect(separarNotas('Vazamento\nEncerrada pela gestão: Mangueira trocada.'))
      .toEqual({ operador: 'Vazamento', encerramento: 'Encerrada pela gestão: Mangueira trocada.' });
    expect(separarNotas('Só a nota do operador'))
      .toEqual({ operador: 'Só a nota do operador', encerramento: '' });
    expect(separarNotas(null)).toEqual({ operador: '', encerramento: '' });
  });

  it('a correção reescreve só a parte do operador e preserva o encerramento', () => {
    expect(notasDaCorrecao('Mesa suja\nEncerrada pela gestão: Mesa limpa.', 'Mesa estava limpa'))
      .toBe('Mesa estava limpa\nEncerrada pela gestão: Mesa limpa.');
  });

  it('apagar a observação não apaga o encerramento, e sem nenhum dos dois vira nulo', () => {
    expect(notasDaCorrecao('Mesa suja\nEncerrada pela gestão: Mesa limpa.', '   '))
      .toBe('Encerrada pela gestão: Mesa limpa.');
    expect(notasDaCorrecao(null, '  ')).toBeNull();
  });
});

describe('estadoDaCorrecao', () => {
  const naoOk: RespostaItem = { item_id: 'limpeza', label: 'Limpeza', status: 'nao_ok', valor: null, unidade: null };
  const ok: RespostaItem = { ...naoOk, status: 'ok' };
  const outroNaoOk: RespostaItem = { item_id: 'oleo', label: 'Óleo', status: 'nao_ok', valor: null, unidade: null };

  it('registro ainda aberto segue o recálculo das respostas', () => {
    expect(estadoDaCorrecao([naoOk], true, [naoOk]))
      .toEqual({ status: 'abnormalidade', abnormality_found: true });
    expect(estadoDaCorrecao([naoOk], true, [ok]))
      .toEqual({ status: 'concluido', abnormality_found: false });
  });

  it('ocorrência encerrada pela gestão não volta por uma correção que não mudou nada', () => {
    expect(estadoDaCorrecao([naoOk], false, [naoOk]))
      .toEqual({ status: 'concluido', abnormality_found: false });
  });

  it('item não-ok novo depois do encerramento reabre a ocorrência', () => {
    expect(estadoDaCorrecao([naoOk], false, [naoOk, outroNaoOk]))
      .toEqual({ status: 'abnormalidade', abnormality_found: true });
=======
const RASCUNHO_EM_BRANCO = {
  id: '', label: '', obrigatorio: true,
  tipo: 'ok_nao_ok' as const, unidade: '', min: '', max: '',
};

describe('montarItensDoModelo', () => {
  it('item novo ganha identificador derivado do rótulo', () => {
    const itens = montarItensDoModelo([
      { ...RASCUNHO_EM_BRANCO, label: 'Nível de óleo dentro da marca' },
    ]);
    expect(itens).toEqual([{
      id: 'nivel_de_oleo_dentro_da_marca', label: 'Nível de óleo dentro da marca',
      obrigatorio: true, tipo: 'ok_nao_ok', unidade: null, min: null, max: null,
    }]);
  });

  it('item que já existia conserva o id mesmo com o rótulo reescrito, para não soltar o histórico', () => {
    const itens = montarItensDoModelo([
      { ...RASCUNHO_EM_BRANCO, id: 'pressao', label: 'Pressão da linha de ar' },
    ]);
    expect(itens[0].id).toBe('pressao');
  });

  it('descarta a linha sem rótulo, que é a linha em branco do formulário', () => {
    const itens = montarItensDoModelo([
      { ...RASCUNHO_EM_BRANCO, label: 'Limpeza' },
      { ...RASCUNHO_EM_BRANCO, label: '   ' },
    ]);
    expect(itens.map((i) => i.label)).toEqual(['Limpeza']);
  });

  it('dois itens com o mesmo rótulo recebem ids distintos', () => {
    const itens = montarItensDoModelo([
      { ...RASCUNHO_EM_BRANCO, label: 'Ruído' },
      { ...RASCUNHO_EM_BRANCO, label: 'Ruído' },
    ]);
    expect(itens.map((i) => i.id)).toEqual(['ruido', 'ruido_2']);
  });

  it('faixa e unidade só valem para medida; item OK/Não OK sai limpo', () => {
    const itens = montarItensDoModelo([
      { id: '', label: 'Pressão', obrigatorio: false, tipo: 'medida', unidade: 'bar', min: '4', max: '6' },
      { id: '', label: 'Limpeza', obrigatorio: true, tipo: 'ok_nao_ok', unidade: 'bar', min: '4', max: '6' },
    ]);
    expect(itens[0]).toMatchObject({ obrigatorio: false, unidade: 'bar', min: 4, max: 6 });
    expect(itens[1]).toMatchObject({ unidade: null, min: null, max: null });
  });
});

describe('validarModelo', () => {
  it('modelo sem nome e sem item não pode ser gravado', () => {
    expect(validarModelo('  ', [RASCUNHO_EM_BRANCO])).toEqual([
      'Dê um nome ao modelo de checklist.',
      'Inclua pelo menos um item com descrição.',
    ]);
  });

  it('faixa invertida trava: senão toda medida viraria abnormalidade falsa', () => {
    const erros = validarModelo('Início de turno', [
      { id: '', label: 'Pressão', obrigatorio: true, tipo: 'medida', unidade: 'bar', min: '6', max: '4' },
    ]);
    expect(erros).toEqual(['A faixa de "Pressão" está invertida: o mínimo é maior que o máximo.']);
  });

  it('modelo completo não tem impedimento', () => {
    expect(validarModelo('Início de turno', [
      { ...RASCUNHO_EM_BRANCO, label: 'Limpeza' },
    ])).toEqual([]);
>>>>>>> origin/main
  });
});
