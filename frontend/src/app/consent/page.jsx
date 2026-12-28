import LegalPageView, { buildLegalMetadata } from '../../components/pages/LegalPageView.jsx';

export async function generateMetadata() {
  return buildLegalMetadata('consent', 'ru');
}

export default function ConsentPage() {
  return <LegalPageView pageKey="consent" locale="ru" />;
}
