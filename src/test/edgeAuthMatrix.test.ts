/**
 * A.15.53 — matriz função × autenticação das Edge Functions.
 *
 * Cada função declara aqui quem pode chamá-la. O teste cai quando aparece uma
 * função sem linha na tabela ou quando a guarda declarada some do código.
 * Qualquer guarda reconhecida da classe serve, e função pública pode ganhar
 * guarda sem quebrar: o que se trava é perder proteção.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

type Papel = 'admin' | 'manager' | 'coordinator' | 'operator';
type Classe = 'sessao+papel' | 'sessao' | 'cron' | 'usuario ou cron' | 'assinatura' | 'publica';

interface Regra {
  classe: Classe;
  /** Papéis admitidos pela sessão; ausente = qualquer sessão válida. */
  papeis?: Papel[];
  /** A sessão também precisa de MFA (AAL2). */
  aal2?: true;
  /** Obrigatório para função pública; nas demais, detalhe que a classe não diz. */
  nota?: string;
}

const GESTAO: Papel[] = ['admin', 'coordinator', 'manager'];

const MATRIZ: Record<string, Regra> = {
  'admin-reset-mfa': { classe: 'sessao+papel', papeis: GESTAO },
  'apply-signed-lot-status': {
    classe: 'sessao',
    nota: 'Assinatura eletrônica: além da sessão, confere a senha de quem assina.',
  },
  'approve-password-reset': { classe: 'sessao+papel', papeis: GESTAO, aal2: true },
  'auth-hooks-password-verification': { classe: 'assinatura', nota: 'Auth Hook do Supabase (Standard Webhooks).' },
  'auto-promote-jobs': { classe: 'usuario ou cron', papeis: GESTAO },
  'backup-scheduler': { classe: 'cron' },
  'bitrix24-sync': {
    classe: 'assinatura',
    nota: 'Webhook do Bitrix valida verifyBitrixWebhookSecret; a UI usa authenticate().',
  },
  'calculate-inventory-intelligence': { classe: 'usuario ou cron', papeis: ['admin'] },
  'calculate-rankings': { classe: 'usuario ou cron', papeis: ['admin', 'coordinator'] },
  'check-login-lockout': {
    classe: 'publica',
    nota: 'Roda antes do login; só record_success exige a sessão do próprio e-mail.',
  },
  'cleanup-security-logs': { classe: 'cron' },
  'create-operator': { classe: 'sessao+papel', papeis: ['admin', 'coordinator'], aal2: true },
  'cron-alert-email': { classe: 'cron' },
  'cron-cleanup': { classe: 'cron' },
  'csp-report': {
    classe: 'publica',
    nota: 'O navegador envia o relatório CSP sem Authorization; há teto e dedupe.',
  },
  'daily-maintenance-summary': { classe: 'usuario ou cron' },
  'delete-user-account': {
    classe: 'sessao+papel',
    papeis: ['admin'],
    nota: 'O MFA (AAL2) é cobrado pela RPC anonymize_user, com o JWT do chamador.',
  },
  'erp-api': {
    classe: 'sessao+papel',
    papeis: GESTAO,
    nota: 'Também aceita x-api-key e, em cadastros/snapshot, o segredo do cron.',
  },
  'eventos-despachante': { classe: 'cron' },
  'eventos-inbox': { classe: 'assinatura' },
  'excel-export': { classe: 'sessao+papel', papeis: GESTAO },
  'external-db-bridge': { classe: 'sessao+papel', papeis: ['admin', 'manager'], aal2: true },
  'health-check': { classe: 'usuario ou cron' },
  'health-monitor': { classe: 'cron' },
  'image-optimizer': { classe: 'sessao' },
  'metrics-collector': { classe: 'cron' },
  'ml-predictions': { classe: 'sessao+papel', papeis: GESTAO },
  'new-device-alert': { classe: 'sessao' },
  'pdf-generator': { classe: 'sessao+papel', papeis: GESTAO },
  'query-telemetry': { classe: 'usuario ou cron', nota: 'A sessão precisa de vínculo ativo em user_roles.' },
  'security-alert': { classe: 'usuario ou cron' },
  'send-email-report': { classe: 'usuario ou cron', papeis: ['admin', 'coordinator'] },
  'send-loss-risk-alert': { classe: 'cron' },
  'send-push-notification': {
    classe: 'sessao',
    nota: 'Também aceita a service role; broadcast e aviso a terceiros são só da gestão.',
  },
  'send-tpm-email': { classe: 'cron' },
  'technical-assistant': { classe: 'sessao' },
  'tpm-notification-test': { classe: 'sessao+papel', papeis: ['admin', 'manager', 'coordinator', 'operator'] },
  'tpm-notifications': { classe: 'cron' },
  'update-operator': { classe: 'sessao+papel', papeis: ['admin', 'coordinator'], aal2: true },
  'validate-login-ip': { classe: 'cron' },
  'webhook-dispatch': { classe: 'usuario ou cron' },
  'webhook-handler': { classe: 'assinatura' },
};

