import AlertsPageView, {
  buildAlertsMetadata,
} from '../../components/pages/AlertsPageView.jsx';

export async function generateMetadata() {
  return buildAlertsMetadata('ru');
}

export default function AlertsPage() {
  return <AlertsPageView locale="ru" />;
}
