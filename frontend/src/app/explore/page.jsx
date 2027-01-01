import ExplorePageView, {
  buildExploreMetadata,
} from '../../components/pages/ExplorePageView.jsx';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return buildExploreMetadata('ru');
}

export default function ExplorePage() {
  return <ExplorePageView locale="ru" />;
}
