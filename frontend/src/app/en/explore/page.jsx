import ExplorePageView, {
  buildExploreMetadata,
} from '../../../components/pages/ExplorePageView.jsx';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return buildExploreMetadata('en');
}

export default function EnExplorePage() {
  return <ExplorePageView locale="en" />;
}
