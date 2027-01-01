# HalinciaShopping

Prosta lista zakupów po polsku, zaprojektowana dla iPhone'a. Działa offline, bez konta i bez serwera.

Aplikacja: https://mirasfci.github.io/HalinciaShopping/
Instalacja na telefonie: [INSTRUKCJA.md](INSTRUKCJA.md)

## Działanie

- Dodawanie nazwy i ilości przyciskiem lub klawiszem Enter oraz wybór sklepu. Bez wyboru produkt trafia do sklepu, w którym był ostatnio kupiony, albo do „Dowolny sklep”.
- Podczas wpisywania pojawiają się podpowiedzi: najpierw wcześniejsze zakupy, potem popularne produkty z `products.js`. Działają bez polskich znaków („maslo”); stuknięcie wpisuje nazwę.
- Lista jest pogrupowana według sklepów (stała `SHOPS` w `store.js`).
- Odhaczone produkty trafiają na dół, do sekcji „Kupione”; „Wyczyść kupione” wymaga potwierdzenia.
- Sekcja „Ostatnio kupowane” dodaje produkt jednym stuknięciem.
- Stuknięcie w ilość (albo ✎) pozwala poprawić nazwę, ilość i sklep.
- „Wyślij listę” otwiera systemowe okno wysyłania (WhatsApp, SMS); bez niego kopiuje tekst listy.
- Zakładka „Promocje” otwiera oficjalne strony z gazetkami sklepów (pole `flyer` w `SHOPS`). Aplikacja nie pobiera ani nie kopiuje treści gazetek.
- Usunięcie produktu można cofnąć przez 7 sekund.

Lista jest zapisana tylko w pamięci telefonu (`localStorage`). Nie synchronizuje się między urządzeniami, a usunięcie ikony aplikacji kasuje listę. Safari i ikona na ekranie mają osobne listy.

## Praca nad kodem

Wymagany Node.js 22 lub nowszy. Aplikacja nie ma zależności ani etapu budowania.

```
npm test          # testy
npm run stamp     # po każdej zmianie plików aplikacji: nowa wersja w sw.js
```

Podgląd: dowolny serwer plików statycznych, np. `python -m http.server 8123`.
Bez `npm run stamp` telefony nie pobiorą zmian; pilnuje tego test. Aplikacja szuka nowej wersji przy każdym powrocie do niej i sama się odświeża, gdy nikt nic nie wpisuje.
Ikony: `uv run tools/make_icons.py`.

| Plik | Rola |
|---|---|
| `store.js` | logika listy, bez dostępu do strony |
| `products.js` | popularne produkty do podpowiedzi |
| `app.js` | widok i zapis |
| `sw.js` | działanie offline |
