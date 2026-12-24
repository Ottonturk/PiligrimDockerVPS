import HomePageView, { buildHomeMetadata } from '../components/pages/HomePageView.jsx';

export async function generateMetadata() {
  return buildHomeMetadata('ru');
}

export default function HomePage() {
  return <HomePageView locale="ru" />;
}
