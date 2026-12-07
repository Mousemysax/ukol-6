# Protokol ověření prototypu

**Proces:** Organizace hry Dungeons & Dragons · **Prototyp:** Plánovač sezení (Node.js) · **Datum:** 7. 12. 2026

## Pokrytí TO-BE

| Krok / požadavek | Stav | Zjištění |
|---|---|---|
| Založení hry (P001, UC01) | Pokryto | Vypravěč zadá název, hráče a termíny; hra se uloží do JSON. |
| Dostupnost hráčů (P002, UC02) | Pokryto v prototypu | Dostupnost se zadá/upraví u hráče, včetně prázdné odpovědi. Hráči nemají vlastní účty ani odkazy. |
| Výběr data (P003) | Pokryto s odchylkou | Preferuje nejbližší termín společný všem. Není-li, vybere termín s nejvyšší dostupností; při shodě dřívější datum. |
| Upozornění (P004, UC01) | Nepokryto | Stav se ukáže v aplikaci, ale e-mail ani zpráva do chatu se neposílá. |
| Potvrzení termínu | Pokryto | Vypravěč potvrdí vybrané datum v aplikaci; hráče aplikace neupozorní. |
| Rezervace klubovny (P005, UC03) | Částečně | Uživatel ručně uloží úspěch/neúspěch a jméno. Externí požadavek ani odpověď klubovny se neřeší. |
| Příběh, jídlo, setkání a odehrání | Nepokryto | Tyto části procesu aplikace neřídí ani neeviduje. |

## Testovací scénáře

Testy proběhly proti aplikaci na `localhost:3000`; testovací záznamy byly po ověření odstraněny.

**TP-01 · Happy path – jednomyslný termín a rezervace.** Založena hra pro tři hráče se 2 termíny (9. a 10. 1. 2027). První dva mohou oba dny, třetí pouze 10. 1. Poté byl vyvolán výběr, potvrzení a uložení úspěšné rezervace. **Výsledek: vyhověl** – vybráno 10. 1. jako společný termín, datum potvrzeno, stav `reserved` uložen.

**TP-02 · Výjimka – chybí odpověď hráče.** Výběr data před odevzdáním dostupnosti všemi hráči. **Očekáváno:** bez data. **Výsledek: vyhověl** – API vrátilo HTTP 400.

**TP-03 · Výjimka – nulová dostupnost.** Všichni odevzdají prázdné termíny a požádají o výběr. **Očekáváno:** prázdná odpověď se uloží, datum se nevybere. **Výsledek: vyhověl** – výběr odmítnut HTTP 400.

**TP-04 · Alternativa – žádná jednomyslná shoda.** Ze tří hráčů mohou dva 9. 1. a jeden 10. 1. **Výsledek: vyhověl** – vybráno 9. 1. pro 2/3 hráčů; výsledek označen jako nejednomyslný.

**Technická kontrola:** `node --check server.js` a `node --check public/app.js` bez chyb. Ověřeno načtení stránky, otevření formuláře, víkendové termíny bez posunu časovým pásmem a zobrazení na desktopu/mobilu. Automatizovaný testovací framework není součástí projektu; scénáře byly ověřeny ručními HTTP požadavky a v prohlížeči.

## AI nástroje a iterace

**Nástroj:** GitHub Copilot v režimu asistenta ve VS Code. Další externí AI nástroje nebyly použity.

**Hlavní prompty, stručně:**
- Vytvořit Node.js webovou aplikaci podle `instruction.txt`.
- Zjednodušit UI na prvky nutné k práci a použít tmavý režim.
- Odstranit název z hlavičky, omezit paletu na černou/bílou a jeden akcent, odstranit šedou a změnit akcent na fialovou.
- Vytvořit protokol pokrytí procesu a ověření.

**Ověřeno a opraveno:** Oddělen příznak „odpověď odevzdána“ od seznamu termínů, aby prázdná odpověď nebyla považována za nevyplněnou. Výběr je blokován do odpovědi všech a při nulové dostupnosti. Generování víkendů bylo opraveno na lokální datum, aby UTC neposunulo den. Po změně serveru bylo nutné restartovat běžící proces.

**Neimplementováno záměrně:** Automatická upozornění a napojení rezervace nebyla předstírána; zadání neurčuje cílové služby ani API. Prototyp proto pouze zobrazuje stav a ručně eviduje výsledek rezervace. Chybí také autentizace hráčů.

## Nesoulady a omezení

1. **P003:** Výběr většinového termínu může určit datum, kdy někteří hráči nemohou. Jde o odchylku od požadavku na termín volný všem; vlastník procesu má potvrdit, zda je přijatelné, nebo místo něj zobrazit „není společný termín“.
2. **P004 / UC01:** Hráči nedostávají zprávu s žádostí ani potvrzením; bez účtů či osobních odkazů aplikace neověří, kdo odpovídá.
3. **P005 / UC03:** Rezervaci musí skutečně provést uživatel mimo aplikaci; systém neposílá požadavek, nepřijímá odpověď ani neupozorňuje rezervovače.
4. **Další rozsah:** Příprava příběhu a jídla ani samotné sezení nejsou pokryty. Výkon na pomalých zařízeních, dostupnost, bezpečnost nasazení a souběžný provoz nebyly formálně měřeny.

**Závěr:** Prototyp pokrývá založení hry, sběr dostupnosti a výběr/potvrzení termínu. Před nasazením je třeba rozhodnout pravidlo pro nejednomyslný termín a doplnit identity, notifikace a integraci klubovny.
