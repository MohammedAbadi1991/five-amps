# Homes with a hard electricity limit

Five Amps is for homes where the supply cuts out when too much runs at once. The setup
screen offers six such limits (`PRESETS` in `src/lib/catalog.ts`). This page says where each
one comes from. All pages were opened on 7 December 2026; quotes are in the original language.

| Preset in the app | Limit used | Where it applies |
|---|---|---|
| 5 A generator line | 5 A at 230 V = 1,150 W | Lebanon, Iraq: neighbourhood generator subscriptions |
| 10 A generator line | 10 A at 230 V = 2,300 W | Lebanon, Iraq |
| 900 VA connection | 4 A at 220 V = 880 W | Indonesia |
| 3 kW contract | 14.35 A at 230 V = 3,300 W | Italy |
| 6 kVA subscription | 30 A at 230 V = 6,900 W | France |
| 30 A contract | 30 A at 100 V = 3,000 W | Japan |

Any other limit can be typed in as amps and volts.

## Lebanon and Iraq: generator subscriptions sold by the ampere

- The National, 14 October 2026: generator owners "charge residents a fixed monthly rate based
  on the amperage of their subscription", "which determines how many appliances consumers can
  run at the same time".
  https://www.thenationalnews.com/news/mena/2026/10/14/wake-up-and-smell-the-diesel-multibillion-dollar-generators-industry-fuelling-lebanons-corruption/
- L'Orient Today explainer, republished by Kataeb, 22 December 2021: "A 5 ampere subscription can
  deliver 1.15 kilowatts per hour." That is 5 A at 230 V, the voltage the presets use.
  https://en.kataeb.org/articles/economics-2021-12-22-lebanon-s-generator-sector-the-known-workings-of-a-once
- L'Orient Today, "How to live in the dark", 6 August 2021: "the 5 amperes she is subscribed to
  doesn’t turn on the washing machine", and "one way to wash clothes on 5 amperes of electricity:
  unplug the fridge and run cold water in the machine."
  https://today.lorientlejour.com/article/1270925/how-to-live-in-the-dark.html
- Ministry of Energy and Water price table, row of 26 November 2026: "5A" 385,000 and "10A" 685,000
  (the fixed monthly part, in Lebanese pounds). https://energyandwater.gov.lb/ar/prices?type=2
- Iraq, Shafaq News, 22 September 2026: a five-ampere subscription "for around 100,000 dinars ($76)
  a month, or 20,000 dinars ($15.20) per ampere."
  https://shafaq.com/en/society/Two-electricity-bills-strain-Iraqi-household-budgets
- What happens over the limit: no newspaper or ministry page I could open says it in one sentence.
  A Beirut services company's 2026 guide does: "A generator subscription is sold by amperes,
  typically 5, 10 or more", and "Staggering heavy loads avoids tripped breakers and lets a smaller
  subscription go further." https://powerzone.services/lebanon/ac-maintenance/
- Voltage: "Lebanon operates on a 230 V supply voltage and 50 Hz frequency." (Electrical Safety
  First). Some Lebanese pages calculate at 220 V, which makes a 5 A line 1,100 W instead of 1,150 W.
  Change the volts on the Home tab if your supply is 220 V.
  https://www.electricalsafetyfirst.org.uk/guidance/advice-for-you/when-travelling/travel-adaptor-for-lebanon/

## Indonesia: 900 VA

- CNBC Indonesia, 17 December 2024, citing PLN: "24,6 juta pelanggan listrik 450 Watt, 38 juta
  pelanggan 900 Watt", of "84 juta" household customers.
  https://www.cnbcindonesia.com/news/20241217095055-4-596562/05-pelanggan-listrik-pln-kena-ppn-mulai-1-januari-ini-daftarnya
- Liputan6, 23 September 2022: "Untuk 450 VA biasanya 2A, 900 VA biasanya 4 A, 1.300 VA biasanya 6A."
  https://www.liputan6.com/bisnis/read/5078552/pelanggan-listrik-450-va-bakal-ganti-mcb-untuk-pasang-kompor-listrik-apa-itu
