import LegalPageView, { buildLegalMetadata } from '../../components/pages/LegalPageView.jsx';

export async function generateMetadata() {
  return buildLegalMetadata('terms', 'ru');
}

export default function TermsPage() {
  return <LegalPageView pageKey="terms" locale="ru" />;
}
