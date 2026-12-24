import HomePageView, { buildHomeMetadata } from '../../components/pages/HomePageView.jsx';

export async function generateMetadata() {
  return buildHomeMetadata('en');
}

export default function EnHomePage() {
  return <HomePageView locale="en" />;
}
