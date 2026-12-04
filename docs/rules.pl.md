# Remik – Zasady gry

> Język: polski (wersja robocza, tłumaczenie niesprawdzone) · Niemiecki oryginał: [regeln.md](regeln.md) · English: [rules.en.md](rules.en.md)
> Status: wersja robocza v0.6 – zasady domowe ustalone przez właściciela projektu. To nie są „oficjalne” zasady. W razie wątpliwości obowiązuje wersja niemiecka.

## 1. Karty i gracze

- Od 2 do 8 graczy, **zalecane od 2 do 6**.
- 2 talie do remika po 55 kart = **110 kart**: 2 × 52 karty (trefl, pik, kier, karo; 2–10, walet, dama, król, as) + **6 jokerów**.
- **Ostrzeżenie od 7 graczy:** w talii zostaje niewiele kart.

| Gracze | rozdane (n × 12 + 1) | zostaje w talii |
|---|---|---|
| 6 | 73 | 37 |
| 7 | 85 | 25 |
| 8 | 97 | 13 |

- **Kolejność kolorów:** trefl ♣ > pik ♠ > kier ♥ > karo ♦.
  Służy do sortowania kart w ręce i do wykładania grupy (ta sama wartość), żeby było jasne, jaką kartę zastępuje joker.

## 2. Rozdawanie i kolejność gry

- Pierwszego rozdającego gracze wybierają dowolnie (np. najstarszy lub najmłodszy); aplikacja o to pyta. **W grze wieloosobowej** jest on wybierany losowo.
- Rozdający zmienia się co rundę **zgodnie z ruchem wskazówek zegara**.
- Każdy gracz dostaje **12 kart**. Gracz **po lewej stronie rozdającego** dostaje **13 kart**, zaczyna i jako pierwszy odrzuca jedną kartę. **To pierwsze odrzucenie liczy się jako jego pierwszy ruch.**
- Gra toczy się **zgodnie z ruchem wskazówek zegara**.
- Pozostałe karty tworzą zakrytą **talię**, a odrzucone karty – odkryty **stos kart odrzuconych**.

## 3. 8 rund (zadania rund)

| Runda | Zadanie | Znaczenie |
|---|---|---|
| 1 | 3 w sekwensie | jeden sekwens z co najmniej 3 kart |
| 2 | 3 jednakowe | jedna grupa z 3 kart |
| 3 | 3/3 | jeden sekwens z co najmniej 3 kart **i** jedna grupa z 3 kart |
| 4 | 4 w sekwensie | jeden sekwens z co najmniej 4 kart |
| 5 | 4 jednakowe | jedna grupa z 4 kart |
| 6 | 4/4 | jeden sekwens z co najmniej 4 kart **i** jedna grupa z 4 kart |
| 7 | 7 po kolei | jeden sekwens z co najmniej 7 kart |
| 8 | Ręka | po dobraniu 13 kart: wyłóż naraz 12 kart w dowolnych poprawnych układach i odrzuć 13. kartę |

Układy dłuższe niż wymagane są dozwolone (opcja 9.5 może to ograniczyć).
Listę rund można dowolnie edytować za pomocą opcji 9.13.

## 4. Przebieg ruchu

1. **Dobranie:** wierzchnia karta z talii **albo** wierzchnia karta ze stosu kart odrzuconych.
   - Karty dobranej ze stosu kart odrzuconych nie trzeba od razu wykorzystać (opcja 9.7).
   - **Nie wolno jej odrzucić w tym samym ruchu**.
2. **Wyłożenie / dołożenie** (opcjonalnie, zob. rozdział 5).
3. **Odrzucenie:** każdy ruch kończy się odrzuceniem dokładnie jednej karty – **także przy zakończeniu (wyjściu)**.
   Wynika z tego, że zawsze musisz zachować jedną kartę do odrzucenia.