const SESSAO = /\bauthenticate\(|\bidentificarChamador\(|\.auth\.getUser\(/;
const CRON = /\brequireCronSecret\(|\brequireUserOrCronSecret\(|\bcriarHandlerDespachante\(/;
const ASSINATURA =
  /\bverifyBitrixWebhookSecret\(|\bverificarAssinaturaAuthHook\(|\bverifyWebhook\(|crypto\.subtle\.verify\(|\bcriarHandlerRecebedor\(/;

const raiz = path.resolve(process.cwd(), 'supabase/functions');

const pastas = readdirSync(raiz, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(path.join(raiz, d.name, 'index.ts')))
  .map((d) => d.name)
  .sort();

/** Código da função (sem testes e sem comentários, que também citam as guardas). */
function codigo(nome: string): string {
  const pasta = path.join(raiz, nome);
  return readdirSync(pasta)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => readFileSync(path.join(pasta, f), 'utf8'))
    .join('\n')
    .replace(/^\s*\/\*[\s\S]*?\*\//gm, '')
    .replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
}

/** Listas literais de papéis do código; `requireElevatedAal2` sem lista usa as três de gestão. */
function listasDePapeis(fonte: string): string[] {
  const listas = [...fonte.matchAll(/\[(\s*['"](?:admin|manager|coordinator|operator)['"]\s*,?)+\s*\]/g)].map(
    (m) => [...m[0].matchAll(/\w+/g)].map((p) => p[0]).sort().join(','),
  );
  if (/requireElevatedAal2\(\s*[\w.]+,\s*\{[^}]*\}\s*\)/.test(fonte)) listas.push([...GESTAO].sort().join(','));
  return listas;
}

describe('matriz de autenticação das edge functions', () => {
  it('toda função tem linha na matriz e toda linha tem função', () => {
    expect(Object.keys(MATRIZ).sort()).toEqual(pastas);
  });

  it.each(Object.entries(MATRIZ))('%s mantém a guarda declarada', (nome, regra) => {
    const fonte = codigo(nome);
    if (regra.classe === 'publica') {
      expect(regra.nota, 'função pública precisa de justificativa').toBeTruthy();
      return;
    }
    if (regra.classe === 'assinatura') expect(fonte).toMatch(ASSINATURA);
    if (regra.classe === 'cron' || regra.classe === 'usuario ou cron') expect(fonte).toMatch(CRON);
    if (regra.classe === 'sessao' || regra.classe === 'sessao+papel') expect(fonte).toMatch(SESSAO);
    if (regra.classe === 'usuario ou cron') {
      expect(fonte.includes('requireUserOrCronSecret(') || SESSAO.test(fonte)).toBe(true);
    }
    if (regra.papeis) {
      expect(listasDePapeis(fonte), 'papéis admitidos sumiram do código').toContain(
        [...regra.papeis].sort().join(','),
      );
    }
    if (regra.aal2) expect(fonte).toMatch(/\brequire(Elevated)?Aal2\(/);
  });

  it('só dispensa o JWT no gateway quem autentica por outro meio ou é pública', () => {
    const config = readFileSync(path.resolve(process.cwd(), 'supabase/config.toml'), 'utf8');
    const semJwt = [...config.matchAll(/^\[functions\.([\w-]+)\]\s*\nverify_jwt\s*=\s*false/gm)].map((m) => m[1]);
    expect(semJwt.length).toBeGreaterThan(0);
    for (const nome of semJwt) {
      expect(['publica', 'assinatura', 'cron'], nome).toContain(MATRIZ[nome]?.classe);
    }
  });
});
