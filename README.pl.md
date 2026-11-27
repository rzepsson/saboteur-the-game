# Saboteur

_[English](README.md)_

Karcianka Saboteur do grania w przeglądarce. 3-10 osób, jeden kod pokoju, zero kont. Krasnoludy układają korytarze w stronę złota, a kilka z nich po cichu wolałoby, żeby nikt go nie znalazł. Brakuje ludzi? Dosadź boty, które grają według tych samych zasad.

**Zagraj:** [saboteur.maciej-rzepka-projekty.workers.dev](https://saboteur.maciej-rzepka-projekty.workers.dev)

**Stack:** React 19 · Convex · react-three-fiber z modelami z Blockbencha · Vite+ · Tailwind v4 · Framer Motion · Paraglide (en/pl) · Cloudflare Workers

## Zrzuty ekranu

Środek rundy: gracz podniósł kartę tunelu, a na planszy świecą wszystkie pola, na które pasuje. Kopalnia musi dotrzeć do jednej z trzech kart celu po prawej, a złoto jest tylko pod jedną.

![Plansza](docs/screenshots/board.png)

Lobby to ognisko: każdy, kto dołącza, siada przy nim jako krasnolud. Gospodarz ustawia limit graczy, liczbę rund i czas na turę oraz dosadza boty.

![Lobby](docs/screenshots/lobby.png)

Koniec rundy: role się odkrywają i rozdawane jest złoto.

![Koniec rundy](docs/screenshots/round-end.png)

<details>
<summary>Widok na telefonie i ekran startowy</summary>

<img src="docs/screenshots/mobile.png" alt="Gra na telefonie" width="320">

![Ekran startowy](docs/screenshots/home.png)

</details>

Wszystkie zrzuty robi `npm run shots`, który rozgrywa prawdziwą rundę w przeglądarce przeciwko trzem botom.

## Jak odpalić

```bash
vp install
npx convex dev    # przy pierwszym uruchomieniu tworzy deployment i zapisuje .env.local
vp dev
```

Bez kluczy, bez danych startowych, bez rejestracji. Załóż pokój, dodaj boty albo otwórz drugą kartę i dołącz kodem.

## Co jest w środku

- **Plansza 3D** - plansza, karty, krasnoludy i ognisko to modele z Blockbencha renderowane przez react-three-fiber. Podświetlenia pól, kamera i interfejs działają na komputerze i na telefonie.
- **Pokoje** - sześcioznakowy kod i losowe id sesji w localStorage to cały system tożsamości. Gospodarz może wyrzucić gracza, oddać koronę i dosadzić boty; jeśli wyjdzie, korona przechodzi na kogoś innego.
- **Zasady kładzenia kart** - BFS od karty startowej ustala, co jest osiągalne. Nowa karta musi pasować na każdej wspólnej krawędzi _i_ dotykać przejezdnej sieci, więc nie da się ciągnąć tunelu od ślepego zaułka. Ślepe zaułki to ciekawy przypadek: mają wyjścia, ale zablokowany środek, więc wyglądają na połączone, a nie są.
- **Ukryte informacje** - publiczny stan gry, twoja ręka i twoja rola to osobne zapytania, więc klient nie dostaje niczego, czego nie powinien widzieć. Role odkrywają się po rundzie, złoto po grze. Karty ról są jak w instrukcji: o jedną więcej niż graczy, a nadmiarowa zostaje odłożona w ciemno.
- **Boty** - działają na serwerze, więc tura bota nie wymaga otwartej przeglądarki. Mierzą odległość otwartego końca tunelu od celów, w które jeszcze wierzą: kopacze ją skracają, usuwają ślepe zaułki z drogi i używają map, a sabotażyści zastawiają otwarte końce i odcinają tunel blisko celu. Z dziennika ruchów oceniają, komu psuć, a komu naprawiać narzędzia. Test rozgrywa po 200 rund samymi botami dla każdej liczby graczy i pilnuje, żeby kopacze wygrywali realistycznie często.
- **Wyjście w trakcie gry** - miejsce, rękę i złoto przejmuje bot. Po powrocie na stronę gry gracz odzyskuje swoje miejsce.
- **Dziennik ruchów** - każdy ruch jest zapisany na serwerze, więc dziennik przetrwa przeładowanie strony.
- **Licznik czasu** - każda tura planuje timeout z numerem seryjnym. Ruch w czasie zmienia numer, więc timeout budzi się, widzi, że jest nieaktualny, i nic nie robi.
- **Dźwięk** - wszystkie efekty są syntezowane w Web Audio, więc w projekcie nie ma ani jednego pliku audio. M wycisza.
- **Porządki** - klienty wysyłają heartbeat co 10 s, a cron usuwa każdego, kto milczy 45 s. Pokój bez ludzi usuwa się razem z grami i kartami. Zakładanie pokoi i dołączanie ma limity zapytań, a błędy serwera docierają do klienta jako kody, które da się przetłumaczyć.
- **Dwa języki** - en/pl przez Paraglide, który kompiluje każdy komunikat do funkcji, więc nieużywane tłumaczenia wypadają przy tree-shakingu.

## Testy

```bash
vp test
```

Geometria planszy i zasady kładzenia kart, dane kart i rozdawanie ról, decyzje botów oraz symulacja rund samymi botami.

## Deploy

Frontend to statyczny build Vite serwowany przez Cloudflare Workers (`wrangler.jsonc`, z przekierowaniem nieznanych ścieżek na aplikację), a backend to produkcyjny deployment Convexa.

```bash
npx wrangler login     # raz
npm run deploy         # convex deploy, build pod produkcję, wrangler deploy
```

`npm run deploy` najpierw wgrywa funkcje Convexa, a potem buduje stronę z produkcyjnym adresem Convexa. W CI zamiast logowania ustaw `CONVEX_DEPLOY_KEY` (produkcyjny klucz z dashboardu Convexa) i token API Cloudflare.

## Licencja i autorzy

Nieoficjalny, niekomercyjny projekt fanowski, niezwiązany z AMIGO Spiele. Saboteur to gra karciana Frederica Moyersoena wydana przez AMIGO; to repozytorium odtwarza jej zasady i nie używa żadnych oryginalnych grafik. Kod i grafiki zrobione na potrzeby projektu są na [licencji MIT](LICENSE). Źródła zasobów są w [CREDITS.md](CREDITS.md).
