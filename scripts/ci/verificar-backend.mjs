/**
 * Etapa 140 (INF-03) - le a resposta do `health-check` depois do deploy.
 *
 * O deploy aplica as migrations e DEPOIS publica as funcoes. Se a segunda
 * etapa falhar, o banco fica com o esquema novo e as funcoes na versao
 * anterior - e nada avisava. Este script roda ao fim do deploy e diz, em
 * linha unica, qual dos dois estados e o real:
 *
 *   ok         backend publicado (banco + funcoes na mesma versao)
 *   parcial    esquema aplicado, funcoes na versao anterior
 *   banco      banco nao respondeu ao health-check
 *   sem-resposta  a funcao health-check nem respondeu
 *
 * Saida 0 em qualquer caso: a verificacao reporta, nao trava nova tentativa.
 */
import process from 'node:process';
import { pathToFileURL } from 'node:url';

/** Classifica a resposta do health-check. Puro, para poder ser testado. */
export function classificar({ httpStatus, body } = {}) {
  if (!httpStatus) {
    return { estado: 'sem-resposta', ok: false, motivo: 'health-check nao respondeu' };
  }
  if (httpStatus < 200 || httpStatus >= 300) {
    return { estado: 'sem-resposta', ok: false, motivo: `health-check respondeu HTTP ${httpStatus}` };
  }
  const checks = (body && typeof body === 'object' && body.checks) || {};
  const banco = checks['database:read'];
  if (!banco || banco.status === 'fail') {
    return { estado: 'banco', ok: false, motivo: 'banco nao respondeu ao health-check' };
  }
  const status = body?.status;
  if (status === 'healthy') {
    return { estado: 'ok', ok: true, motivo: 'banco e funcoes na mesma versao' };
  }
  return {
    estado: 'parcial',
    ok: false,
    motivo: 'esquema aplicado, funcoes na versao anterior',
    detalhes: Object.entries(checks)
      .filter(([, c]) => c && c.status !== 'pass')
      .map(([nome, c]) => `${nome}=${c.status}${c.output ? ` (${c.output})` : ''}`),
  };
}

async function main() {
  const url = process.env.SUPABASE_URL || '';
  const key = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '';
  if (!url) {
    console.log('::warning title=Verificacao pulada::SUPABASE_URL nao configurado nesta etapa.');
    return 0;
  }

  let httpStatus = 0;
  let body = null;
  try {
    const resp = await fetch(`${url.replace(/\/$/, '')}/functions/v1/health-check?services=db`, {
      headers: key ? { apikey: key, Authorization: `Bearer ${key}` } : {},
      signal: AbortSignal.timeout(30_000),
    });
    httpStatus = resp.status;
    body = await resp.json().catch(() => null);
  } catch (erro) {
    httpStatus = 0;
    console.log(`health-check inacessivel: ${erro instanceof Error ? erro.message : String(erro)}`);
  }

  const veredito = classificar({ httpStatus, body });
  const linha = `[verificar-backend] estado=${veredito.estado} - ${veredito.motivo}`;
  console.log(linha);
  if (veredito.detalhes?.length) console.log(veredito.detalhes.join('\n'));

  if (veredito.ok) return 0;

  // Reporta no mesmo lugar em que se acompanha o deploy, sem derrubar a
  // execucao: a falha real ja aparece no job que quebrou.
  console.log(`::error title=Backend em estado ${veredito.estado}::${veredito.motivo}. ${(veredito.detalhes || []).join('; ')}`);
  return 0;
}

const executadoDireto = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (executadoDireto) {
  main().then((codigo) => process.exit(codigo));
}