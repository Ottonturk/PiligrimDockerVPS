# Слоты под заказную графику в японском стиле (`public/art/`)

Сайт автоматически подхватывает авторские иллюстрации из этой папки без изменения кода (поддерживаются форматы `.webp`, `.png`, `.jpg`, `.svg`; предпочтительно `.webp`). Пока файл не добавлен, используется лёгкая встроенная японская векторная графика (*Сэйгайха*, *Хиномару*, палитра *Айдзомэ* / *Васи* / *Сюиро*).

## Рекомендуемые файлы и пропорции для дизайнера

1. **Главный баннер Hero** (фон-иллюстрация в правой/фоновой зоне шапки):
   - Путь: `frontend/public/art/hero.webp`
   - Рекомендуемый размер: `1920 × 720 px` (спокойная тёмная палитра индиго/ночного неба, чтобы белый заголовок слева читался с высоким контрастом).

2. **Обложки категорий направлений** (используются для карточек, у которых нет индивидуальной обложки):
   - `frontend/public/art/categories/deals.webp` (`800 × 240 px`, блок «Самые выгодные авиабилеты сегодня!»)
   - `frontend/public/art/categories/popular.webp` (`800 × 240 px`)
   - `frontend/public/art/categories/exotic.webp` (`800 × 240 px`)
   - `frontend/public/art/categories/asia.webp` (`800 × 240 px`)

3. **Индивидуальные иллюстрации конкретных маршрутов** (перекрывают обложку категории):
   - Путь: `frontend/public/art/routes/<slug>.webp`
   - Примеры:
     - `frontend/public/art/routes/mow-tyo.webp` (Москва — Токио)
     - `frontend/public/art/routes/vvo-tyo.webp` (Владивосток — Токио)
     - `frontend/public/art/routes/mow-gyd.webp` (Москва — Баку)
     - `frontend/public/art/routes/mow-hkt.webp` (Москва — Пхукет)
     - `frontend/public/art/routes/mow-ist.webp` (Москва — Стамбул)
     - `frontend/public/art/routes/mow-dps.webp` (Москва — Бали)
   - Рекомендуемый размер: `800 × 240 px` (соотношение примерно `10:3`, формат WebP до 80 КБ).

4. **Авторские шрифты для OpenGraph-превью (`/og`)** *(опционально)*:
   - `frontend/public/fonts/og-sans-regular.ttf`
   - `frontend/public/fonts/og-sans-bold.ttf`
