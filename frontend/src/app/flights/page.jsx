import FlightsDirectoryView, {
  buildFlightsDirectoryMetadata,
} from '../../components/pages/FlightsDirectoryView.jsx';

export async function generateMetadata() {
  return buildFlightsDirectoryMetadata('ru');
}

export default function FlightsDirectoryPage() {
  return <FlightsDirectoryView locale="ru" />;
}
