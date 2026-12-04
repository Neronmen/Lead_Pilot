import { getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/guide/page-header';
import { QuickStartButton } from '@/components/guide/quick-start';
import { OverviewView } from '@/components/overview/overview-view';

export async function generateMetadata() {
  const t = await getTranslations('overview');
  return { title: `${t('title')} · LeadPilot` };
}

export default async function OverviewPage() {
  const t = await getTranslations('overview');
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('title')} description={t('sub')} actions={<QuickStartButton />} />
      <OverviewView />
    </div>
  );
}
