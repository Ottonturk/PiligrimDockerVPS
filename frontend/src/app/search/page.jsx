import SearchForm from '../../components/SearchForm.jsx';
import SearchResultsClient from '../../components/SearchResultsClient.jsx';
import { SITE_CONFIG } from '../../lib/formatters.js';

// Антидорвейная защита: динамические страницы результатов поиска строго закрыты от индексации
export const metadata = {
  title: `Результаты поиска авиабилетов`,
  description: `Сравнение актуальных предложений авиабилетов в ${SITE_CONFIG.brandName}.`,
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = 'force-dynamic';

export default async function SearchPage({ searchParams }) {
  const params = await searchParams;
  const origin = String(params?.origin || '').trim().toUpperCase();
  const destination = String(params?.destination || '').trim().toUpperCase();
  const departureDate = String(params?.departureDate || '').trim();
  const returnDate = String(params?.returnDate || '').trim();
  const adults = Number(params?.adults || 1);
  const travelClass = String(params?.travelClass || 'ECONOMY').trim().toUpperCase();
  const refreshKey = String(params?._r || '').trim();

  return (
    <>
      <section className="hero" style={{ padding: '20px 0 24px' }}>
        <div className="container">
          <SearchForm
            initialOrigin={origin || 'MOW'}
            initialOriginLabel={origin || 'Москва'}
            initialDestination={destination || 'IST'}
            initialDestinationLabel={destination || 'Стамбул'}
            initialDepartureDate={departureDate}
            initialReturnDate={returnDate}
            initialAdults={adults}
            initialTravelClass={travelClass}
          />
        </div>
      </section>

      <section className="section section--compact">
        <div className="container">
          <SearchResultsClient
            origin={origin}
            destination={destination}
            departureDate={departureDate}
            returnDate={returnDate}
            adults={adults}
            travelClass={travelClass}
            refreshKey={refreshKey}
          />
        </div>
      </section>
    </>
  );
}
