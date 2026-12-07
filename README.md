# Tábor družiny

Lehká webová aplikace pro plánování Dungeons & Dragons sezení. Vypravěč založí hru, hráči označí dostupné víkendové termíny, aplikace vybere datum s nejvyšším počtem dostupných hráčů a umožní jeho potvrzení i zaznamenání rezervace klubovny.

## Spuštění

Vyžaduje Node.js 18 nebo novější. Další balíčky nejsou potřeba.

```sh
npm start
```

Aplikace poběží na http://localhost:3000. Port lze změnit proměnnou prostředí `PORT`. Data her se ukládají do `data/games.json`.

Výběr data preferuje termín, kdy mohou všichni hráči. Pokud takový neexistuje, zvolí termín s nejvyšším počtem dostupných hráčů; při shodě rozhodne nejbližší datum. Rezervace je v této ukázkové aplikaci zaznamenávaná ručně, bez napojení na externí rezervační systém.
