import type { ReactNode } from 'react';
import { useDevice } from '@/hooks/use-device';
import { cn } from '@/lib/utils';

export interface ResponsiveTableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  /** Coluna irrelevante no celular quando a tabela e usada em modo compacto. */
  hideMobile?: boolean;
  className?: string;
}

export interface ResponsiveTableProps<T> {
  data: T[];
  columns: ResponsiveTableColumn<T>[];
  keyExtractor: (row: T) => string;
  /** Quando informado, no celular a lista vira cartoes em vez de tabela. */
  mobileCard?: (row: T) => ReactNode;
  emptyMessage?: string;
  className?: string;
}

/**
 * Tabela que se adapta ao tamanho da tela.
 *
 * No celular a tabela de 8 colunas exige rolagem horizontal e a pessoa perde a
 * referencia do cabecalho. Aqui: coluna marcada `hideMobile` sai da tela pequena
 * e, quando o chamador informa `mobileCard`, a lista vira cartao — o conteudo
 * inteiro cabe na largura do aparelho.
 */
export function ResponsiveTable<T>({
  data,
  columns,
  keyExtractor,
  mobileCard,
  emptyMessage = 'Nenhum item encontrado',
  className,
}: ResponsiveTableProps<T>) {
  const { isMobile } = useDevice();

  if (data.length === 0) {
    return (
      <div
        role="status"
        className={cn(
          'flex items-center justify-center py-10 text-sm text-muted-foreground',
          className,
        )}
      >
        {emptyMessage}
      </div>
    );
  }

  if (isMobile && mobileCard) {
    return (
      <div className={cn('flex flex-col gap-2', className)}>
        {data.map((row) => (
          <div key={keyExtractor(row)}>{mobileCard(row)}</div>
        ))}
      </div>
    );
  }

  const visiveis = isMobile ? columns.filter((c) => !c.hideMobile) : columns;

  return (
    <div className={cn('w-full overflow-x-auto', className)}>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left">
            {visiveis.map((coluna) => (
              <th key={coluna.key} scope="col" className={cn('px-3 py-2 font-medium', coluna.className)}>
                {coluna.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={keyExtractor(row)} className="border-b last:border-0">
              {visiveis.map((coluna) => (
                <td key={coluna.key} className={cn('px-3 py-2', coluna.className)}>
                  {coluna.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
