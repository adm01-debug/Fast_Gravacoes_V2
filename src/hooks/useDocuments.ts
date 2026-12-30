import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { uploadOwnedFile, removeStoredFile } from '@/lib/storage';
import { validateFileMagicBytes } from '@/lib/file-validation';
import { DOCUMENT_MIME_TIPOS } from '@/lib/documentFileLimits';

/**
 * A.1.44: extensao e content-type vinham do navegador, entao um .exe renomeado
 * para .pdf passava pela regra de nome e chegava ao balde. Confere os magic
 * bytes antes de subir; heic/heif ficam fora porque o `file-type` nao identifica
 * o container sem a caixa `ftyp`, e recusar foto de iPhone seria regressao.
 */
const MAGIC_BYTES_OBRIGATORIO = DOCUMENT_MIME_TIPOS.filter((tipo) => !tipo.includes('hei'));

async function recusaPorConteudo(file: File): Promise<string | null> {
  const validacao = await validateFileMagicBytes(file, MAGIC_BYTES_OBRIGATORIO);
  if (validacao.isValid) return null;
  return `O conteudo do arquivo nao corresponde ao formato: ${validacao.error}`;
}
import { useToast } from '@/hooks/use-toast';
import { createAppError } from '@/lib/errorHandling';
import { defaultQueryOptions, STALE_TIMES } from '@/lib/queryConfig';

export interface TechnicalDocument {
  id: string;
  technical_sheet_id: string | null;
  title: string;
  description: string | null;
  file_url: string;
  file_name: string;
  file_size: number;
  file_type: string;
  version: number;
  is_current: boolean;
  status: 'pending' | 'approved' | 'rejected';
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
  technical_sheets?: { id: string; title: string };
}

export interface DocumentVersion {
  id: string;
  document_id: string;
  version: number;
  file_url: string;
  file_name: string;
  file_size: number;
  change_notes: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export const useDocuments = (technicalSheetId?: string) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch documents
  const documentsQuery = useQuery({
    queryKey: ['technical-documents', technicalSheetId],
    queryFn: async () => {
      let query = supabase
        .from('technical_documents')
        .select(`
          *,
          technical_sheets (id, title)
        `)
        .eq('is_current', true)
        .order('created_at', { ascending: false });

      if (technicalSheetId) {
        query = query.eq('technical_sheet_id', technicalSheetId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as TechnicalDocument[];
    },
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });

  // Upload document
  const uploadDocument = useMutation({
    mutationFn: async ({
      file,
      title,
      description,
      technicalSheetId: sheetId,
    }: {
      file: File;
      title: string;
      description?: string;
      technicalSheetId?: string;
    }) => {
      const recusa = await recusaPorConteudo(file);
      if (recusa) throw new Error(recusa);

      const { data: userData } = await supabase.auth.getUser();

      // Upload file to storage. O nome do objeto e so uuid + extensao derivada
      // do tipo ja validado (A.1.44): o nome do cliente nao vai para a chave.
      const fileExt = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
      const fileName = `${crypto.randomUUID()}.${fileExt}`;
      const filePath = `documents/${fileName}`;

      // Grava o caminho do objeto: a URL assinada expirava (etapa 021).
      const upload = await uploadOwnedFile('technical-documents', filePath, file);

      // Insert document record
      const { data, error } = await supabase
        .from('technical_documents')
        .insert([{
          title,
          description: description || null,
          technical_sheet_id: sheetId || null,
          file_url: upload.path,
          file_name: file.name,
          file_size: file.size,
          file_type: file.type,
          version: 1,
          is_current: true,
          status: 'pending',
          uploaded_by: userData.user?.id,
        }])
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['technical-documents'] });
      toast({ title: 'Documento enviado com sucesso!' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao enviar documento',
        description: createAppError(error).message,
        variant: 'destructive'
      });
    },
  });

  // A.12.5 — a troca de versao existia so aqui dentro: nenhuma tela oferecia
  // o botao, entao o documento aprovado ficava preso na versao enviada. O
  // mutation passou para useCreateDocumentVersion, consumido pelo modal.
  const createVersion = useCreateDocumentVersion();

