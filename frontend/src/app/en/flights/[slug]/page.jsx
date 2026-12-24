import RouteHubView, {
  buildRouteHubMetadata,
} from '../../../../components/pages/RouteHubView.jsx';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  return buildRouteHubMetadata(slug, 'en');
}

export default async function EnRouteHubPage({ params }) {
  const { slug } = await params;
  return <RouteHubView slug={slug} locale="en" />;
}
