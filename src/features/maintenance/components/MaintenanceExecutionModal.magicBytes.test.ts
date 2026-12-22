import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A.1.44: as evidencias da execucao de manutencao subiam sem conferir o
// conteudo real do arquivo; um executavel renomeado passava pela extensao.
const origem = readFileSync(
  path.resolve(__dirname, 'MaintenanceExecutionModal.tsx'),
  'utf8',
);

const extrairHandler = (nome: string): string => {
  const inicio = origem.indexOf(`const ${nome} = async`);
  expect(inicio).toBeGreaterThan(-1);
  const fim = origem.indexOf('\n  };', inicio);
  return origem.slice(inicio, fim);
};

describe('MaintenanceExecutionModal - magic bytes nas evidencias (A.1.44)', () => {
  it.each(['handleFileUpload', 'handleAlertEvidenceUpload'])(
    '%s valida o arquivo original antes de comprimir e subir',
    (nome) => {
      const trecho = extrairHandler(nome);
      const posValidacao = trecho.indexOf('await validateFileMagicBytes(file)');
      const posCompressao = trecho.indexOf('await compressImage(file)');
      const posUpload = trecho.indexOf('await uploadOwnedFile(');
      expect(posValidacao).toBeGreaterThan(-1);
      expect(posCompressao).toBeGreaterThan(posValidacao);
      expect(posUpload).toBeGreaterThan(posCompressao);
      expect(trecho).toMatch(/if \(!validacao\.isValid\) \{[\s\S]*return;/);
    },
  );
});
