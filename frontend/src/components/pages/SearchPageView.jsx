import SearchForm from '../SearchForm.jsx';
import SearchResultsClient from '../SearchResultsClient.jsx';
import { getDictionary } from '../../lib/i18n/dictionaries.js';

export function buildSearchMetadata(locale = 'ru') {
  const dict = getDictionary(locale).searchPage;
  return {
    title: dict.metaTitle,
    description: dict.metaDescription,
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default async function SearchPageView({ searchParams, locale = 'ru' }) {
  const params = await searchParams;
  const dict = getDictionary(locale).searchForm;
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
            locale={locale}
            initialOrigin={origin || 'MOW'}
            initialOriginLabel={origin || dict.defaultOriginLabel}
            initialDestination={destination || 'IST'}
            initialDestinationLabel={destination || dict.defaultDestLabel}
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
            locale={locale}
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
