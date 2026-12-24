import SearchPageView, {
  buildSearchMetadata,
} from '../../components/pages/SearchPageView.jsx';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return buildSearchMetadata('ru');
}

export default async function SearchPage({ searchParams }) {
  return <SearchPageView searchParams={searchParams} locale="ru" />;
}
