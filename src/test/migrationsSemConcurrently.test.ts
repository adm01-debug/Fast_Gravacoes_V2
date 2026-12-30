import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * `CREATE INDEX CONCURRENTLY` nao roda dentro de transacao — nem no `supabase db
 * push`/replay (implicitamente transacional), nem numa pipeline de SQL. As duas
 * migrations antigas que usavam isso derrubavam todo o "Supabase Preview" e
 * qualquer reconstrucao do banco do zero. Os indices em jobs sao pequenos o
 * bastante para o CREATE INDEX normal.
 */
const dir = resolve(process.cwd(), 'supabase/migrations');

describe('migrations reaplicaveis do zero', () => {
  it('nenhuma migration usa CREATE INDEX CONCURRENTLY', () => {
    const ofensivas = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .filter((f) =>
        readFileSync(join(dir, f), 'utf8')
          .split('\n')
          .filter((linha) => !linha.trimStart().startsWith('--'))
          .some((linha) => /CREATE\s+(UNIQUE\s+)?INDEX\s+CONCURRENTLY/i.test(linha)),
      );
    expect(ofensivas).toEqual([]);
  });
});
