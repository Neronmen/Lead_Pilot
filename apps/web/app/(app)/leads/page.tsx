import { getTranslations } from 'next-intl/server';
import { InfoTip } from '@/components/guide/info-tip';
import { PageHeader } from '@/components/guide/page-header';
import { TierGuide } from '@/components/guide/tier-guide';
import { LeadsView } from '@/components/leads/leads-view';

export async function generateMetadata() {
  const t = await getTranslations('leads');
  return { title: `${t('title')} · LeadPilot` };
}

// The heading is rendered here, on the server, so it follows the language chosen
// at sign-in at once; the list below is client-side.
export default async function LeadsPage() {
  const t = await getTranslations('leads');
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('title')}
        description={t('sub')}
        help={
          <InfoTip label={t('helpLabel')} title={t('helpTitle')}>
            <p>{t('helpBody')}</p>
            <TierGuide />
          </InfoTip>
        }
      />
      <LeadsView />
    </div>
  );
}
