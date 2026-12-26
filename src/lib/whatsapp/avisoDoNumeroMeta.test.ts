import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  quemRecebeAvisoDoNumero,
  textoContaDoNumeroMudou,
  textoNumeroRestrito,
  textoQualidadeCaiu,
  type PerfilParaAviso,
} from '../../../supabase/functions/_shared/aviso-do-numero-meta.ts';

/**
 * Checkup C31: o aviso da Meta no sino ia para a Loja inteira (Atendentes e
 * perfis suspensos inclusive), não chegava ao Gerente da Conta, e trazia o
 * caminho de um arquivo interno e códigos crus em inglês. Valores inventados.
 */

const LOJA = 'aaaaaaaa-0000-4000-8000-000000000002';
const CONTA = 'aaaaaaaa-0000-4000-8000-000000000001';
const OUTRA_LOJA = 'aaaaaaaa-0000-4000-8000-000000000003';

const p = (user_id: string, role: string, tenant_id: string | null, status = 'active'): PerfilParaAviso => ({
  user_id,
  role,
  status,
  tenant_id,
});

describe('quem recebe o aviso do número da Meta', () => {
  const perfis = [
    p('u-gestor', 'gestor', LOJA),
    p('u-gestor-suspenso', 'gestor', LOJA, 'suspended'),
    p('u-atendente', 'atendente', LOJA),
    p('u-gerente-conta', 'gerente', CONTA),
    p('u-gerente-pendente', 'gerente', CONTA, 'pending'),
    p('u-gestor-outra-loja', 'gestor', OUTRA_LOJA),
    p('u-super', 'superadmin', null),
    p('u-super-apagado', 'superadmin', null, 'deleted'),
  ];

  it('só Gestor ativo da Loja, Gerente ativo da Conta e Superadmin ativo', () => {
    expect(quemRecebeAvisoDoNumero(perfis, LOJA, CONTA).sort()).toEqual(['u-gerente-conta', 'u-gestor', 'u-super']);
  });

  it('uma pessoa com dois papéis recebe uma vez só', () => {
    const duplo = [p('u-x', 'gestor', LOJA), p('u-x', 'superadmin', null), p('u-x', 'gerente', CONTA)];
    expect(quemRecebeAvisoDoNumero(duplo, LOJA, CONTA)).toEqual(['u-x']);
  });

  it('Loja sem Conta acima: o Gerente da própria Loja recebe', () => {
    expect(quemRecebeAvisoDoNumero([p('u-g', 'gerente', LOJA)], LOJA, null)).toEqual(['u-g']);
  });

  it('perfil sem user_id (convite antigo) fica de fora', () => {
    expect(quemRecebeAvisoDoNumero([{ user_id: null, role: 'gestor', status: 'active', tenant_id: LOJA }], LOJA, CONTA)).toEqual([]);
  });
});

describe('textos do aviso', () => {
  const todos = [
    textoNumeroRestrito('Loja Exemplo'),
    textoContaDoNumeroMudou('Loja Exemplo'),
    textoQualidadeCaiu('Loja Exemplo', 'RED'),
    textoQualidadeCaiu('Loja Exemplo', undefined),
  ];

  it('sem caminho de arquivo, sem código cru e sem inglês', () => {
    for (const t of todos) {
      expect(t).not.toMatch(/SKILL|\.md|\.agent|rating|RESTRICTED|FLAGGED|DOWNGRADE|\bRED\b|YELLOW/);
    }
  });

  it('as frases combinadas', () => {
    expect(textoNumeroRestrito('Loja Exemplo')).toBe(
      'A Meta restringiu o número "Loja Exemplo". Pare as campanhas desse número e confira as mensagens enviadas. Se precisar de ajuda, fale com o suporte do ConvoFlow.',
    );
    expect(textoQualidadeCaiu('Loja Exemplo', 'RED')).toBe(
      'A Meta baixou a qualidade do número "Loja Exemplo" (nota: vermelha). Envie menos mensagens em massa por alguns dias para não ser restrito.',
    );
    expect(textoQualidadeCaiu('Loja Exemplo', 'YELLOW')).toMatch(/\(nota: amarela\)/);
    expect(textoQualidadeCaiu('Loja Exemplo', null)).not.toMatch(/nota/);
  });

  it('o meta-webhook usa a regra e os textos daqui', () => {
    const fonte = readFileSync(resolve(__dirname, '../../../supabase/functions/meta-webhook/index.ts'), 'utf8');
    expect(fonte).toContain('quemRecebeAvisoDoNumero(');
    expect(fonte).not.toMatch(/\.agent\/skills\/whatsapp-policies\/SKILL\.md\)/);
    expect(fonte).not.toMatch(/rating \$\{quality\}/);
    // A leitura antiga: todos os perfis do tenant, sem cargo nem situação.
    expect(fonte).not.toMatch(/\.select\('user_id'\)\s*\.eq\('tenant_id', inst\.tenant_id\)/);
  });
});
