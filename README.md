# Kozminski Escape: Polowanie na ECTS

Dynamiczna gra 2D na kampusie Akademii Leona Koźmińskiego (ALK) z codzienną pogodą sterowaną przez **Gemini (`gemini-3.1-flash-lite`)** oraz automatycznym wdrożeniem na **GitHub Pages**.

## Jak uruchomić na GitHub Pages z GitHub Secrets (codziennie o 12:00)

1. **Dodaj klucz Gemini do GitHub Secrets**
   - Wejdź w repozytorium na GitHubie -> **Settings** -> **Secrets and variables** -> **Actions**.
   - Kliknij **New repository secret**.
   - Nazwa: `GEMINI_API_KEY`
   - Wartość: Twój klucz API Gemini (klucz nigdy nie trafia do kodu przeglądarki — używa go wyłącznie bezpieczny runner GitHub Actions).

2. **Włącz publikację przez GitHub Actions w GitHub Pages**
   - Wejdź w **Settings** -> **Pages**.
   - W sekcji **Build and deployment -> Source** wybierz **GitHub Actions**.

3. **Uruchom workflow (lub poczekaj do 12:00)**
   - Workflow znajduje się w pliku `.github/workflows/daily-weather.yml`.
   - Uruchamia się **automatycznie raz na dobę o 12:00 czasu warszawskiego** (uwzględnia zmianę czasu CET/CEST), pobiera aktualną pogodę nad ALK w Warszawie, odpytuje model `gemini-3.1-flash-lite` skryptem `scripts/fetch-daily-weather.mjs`, zapisuje wynik do `data/weather.json` i publikuje stronę na GitHub Pages.
   - Możesz też uruchomić aktualizację w dowolnym momencie ręcznie: zakładka **Actions** -> **Codzienna Pogoda ALK (Gemini Flash-Lite) & GitHub Pages** -> **Run workflow**.
