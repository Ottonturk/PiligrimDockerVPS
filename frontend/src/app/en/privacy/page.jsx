import LegalPageView, { buildLegalMetadata } from '../../../components/pages/LegalPageView.jsx';

export async function generateMetadata() {
  return buildLegalMetadata('privacy', 'en');
}

export default function EnPrivacyPage() {
  return <LegalPageView pageKey="privacy" locale="en" />;
}
