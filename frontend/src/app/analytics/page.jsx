import LegalPageView, { buildLegalMetadata } from '../../components/pages/LegalPageView.jsx';

export async function generateMetadata() {
  return buildLegalMetadata('analytics', 'ru');
}

export default function AnalyticsPolicyPage() {
  return <LegalPageView pageKey="analytics" locale="ru" />;
}
