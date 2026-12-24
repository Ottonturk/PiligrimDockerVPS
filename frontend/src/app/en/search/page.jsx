import SearchPageView, {
  buildSearchMetadata,
} from '../../../components/pages/SearchPageView.jsx';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return buildSearchMetadata('en');
}

export default async function EnSearchPage({ searchParams }) {
  return <SearchPageView searchParams={searchParams} locale="en" />;
}