Gdy talia się skończy, stos kart odrzuconych **oprócz wierzchniej karty** zostaje przetasowany i służy jako nowa talia; wierzchnia karta pozostaje odkryta.

**Runda bez zwycięzcy:** gdy talia skończy się **po raz szósty**, runda kończy się, choć nikt nie wyszedł. Wszyscy gracze liczą swoje pozostałe karty (rozdział 8).

### 4.1 Upłynął czas na ruch
Gdy czas (opcja 9.3) się skończy, aplikacja automatycznie dokończy ruch:
1. Jeśli gracz jeszcze nie dobrał: dobiera kartę z **talii**.
2. Odrzuca **losową** kartę z ręki. Możliwa jest każda karta, ale z wagami:

| Karta | Waga |
|---|---|
| pojedyncza karta, która nie pasuje do żadnego układu | 4 |
| karta należąca do możliwego układu | 2 |
| joker | 1 |

## 5. Wykładanie („otwarcie się”) i dokładanie

- W **pierwszej kolejce** (pierwszy ruch każdego gracza w rundzie) **nikt nie może się otworzyć** (można to wyłączyć opcją 9.12).
- **Zadanie rundy trzeba wyłożyć naraz**.
- Po otwarciu się możesz – **już w tym samym ruchu** i w kolejnych ruchach – **wykładać kolejne układy** i **dokładać do układów innych graczy**, także jokerami.
- Już w ruchu, w którym się otwierasz, możesz **wymieniać jokery**.
- **„Ręka” (wszystko naraz):** w rundach 1–7 możesz od drugiej kolejki w jednym ruchu otworzyć się i zakończyć (zob. opcja 9.2).
- Poprawnie wyłożonych lub dołożonych kart **nie można cofnąć**.

## 6. Układy

### 6.1 Sekwens
- Karty **jednego koloru** w nieprzerwanej kolejności.
- As może być **na dole** (A-2-3), **na górze** (Q-K-A) i **przez róg** (K-A-2).
- Długość jest **nieograniczona**. Sekwens może mieć więcej niż 13 kart i się powtarzać (np. … K-A-2 … K-A), co jest możliwe przy 2 taliach. Opcja 9.6 to ogranicza.

### 6.2 Grupa („jednakowe”)
- Karty **tej samej wartości**, **każdy kolor najwyżej raz**.
- Grupa z 4 kart zawiera więc wszystkie cztery kolory.
- Wykłada się ją w kolejności kolorów ♣ ♠ ♥ ♦; joker stoi w miejscu koloru, który zastępuje.

### 6.3 Jokery
- Joker może zastąpić dowolną kartę. Którą – decyduje gracz przy wykładaniu; joker na końcu sekwensu zastępuje dokładnie kartę na tym końcu (np. 4 w joker-5-6-7).
- **Jokery nigdy nie mogą leżeć bezpośrednio obok siebie** – ani w sekwensach, ani w grupach. Na początku lub na końcu układu są dozwolone.
- Grupa z 3 kart: **najwyżej 1 joker**. Grupa z 4 kart: **najwyżej 2 jokery**. Jeśli grupa z 3 kart urośnie przez dołożenie do 4 kart, obowiązuje limit dla 4 (najwyżej 2 jokery, nie obok siebie).
- W sekwensach (także w rundzie 7) liczbę jokerów ogranicza tylko zasada „nie obok siebie”.
- **Wymiana jokera:** tylko gracz, który **już się otworzył** (także w tym samym ruchu), i tylko na **dokładnie tę kartę, którą zastępuje joker** – we własnych i w cudzych układach. Wymienionego jokera nie trzeba od razu wykładać (opcja 9.4).
- Jokery można **odrzucać** i **brać** ze stosu kart odrzuconych (opcja 9.8).

## 7. Sprawdzanie i kwestionowanie

