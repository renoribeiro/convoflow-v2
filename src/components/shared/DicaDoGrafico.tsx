/**
 * A caixa que aparece ao passar o dedo ou o mouse num gráfico (recharts), e as
 * props dos eixos. Uma peça só para todos os gráficos do sistema.
 *
 * Por que existe (checkup 2026-12, T12): o `<Tooltip />` padrão do recharts
 * desenha uma caixa BRANCA com texto escuro e os eixos sem classe saem em cinza
 * fixo. No tema escuro a caixa estourava na tela e os números dos eixos quase
 * sumiam. Aqui a caixa usa as cores do tema (popover, borda, texto) e o número
 * sai no formato brasileiro.
 *
 * Uso:
 *   <XAxis dataKey="dia" {...PROPS_DO_EIXO} />
 *   <YAxis {...PROPS_DO_EIXO} allowDecimals={false} />
 *   <Tooltip content={<DicaDoGrafico />} />
 *
 * `src/components/shared/DicaDoGrafico.test.tsx` reprova gráfico que volte a
 * usar o Tooltip padrão ou eixo sem essas props.
 */

const numero = new Intl.NumberFormat('pt-BR');

interface ItemDaDica {
  name?: string | number;
  value?: number | string | Array<number | string>;
  color?: string;
  payload?: { fill?: string; color?: string } & Record<string, unknown>;
}

export interface DicaDoGraficoProps {
  active?: boolean;
  payload?: ItemDaDica[];
  label?: string | number;
  /** Troca o número mostrado (ex.: acrescentar a porcentagem da fatia). */
  formatarValor?: (valor: number | string, item: ItemDaDica) => string;
}

function textoDoValor(valor: ItemDaDica['value']): string {
  if (Array.isArray(valor)) return valor.map(textoDoValor).join(' a ');
  if (typeof valor === 'number') return numero.format(valor);
  return valor === undefined || valor === null ? '' : String(valor);
}

export const DicaDoGrafico = ({ active, payload, label, formatarValor }: DicaDoGraficoProps) => {
  if (!active || !payload?.length) return null;
  const temRotulo = label !== undefined && label !== null && label !== '';
  return (
    <div
      data-dica-do-grafico
      className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-medium"
    >
      {temRotulo && <p className="mb-1 font-medium text-foreground">{label}</p>}
      {payload.map((item, i) => {
        const cor = item.color ?? item.payload?.fill ?? item.payload?.color;
        const valor =
          formatarValor && item.value !== undefined && !Array.isArray(item.value)
            ? formatarValor(item.value, item)
            : textoDoValor(item.value);
        return (
          <p key={`${item.name ?? i}`} className="flex items-center gap-1.5 text-muted-foreground">
            {cor && (
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: cor }}
              />
            )}
            {item.name}: <span className="font-medium text-foreground">{valor}</span>
          </p>
        );
      })}
    </div>
  );
};

/** Props dos eixos X e Y: texto pequeno na cor de texto secundário do tema. */
export const PROPS_DO_EIXO = {
  tick: { fontSize: 11 },
  className: 'fill-muted-foreground',
  tickLine: false,
  axisLine: false,
} as const;

/** Classe da grade do fundo, na cor de borda do tema. */
export const CLASSE_DA_GRADE = 'stroke-border';
