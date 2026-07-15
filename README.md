# Fragrance UI

A build-free Chrome extension that replaces the top of Fragrantica perfume pages with a focused fragrance dashboard.

## Current Features

- Modern perfume hero with rating, vote count, bottle, brand, and main accords
- Perfumer profiles with names, portraits, and links
- Note pyramid visible near the top of the page
- Community longevity, sillage, season, rating, and gender distributions
- Full-width perfume layout with the low-value right sidebar removed
- Focus mode hides the complete original page below the dashboard
- Known perfume-page ads and the large top commerce placement hidden
- Original voting widgets and reviews kept available
- Native duplicate ratings hidden unless "Mostrar original" is enabled
- Responsive desktop and mobile layouts
- "Mostrar original" control for restoring the complete Fragrantica product page

## Install In Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this `FragranceUI` directory.
5. Open or refresh a Fragrantica Spain perfume page.

No build step, package install, account, or extension permissions are required.

## Scope

The initial version targets `https://*.fragrantica.es/perfume/*`. It reads the existing page DOM and decrypts the page's embedded aggregate voting data locally with Web Crypto; it does not make external requests or collect personal data.
