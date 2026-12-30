import { z } from 'zod';

/**
 * A.18b.63: mensagens de validacao do zod em portugues.
 *
 * Sem isto, um campo invalido mostrava "Invalid email" ou "Too small: expected
 * string to have >=1 characters" no formulario em portugues. O zod 4 traz o
 * locale pt-BR pronto; aqui so o aplicamos no bootstrap.
 */
export function configurarValidacaoEmPortugues(): void {
  z.config(z.locales.ptBR());
}