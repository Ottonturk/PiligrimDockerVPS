import { SITE_CONFIG } from '../../lib/formatters.js';

export const metadata = {
  title: 'Контакты',
  description: `Контакты и обратная связь сервиса поиска авиабилетов ${SITE_CONFIG.brandName}.`,
  alternates: {
    canonical: '/contacts',
  },
};

export default function ContactsPage() {
  return (
    <section className="section">
      <div className="container">
        <div className="card prose">
          <h1>Контакты и обратная связь</h1>
          <p>
            Если вы заметили ошибку в работе поиска, неточность на странице направления или хотите
            связаться по вопросам партнёрства — напишите нам.
          </p>

          <h2>Способы связи</h2>
          <ul>
            <li>
              <strong>Электронная почта:</strong>{' '}
              <a href={`mailto:${SITE_CONFIG.contactEmail}`}>{SITE_CONFIG.contactEmail}</a>
            </li>
            <li>
              <strong>Время ответа:</strong> обычно в течение 1–2 рабочих дней.
            </li>
          </ul>

          <h2>Вопросы по купленным билетам</h2>
          <p>
            Пожалуйста, обратите внимание: <strong>{SITE_CONFIG.brandName}</strong> не оформляет и
            не хранит бронирования. По вопросам обмена, возврата, добавления багажа или переноса
            рейса обращайтесь напрямую в службу поддержки агентства или авиакомпании, на сайте
            которых вы оплачивали билет (контакты указаны в вашей маршрутной квитанции).
          </p>
        </div>
      </div>
    </section>
  );
}
