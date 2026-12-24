import RouteHubView, {
  buildRouteHubMetadata,
} from '../../../components/pages/RouteHubView.jsx';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  return buildRouteHubMetadata(slug, 'ru');
}

export default async function RouteHubPage({ params }) {
  const { slug } = await params;
  return <RouteHubView slug={slug} locale="ru" />;
}
