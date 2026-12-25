import LegalPageView, { buildLegalMetadata } from '../../../components/pages/LegalPageView.jsx';

export async function generateMetadata() {
  return buildLegalMetadata('analytics', 'en');
}

export default function EnAnalyticsPolicyPage() {
  return <LegalPageView pageKey="analytics" locale="en" />;
}
