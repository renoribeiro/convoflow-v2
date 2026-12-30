import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { ESLint } from 'eslint';

// O npm run lint termina sem erro (checkup 2026-12, pacote final, D1c).
// Os dois erros que sobravam: o "arguments" do rewardful e as cópias de
// funções guardadas em ops-privado/, que não são código do projeto.
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const eslint = new ESLint({ cwd: RAIZ });

describe('lint do repositório', () => {
  it('ops-privado/ e checkup/ ficam fora do lint', async () => {
    expect(await eslint.isPathIgnored(path.join(RAIZ, 'ops-privado', 'qualquer', 'arquivo.ts'))).toBe(true);
    expect(await eslint.isPathIgnored(path.join(RAIZ, 'checkup', '2026-12', 'arquivo.ts'))).toBe(true);
  });

  it('src/lib/rewardful.ts passa no lint sem erro', async () => {
    const [resultado] = await eslint.lintFiles([path.join(RAIZ, 'src', 'lib', 'rewardful.ts')]);
    expect(resultado?.messages.filter((m) => m.severity === 2)).toEqual([]);
  }, 60_000);
});
