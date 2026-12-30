import { useState } from 'react';
import { Plus, Trash2, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export interface ConsumivelDaFicha {
  id: string;
  name: string;
  quantity: string;
  alternative?: string;
}

interface EditorConsumablesSectionProps {
  consumables: ConsumivelDaFicha[];
  onChange: (consumables: ConsumivelDaFicha[]) => void;
}

/**
 * A.12.4: `consumables` era um campo morto — o editor carregava e salvava o
 * jsonb, mas nao havia nenhum controle para preencher e o visualizador nunca
 * mostrava. Sem esta secao o campo nunca sai do vazio.
 */
export function EditorConsumablesSection({ consumables, onChange }: EditorConsumablesSectionProps) {
  const [novo, setNovo] = useState({ name: '', quantity: '', alternative: '' });

  const adicionar = () => {
    const nome = novo.name.trim();
    if (!nome) return;
    onChange([
      ...consumables,
      {
        id: `${Date.now()}-${consumables.length}`,
        name: nome,
        quantity: novo.quantity.trim(),
        ...(novo.alternative.trim() ? { alternative: novo.alternative.trim() } : {}),
      },
    ]);
    setNovo({ name: '', quantity: '', alternative: '' });
  };

  const remover = (id: string) => onChange(consumables.filter((c) => c.id !== id));

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <FlaskConical className="h-4 w-4 text-primary" />
        Insumos e Consumíveis ({consumables.length})
      </h3>

      <div className="space-y-2">
        {consumables.map((item) => (
          <div key={item.id} className="p-2 rounded bg-muted/20 flex items-center justify-between gap-2">
            <span className="flex-1 text-sm font-medium">{item.name}</span>
            {item.quantity && <span className="text-xs text-muted-foreground">{item.quantity}</span>}
            {item.alternative && (
              <span className="text-xs text-muted-foreground italic">alt.: {item.alternative}</span>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              aria-label={`Remover ${item.name}`}
              onClick={() => remover(item.id)}
            >
              <Trash2 className="h-3.5 w-3.5 text-destructive" />
            </Button>
          </div>
        ))}
        {consumables.length === 0 && (
          <p className="text-xs text-muted-foreground">
            Nenhum insumo cadastrado nesta ficha.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <Input
          aria-label="Nome do insumo"
          placeholder="Insumo (ex.: tinta sericryl)"
          value={novo.name}
          onChange={(e) => setNovo((p) => ({ ...p, name: e.target.value }))}
        />
        <Input
          aria-label="Quantidade do insumo"
          placeholder="Quantidade (ex.: 20 ml)"
          value={novo.quantity}
          onChange={(e) => setNovo((p) => ({ ...p, quantity: e.target.value }))}
        />
        <Input
          aria-label="Alternativa do insumo"
          placeholder="Alternativa (opcional)"
          value={novo.alternative}
          onChange={(e) => setNovo((p) => ({ ...p, alternative: e.target.value }))}
        />
        <Button onClick={adicionar} disabled={!novo.name.trim()} className="gap-1">
          <Plus className="h-4 w-4" /> Adicionar
        </Button>
      </div>
    </div>
  );
}
