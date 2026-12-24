import LegalPageView, { buildLegalMetadata } from '../../../components/pages/LegalPageView.jsx';

export async function generateMetadata() {
  return buildLegalMetadata('terms', 'en');
}

export default function EnTermsPage() {
  return <LegalPageView pageKey="terms" locale="en" />;
}
