import { getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/guide/page-header';
import { ReviewQueueView } from '@/components/leads/review-queue-view';

export async function generateMetadata() {
  const t = await getTranslations('review');
  return { title: `${t('title')} · LeadPilot` };
}

// The heading is rendered on the server so it follows the sign-in language at once.
export default async function ReviewPage() {
  const t = await getTranslations('review');
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('title')} description={t('sub')} />
      <ReviewQueueView />
    </div>
  );
}
