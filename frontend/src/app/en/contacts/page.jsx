import LegalPageView, { buildLegalMetadata } from '../../../components/pages/LegalPageView.jsx';

export async function generateMetadata() {
  return buildLegalMetadata('contacts', 'en');
}

export default function EnContactsPage() {
  return <LegalPageView pageKey="contacts" locale="en" />;
}