  // Approve document
  const approveDocument = useMutation({
    mutationFn: async (documentId: string) => {
      const { data: userData } = await supabase.auth.getUser();

      const { error } = await supabase
        .from('technical_documents')
        .update({
          status: 'approved',
          approved_by: userData.user?.id,
          approved_at: new Date().toISOString(),
        })
        .eq('id', documentId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['technical-documents'] });
      toast({ title: 'Documento aprovado!' });
    },
    onError: (error: Error) => {
      toast({ title: 'Erro ao aprovar documento', description: createAppError(error).message, variant: 'destructive' });
    },
  });

  // Reject document
  const rejectDocument = useMutation({
    mutationFn: async ({
      documentId,
      reason,
    }: {
      documentId: string;
      reason: string;
    }) => {
      const { error } = await supabase
        .from('technical_documents')
        .update({
          status: 'rejected',
          rejection_reason: reason,
        })
        .eq('id', documentId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['technical-documents'] });
      toast({ title: 'Documento rejeitado' });
    },
    onError: (error: Error) => {
      toast({ title: 'Erro ao rejeitar documento', description: createAppError(error).message, variant: 'destructive' });
    },
  });

  // Delete document
  const deleteDocument = useMutation({
    mutationFn: async (documentId: string) => {
      // O arquivo sai antes da linha: linha sem arquivo continua na tela e
      // pode ser excluida de novo, enquanto arquivo sem linha fica invisivel
      // no balde privado para sempre — era exatamente este o defeito.
      const { data: documento, error: readError } = await supabase
        .from('technical_documents')
        .select('file_url')
        .eq('id', documentId)
        .maybeSingle();

      if (readError) throw readError;
      if (documento?.file_url) {
        await removeStoredFile(documento.file_url, 'technical-documents');
      }

      // .select('id'): DELETE barrado por RLS volta 204 com 0 linhas, nao erro.
      const { data: removidos, error } = await supabase
        .from('technical_documents')
        .delete()
        .eq('id', documentId)
        .select('id');

      if (error) throw error;
      if (!removidos || removidos.length === 0) {
        throw new Error('Documento não removido: sem permissão para excluir.');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['technical-documents'] });
      toast({ title: 'Documento removido!' });
    },
    onError: (error: Error) => {
      toast({ title: 'Erro ao remover documento', description: createAppError(error).message, variant: 'destructive' });
    },
  });

  return {
    documents: documentsQuery.data || [],
    isLoading: documentsQuery.isLoading,
    // Etapa 166: sem o erro aqui, a lista caia no ramo de "nenhum documento"
    // quando a leitura falhava — o usuario concluia que a ficha nao tem anexo.
    error: documentsQuery.error,
    refetch: documentsQuery.refetch,
    uploadDocument,
    createVersion,
    approveDocument,
    rejectDocument,
    deleteDocument,
  };
};

/**
 * Envia uma nova versao de um documento tecnico: a versao vigente vai para o
 * historico (`document_versions`) e o documento passa a apontar para o arquivo
 * novo, voltando para "pendente" de aprovacao.
 */
export const useCreateDocumentVersion = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      documentId,
      file,
      changeNotes,
    }: {
      documentId: string;
      file: File;
      changeNotes?: string;
    }) => {
      const recusa = await recusaPorConteudo(file);
      if (recusa) throw new Error(recusa);

      const { data: userData } = await supabase.auth.getUser();

      // Get current document
      const { data: currentDoc, error: fetchError } = await supabase
        .from('technical_documents')
        .select('*')
        .eq('id', documentId)
        .single();

      if (fetchError) throw fetchError;

      // Save old version to history
      const { error: historyError } = await supabase
        .from('document_versions')
        .insert([{
          document_id: documentId,
          version: currentDoc.version,
          file_url: currentDoc.file_url,
          file_name: currentDoc.file_name,
          file_size: currentDoc.file_size,
          change_notes: changeNotes || null,
          uploaded_by: currentDoc.uploaded_by,
        }]);

      if (historyError) throw historyError;

      // Upload new file (nome de objeto: uuid + extensao, A.1.44)
      const fileExt = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
      const fileName = `${crypto.randomUUID()}.${fileExt}`;
      const filePath = `documents/${fileName}`;

      // Grava o caminho do objeto: a URL assinada expirava (etapa 021).
      const upload = await uploadOwnedFile('technical-documents', filePath, file);

      // Update document with new version
      const { data, error } = await supabase
        .from('technical_documents')
        .update({
          file_url: upload.path,
          file_name: file.name,
          file_size: file.size,
          file_type: file.type,
          version: currentDoc.version + 1,
          status: 'pending',
          uploaded_by: userData.user?.id,
          approved_by: null,
          approved_at: null,
        })
        .eq('id', documentId)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['technical-documents'] });
      queryClient.invalidateQueries({ queryKey: ['document-versions'] });
      toast({ title: 'Nova versão criada!' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao criar versão',
        description: createAppError(error).message,
        variant: 'destructive'
      });
    },
  });
};

export const useDocumentVersions = (documentId: string | null) => {
  return useQuery({
    queryKey: ['document-versions', documentId],
    queryFn: async () => {
      if (!documentId) return [];

      const { data, error } = await supabase
        .from('document_versions')
        .select('*')
        .eq('document_id', documentId)
        .order('version', { ascending: false });

      if (error) throw error;
      return data as DocumentVersion[];
    },
    enabled: !!documentId,
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });
};
