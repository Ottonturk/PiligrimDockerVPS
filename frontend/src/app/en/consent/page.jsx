import LegalPageView, { buildLegalMetadata } from '../../../components/pages/LegalPageView.jsx';

export async function generateMetadata() {
  return buildLegalMetadata('consent', 'en');
}

export default function EnConsentPage() {
  return <LegalPageView pageKey="consent" locale="en" />;
}
