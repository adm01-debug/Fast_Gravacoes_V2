// Regra unica de arquivo aceito em documento tecnico. Espelha
// storage.buckets.allowed_mime_types/file_size_limit do balde
// technical-documents (migration 20261130091000, linhas 14-18).
export const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;
export const DOCUMENT_EXTENSOES = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.heic', '.heif'];

// Tipos reais aceitos, para a checagem por magic bytes. PDF entra na lista
// porque a regra do balde (technical-documents) ja aceita PDF.
export const DOCUMENT_MIME_TIPOS = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/heic',
  'image/heif',
];

export function formatFileSize(bytes: number) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/** Devolve o motivo da recusa, ou null quando o arquivo pode ser enviado. */
export function recusaDeArquivoTecnico(arquivo: File): string | null {
  if (arquivo.size > DOCUMENT_MAX_BYTES) {
    return `O arquivo tem ${formatFileSize(arquivo.size)}. O limite para documento tecnico e ${formatFileSize(DOCUMENT_MAX_BYTES)}.`;
  }
  if (!DOCUMENT_EXTENSOES.some(ext => arquivo.name.toLowerCase().endsWith(ext))) {
    return 'Formato nao aceito. Envie PDF ou imagem (PNG, JPG, WEBP, HEIC).';
  }
  return null;
}
