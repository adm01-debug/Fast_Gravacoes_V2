import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Library, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '@/features/auth';
import type { TechnicalSheetWithParams } from '@/hooks/technical-sheets/productionParams';
import { SheetProductionParamsView } from './SheetProductionParamsView';
import { SheetProductionParamsDialog } from './SheetProductionParamsDialog';
import { ProductionLibraryDialog } from './ProductionLibraryDialog';

/**
 * Secao "Parametros de producao" da ficha na base de conhecimento (RB-081).
 * Editar parametros e a biblioteca: so `coordinator` — a policy de
 * technical_sheets/production_inks/machine_setting_profiles e
 * app_private.has_role(...,'coordinator'), que nao herda admin (por isso nao
 * se usa `isCoordinator`, que soma admin).
 */
export function SheetProductionParamsCard({ sheet }: { sheet: TechnicalSheetWithParams }) {
  const { role } = useAuth();
  const podeEditar = role === 'coordinator';
  const [editando, setEditando] = useState(false);
  const [biblioteca, setBiblioteca] = useState(false);

  return (
    <section className="space-y-3" aria-labelledby="params-producao">
      <div className="flex items-center justify-between gap-2">
        <h3 id="params-producao" className="flex items-center gap-2 text-sm font-semibold text-primary">
          <SlidersHorizontal className="h-4 w-4" />
          Parâmetros de produção
        </h3>
        {podeEditar && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setBiblioteca(true)}>
              <Library className="h-4 w-4 mr-1" /> Biblioteca
            </Button>
            <Button size="sm" onClick={() => setEditando(true)}>
              Editar parâmetros
            </Button>
          </div>
        )}
      </div>

      <SheetProductionParamsView sheet={sheet} />

      {editando && (
        <SheetProductionParamsDialog
          sheetId={sheet.id}
          techniqueId={sheet.technique_id}
          sheet={sheet}
          open={editando}
          onOpenChange={setEditando}
        />
      )}
      {biblioteca && <ProductionLibraryDialog open={biblioteca} onOpenChange={setBiblioteca} />}
    </section>
  );
}