- **Domyślnie:** aplikacja pozwala na niepoprawne wyłożenie. Ruch jest sprawdzany dopiero wtedy, gdy ktoś naciśnie **„Zakwestionuj”**.
- Zakwestionować można **do momentu, aż następny gracz dobierze kartę**. Potem ruch pozostaje, nawet jeśli był niepoprawny.
- **Zakwestionowany niepoprawny ruch:** ruch zostaje **cofnięty bez kary**. Gracz **zatrzymuje dobraną kartę** i wykonuje swój ruch od nowa.
- **Zakwestionowany poprawny ruch (błędne zakwestionowanie):** zostaje zapisane w dzienniku gry, domyślnie bez konsekwencji (opcja 9.10).
- **Opcja 9.9:** automatyczne sprawdzanie – niepoprawne wyłożenie jest wtedy niemożliwe.

## 8. Punktacja

- Runda kończy się, gdy tylko jeden z graczy zakończy (wyjdzie).
- **Gracz, który zakończył: 0 punktów.**
- Wszyscy pozostali dostają sumę swoich pozostałych kart jako **punkty dodatnie**:

| Karta | Punkty |
|---|---|
| 2–10 | wartość karty |
| walet, dama, król | 10 |
| as | 11 |
| joker | 50 |

- Po 8 rundach wygrywa gracz z **najmniejszą liczbą punktów**.
- **Remis:** równe punkty = równe miejsce.

### 8.1 Gracz opuszcza grę

**Podczas gry w aplikacji (lokalnie i wieloosobowo):**
- Opuszczenie gry uważa się za grę nieuczciwą.
- Na koniec partii gracz dostaje **o 500 punktów więcej niż łączny wynik najsłabszego gracza, który nadal gra**, i tym samym zajmuje ostatnie miejsce.
- Opuszczenie gry zostaje zapisane na koncie gracza. **Więcej niż 6 opuszczonych partii online w ciągu ostatnich 3 miesięcy** → widoczne oznaczenie (⚠ obok nazwy), bez innych konsekwencji. Liczy się tylko gra online, bo tam serwer sam stwierdza opuszczenie gry (samodzielne wyjście, 5 minut nieobecności, 3 pominięte ruchy); partie lokalne są zapisywane, ale nie liczą się do oznaczenia.
- Pozostali gracze grają dalej. Jeśli zostanie **tylko jeden gracz**, partia natychmiast się kończy.
- Goście: nic nie jest zapisywane na serwerze.

**Przy liczeniu punktów prawdziwej partii (licznik punktów):**
- Przycisk **„Gracz wyszedł”**.
- Bez punktów karnych, bez zapisywania, bez oznaczenia.
- Gracz **nie pojawia się w końcowym rankingu**, ponieważ przerwał grę.

## 9. Zasady opcjonalne

Każdą opcję można włączyć lub wyłączyć osobno.

