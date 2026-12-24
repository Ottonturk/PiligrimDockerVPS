import FlightsDirectoryView, {
  buildFlightsDirectoryMetadata,
} from '../../../components/pages/FlightsDirectoryView.jsx';

export async function generateMetadata() {
  return buildFlightsDirectoryMetadata('en');
}

export default function EnFlightsDirectoryPage() {
  return <FlightsDirectoryView locale="en" />;
}
