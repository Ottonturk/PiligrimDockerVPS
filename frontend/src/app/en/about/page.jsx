import LegalPageView, { buildLegalMetadata } from '../../../components/pages/LegalPageView.jsx';

export async function generateMetadata() {
  return buildLegalMetadata('about', 'en');
}

export default function EnAboutPage() {
  return <LegalPageView pageKey="about" locale="en" />;
}
