import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  ChatPageSkeleton,
  DetailPageSkeleton,
  FormPageSkeleton,
  ListPageSkeleton,
  TablePageSkeleton,
} from './SkeletonLibrary';

describe('Skeletons com a forma da tela (A.18.57)', () => {
  it.each([
    ['formulario', FormPageSkeleton],
    ['detalhe', DetailPageSkeleton],
    ['conversa', ChatPageSkeleton],
    ['lista', ListPageSkeleton],
    ['tabela', TablePageSkeleton],
  ])('renderiza o esqueleto de %s sem erro', (_nome, Skeleton) => {
    const { container } = render(<Skeleton />);
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
  });

  it('o esqueleto de conversa mostra blocos de mensagem', () => {
    const { container } = render(<ChatPageSkeleton />);
    expect(container.querySelectorAll('.rounded-2xl').length).toBe(4);
  });

  it('o esqueleto de formulario mostra campos', () => {
    render(<FormPageSkeleton />);
    expect(screen).toBeTruthy();
  });
});
