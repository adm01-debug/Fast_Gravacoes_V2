import { CardTitle } from '@/components/ui/card';

export function CardTitulo() {
  return (
    <div>
      <h1>Tela</h1>
      <CardTitle>Card padrao</CardTitle>
      <CardTitle as="h2">Card pedindo h2</CardTitle>
      <CardTitle as="h3">Card dentro de secao</CardTitle>
    </div>
  );
}
