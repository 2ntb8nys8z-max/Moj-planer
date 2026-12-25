# Animacja głównego przycisku Okti sprzed wariantu A

Kopia z wersji 33.556, z rewizji 89e3b1dbd2903d98a1fb4b7109c809660c649092.

- `macki-spoczynek.png` zawiera nieruchomą postać.
- `macki-powrot.webp` zawiera animację odtwarzaną przez około 5,2 s.
- `createOctiMotion.js` zawiera oryginalną funkcję z pliku index.html.

Przy przywracaniu umieść oba obrazy obok głównego index.html. W funkcji installVoiceHaptics przywróć powiązanie zdarzenia okti-recording-start z metodą start oraz wywołanie reset po ukryciu dokumentu, zgodnie ze wskazanym commitem. Wyłącz ładowanie okti-slucha.js i uruchom npm run build oraz npm test. Sama kopia archiwalna nie jest ładowana przez aplikację.