- Liputan6, 14 July 2026: "Kalikan angka Ampere pada MCB dengan tegangan standar 220 Volt."
  So the preset is the 4 A breaker at 220 V (880 W), not 900 divided by 220.
  https://www.liputan6.com/hot/read/8240968/cara-melihat-daya-listrik

## Italy: 3 kW

- ARERA: "per la maggioranza delle case italiane la potenza impegnata è di 3 kW".
  https://www.arera.it/consumatori/potenza-del-contatore
- e-distribuzione, Open Meter leaflet: "per un contratto da 3 kW è possibile prelevare senza limiti
  di tempo fino a 3,3 kW"; "viene data la possibilità di prelevare fino a 4 kW per almeno tre ore";
  above 4 kW the meter "scatta entro due minuti". The preset uses the 3.3 kW that has no time limit.
  https://www.e-distribuzione.it/content/dam/e-distribuzione/documenti/open-meter/guida_e_manuali/Manualetto-di-consultazione-Open-Meter-il-contatore-elettronico-2.0-DirettivaR_TTE.PDF

## France: 6 kVA

- ENGIE: "La puissance de raccordement électrique la plus souscrite en France est de 6 kVA."
  and "15 A correspondent donc à 3 kVA, 30 A à 6 kVA, etc." So the preset is 30 A.
  https://particuliers.engie.fr/demenagement/conseils-demenagement/conseils-raccordement/qu-est-ce-que-la-puissance-de-raccordement-electrique.html
- TotalEnergies: "Dès que cette dernière dépasse l’abonnement disponible, le compteur Linky disjoncte."
  https://www.totalenergies.fr/particuliers/electricite/compteur-linky/compteur-disjoncte
- Not found: whether a Linky meter cuts at exactly 6.0 kVA or at the 30 A setting. If yours cuts
  earlier, lower the amps on the Home tab.

## Japan: contract amperes

- TEPCO Power Grid: "The ampere breaker can be tripped if the use of many electrical appliances at
  the same time results in the contract ampere capacity being exceeded."
  https://www.tepco.co.jp/en/pg/outage/todo-e.html
- TEPCO's contract steps are 10, 15, 20, 30, 40, 50 and 60 A.
  https://www.tepco.co.jp/ep/private/ampere2/ampere02.html
- The same TEPCO page: "No ampere breaker is installed if your contract ampere capacity is set by
  smart meter."

## Spain

Not a preset, but the same idea: "si el consumo eléctrico supera el límite contratado, el ICP se
dispara o salta" (Endesa). Enter the contracted kW as amps: watts divided by 230.
https://www.endesa.com/es/blog/blog-de-endesa/luz/icp-que-es-por-que-salta

## How a breaker behaves near its rating

A household breaker built to IEC/EN 60898-1 does not cut at exactly its rated current.
Siemens, "Miniature Circuit Breakers – Technology primer", page 22: at "1.13 x In" (the
"defined non-tripping current") "the MCB must not trip" within one hour; at "1.45 x In" (the
"defined tripping current") it "must trip" within one hour.
https://support.industry.siemens.com/cs/attachments/109482304/MiniatureCircuitBreakers_primer_EN_201601250852395217.pdf

So a home slightly over its limit may hold for a while and then go dark. The board treats the
rated limit as the line and marks the load as tight from 85% of it. Whether a given generator
operator's breaker follows this standard is not something this project checked.

## How many homes live like this

The International Finance Corporation's 2019 report "The Dirty Footprint of the Broken Grid"
(page 5): "About 1.5 billion people around the world live day-to-day with “broken” electricity
grids", and the generator fleet in the countries it modelled "serves 20 to 30 million sites".
https://www.ifc.org/content/dam/ifc/doc/mgrt/20190919-full-report-the-dirty-footprint-of-the-broken-grid.pdf