| Nr | Opcja | Domyślnie |
|---|---|---|
| 9.1 | **Remik złodziej:** wyłożone układy – także układy innych graczy – można przebudowywać; wolno rozdzielać sekwensy lub zabierać pojedyncze karty do własnych układów. Każdy układ musi potem nadal mieć co najmniej 3 połączone karty. Jokera nie wolno przy tym przesuwać (zachowuje swoją kartę), można go tylko wymienić. Szczegóły poniżej. | wył. |
| 9.2 | **Premia za „rękę”:** jeśli w rundach 1–7 wyłożysz wszystko naraz i zakończysz, pozostałe karty **wszystkich innych graczy liczą się podwójnie**. Nie dotyczy rundy 8. | wył. |
| 9.3 | **Limit czasu na ruch:** ograniczenie czasu na każdy ruch, regulowane (domyślnie **60 sekund**). Lokalnie opcjonalne, w grze wieloosobowej obowiązkowe. Upływ czasu zob. 4.1. | lokalnie wył. / online wł. |
| 9.4 | Wymieniony joker musi zostać wyłożony w tym samym ruchu. | wył. |
| 9.5 | Przy otwarciu się układy muszą mieć dokładnie wymaganą długość. | wył. |
| 9.6 | **Ograniczona długość sekwensu:** najwyżej 13 kart, żadna karta dwa razy w jednym sekwensie. | wył. |
| 9.7 | Kartę dobraną ze stosu kart odrzuconych trzeba wykorzystać w tym samym ruchu. | wył. |
| 9.8 | Jokerów nie wolno odrzucać / nie wolno ich brać ze stosu kart odrzuconych. | wył. |
| 9.9 | Automatyczne sprawdzanie każdego ruchu zamiast „Zakwestionuj”. | wył. |
| 9.10 | Punkty karne za błędne zakwestionowanie (domyślnie 5, regulowane), doliczane do punktów tej rundy. | wył. |
| 9.11 | **Zasady specjalne dla rundy 8**, każda włączana osobno: **(a)** podwójne punkty w rundzie 8; **(b)** w rundzie 8 nie wolno dobierać ze stosu kart odrzuconych; **(c)** w rundzie 8 otwarcie się dozwolone już w pierwszej kolejce. | wszystkie wył. |
| 9.12 | **Zezwól na otwarcie się w pierwszej kolejce.** | wył. (= zakaz obowiązuje) |
| 9.13 | **Dowolnie edytowalna lista rund:** sam ustalasz zadania, liczbę i kolejność rund (własne warianty). | wył. (= 8 standardowych rund) |
| 9.14 | **Tryb ćwiczeń:** odkryte karty i podpowiedzi dla początkujących. Nie liczy się do statystyk. Szczegóły poniżej. | wył. |

### 9.1 Remik złodziej – szczegóły

- Przebudowywać może tylko gracz, który **już się otworzył** (także w tym samym ruchu).
- **Zadanie rundy** przy otwarciu się trzeba wyłożyć z **własnej ręki**; karty ze stołu się do tego nie liczą.
- Karty zabrane ze stołu muszą **w tym samym ruchu wrócić na stół** – do nowych lub istniejących układów. Brać ich do ręki nie wolno.
- Na koniec ruchu **każdy układ na stole musi być poprawny**. Układ można też **całkowicie rozebrać**, jeśli wszystkie jego karty trafią do innych układów.
- Przykłady: podział sekwensu (3-4-5-6-7-8 → 3-4-5 i 6-7-8), zabranie kart z końców sekwensu, dopóki zostają 3 połączone karty, zabranie jednej karty z grupy z 4 kart.
- **Jokera się nie przesuwa**: nie wolno go zabrać ze stołu ani przenieść do innego układu, a on **zachowuje swoją kartę**. Karty wokół niego można przebudowywać, dopóki potem zastępuje tę samą kartę (np. 5♥ 6♥ ★ 8♥ 9♥ 10♥, gdzie ★ = 7♥ → 5♥ 6♥ ★ i 8♥ 9♥ 10♥). Ze stołu może zniknąć tylko przez wymianę (6.3).
- Nowo utworzone układy należą do tego, kto je zbudował; zmienione zachowują swojego właściciela.
- Gracz, który w ten sposób **zakończy (wyjdzie)**, wygrywa rundę jak zwykle – o ile zostanie mu jedna karta do odrzucenia.

### 9.14 Tryb ćwiczeń – szczegóły

- **Odkryte karty:** wszystkie ręce są widoczne dla wszystkich; urządzenia nie trzeba przekazywać w zakryciu.
- **Podpowiedzi:** układy w ręce są zaznaczone; aplikacja pokazuje, czy możesz się otworzyć albo czego jeszcze brakuje; błędne ruchy są od razu wyjaśniane (automatyczne sprawdzanie jak w 9.9); wskazówka, co odrzucić; przy dokładaniu zaznaczane są pasujące układy na stole.
- Partia jest liczona normalnie, ale **nie wlicza się do statystyk i rankingu**, a na liście jest oznaczona jako „ćwiczenie”.
