import OriginHubView, {
  buildOriginHubMetadata,
} from '../../../../components/pages/OriginHubView.jsx';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { city } = await params;
  return buildOriginHubMetadata(city, 'en');
}

export default async function EnOriginHubPage({ params }) {
  const { city } = await params;
  return <OriginHubView citySlug={city} locale="en" />;
}
