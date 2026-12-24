import LegalPageView, { buildLegalMetadata } from '../../components/pages/LegalPageView.jsx';

export async function generateMetadata() {
  return buildLegalMetadata('contacts', 'ru');
}

export default function ContactsPage() {
  return <LegalPageView pageKey="contacts" locale="ru" />;
}
