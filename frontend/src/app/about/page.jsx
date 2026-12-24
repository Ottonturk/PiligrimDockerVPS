import LegalPageView, { buildLegalMetadata } from '../../components/pages/LegalPageView.jsx';

export async function generateMetadata() {
  return buildLegalMetadata('about', 'ru');
}

export default function AboutPage() {
  return <LegalPageView pageKey="about" locale="ru" />;
}
