import LegalPageView, { buildLegalMetadata } from '../../components/pages/LegalPageView.jsx';

export async function generateMetadata() {
  return buildLegalMetadata('privacy', 'ru');
}

export default function PrivacyPage() {
  return <LegalPageView pageKey="privacy" locale="ru" />;
}
