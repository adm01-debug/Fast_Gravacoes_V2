import { MainLayout } from '@/components/layout/MainLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { DocumentsList } from '@/components/documents/DocumentsList';
import { DocumentApprovalPanel } from '@/components/documents/DocumentApprovalPanel';

export default function DocumentsPage() {
  return (
    <MainLayout>
      <div className="space-y-6">
        {/* A.18.37: titulo no PageHeader (o breadcrumb vem do MainLayout). */}
        <PageHeader
          showBreadcrumbs={false}
          title="Documentos e Instruções"
          description="Gerencie PDFs, instruções de trabalho e documentos técnicos com versionamento e aprovação"
        />

        <DocumentApprovalPanel />

        <DocumentsList />
      </div>
    </MainLayout>
  );
}
