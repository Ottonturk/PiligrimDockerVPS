import AlertsPageView, {
  buildAlertsMetadata,
} from '../../../components/pages/AlertsPageView.jsx';

export async function generateMetadata() {
  return buildAlertsMetadata('en');
}

export default function EnAlertsPage() {
  return <AlertsPageView locale="en" />;
}
