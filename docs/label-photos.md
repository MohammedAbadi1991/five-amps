# The rating-plate photos used to measure the label reader

The photos are openly licensed pictures from Wikimedia Commons. They are not copied into this
repository: each row links to the photo's page, which names its author and licence. Most were sent
as the 1280-pixel-wide copy that Wikimedia's own thumbnail service makes; nothing else was changed.
Brand names and logos in the photos belong to their owners.

"Printed on the plate" was written down before each run and not changed after it. Where a plate
prints a range or two input powers, the expected value is the larger one, because the board is
about staying under a limit. "The app answered" is what the deployed `/api/scan` route returned
after the server's checks. A row is **correct** when the watts match (or, for a plate with no
watts, the amps), **asked to type it** when the route returned no number, and **wrong** when it
returned a different number.

The raw answers, with the text the model copied from each plate and the time each read took, are
in [measurements/label-reader-set1.json](measurements/label-reader-set1.json) and
[measurements/label-reader-set2.json](measurements/label-reader-set2.json).

## Set 1: 16 photos, used while writing the reader's instructions

Run on 2026-12-07 against https://five-amps.amplify.app. Result: 15 correct,
1 asked to type it, 0 wrong. Because the instructions were
adjusted while looking at these photos, this is the flattering number.

| # | Photo | Printed on the plate | The app answered | Result |
|---|---|---|---|---|
| 01 | Electric tailor's iron (Grossag, type 1524-3), old metal plate, German. [433GrossesElektrobuegeleisenGrossagH3a.jpg](https://commons.wikimedia.org/wiki/File:433GrossesElektrobuegeleisenGrossagH3a.jpg), HelgeRieder, [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) | 1000 W, 220 V | 1000 W, 220 V | correct |
| 02 | Toaster oven (Hamilton Beach model 31300), paper label on the underside, English and French. [Hamilton Beach Toaster Oven Model 31300 - Bottom label.jpg](https://commons.wikimedia.org/wiki/File:Hamilton_Beach_Toaster_Oven_Model_31300_-_Bottom_label.jpg), Infrogmation, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 1400 W, 120 V | 1400 W, 120 V | correct |
| 03 | Washing machine (Vyatka-Avtomat-16, made 1990), Soviet metal plate, Russian in Cyrillic script. [Заводская табличка стиральной машины «Вятка-автомат-16» 1990 г. в.jpg](https://commons.wikimedia.org/wiki/File:%D0%97%D0%B0%D0%B2%D0%BE%D0%B4%D1%81%D0%BA%D0%B0%D1%8F_%D1%82%D0%B0%D0%B1%D0%BB%D0%B8%D1%87%D0%BA%D0%B0_%D1%81%D1%82%D0%B8%D1%80%D0%B0%D0%BB%D1%8C%D0%BD%D0%BE%D0%B9_%D0%BC%D0%B0%D1%88%D0%B8%D0%BD%D1%8B_%C2%AB%D0%92%D1%8F%D1%82%D0%BA%D0%B0-%D0%B0%D0%B2%D1%82%D0%BE%D0%BC%D0%B0%D1%82-16%C2%BB_1990_%D0%B3._%D0%B2.jpg), Vol71193, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) | 2200 W, 220 V | 2200 W, 220 V | correct |
| 04 | Television (Samsung UE32J5100AW), sticker on the back, English. [Etichetta di identificazione TV Samsung.jpg](https://commons.wikimedia.org/wiki/File:Etichetta_di_identificazione_TV_Samsung.jpg), Daniele Pugliesi, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 64 W, 220 V | 64 W, 220 V | correct |
| 05 | Refrigerator-freezer (Zanussi ZRA319SW), sticker, English. [Lednička Zanussi ZRA 319 SW, typový štítek.JPG](https://commons.wikimedia.org/wiki/File:Ledni%C4%8Dka_Zanussi_ZRA_319_SW,_typov%C3%BD_%C5%A1t%C3%ADtek.JPG), Juan de Vojníkov, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | 0.7 A, 230 V | 0.7 A, 230 V | correct |
| 06 | Refrigerator (Frigidaire R 1602, made 1984), foil label, French. [Frigidaire R 1602 (2).jpg](https://commons.wikimedia.org/wiki/File:Frigidaire_R_1602_(2).jpg), Cjp24, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 110 W, 0.9 A, 220 V | 110 W, 0.9 A, 220 V | correct |
| 07 | Canister vacuum cleaner (Miele Melior Luxus), old embossed brass plate, German. [945MieleMeliorLuxusH8a.jpg](https://commons.wikimedia.org/wiki/File:945MieleMeliorLuxusH8a.jpg), HelgeRieder, [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) | 160 W, 220 V | 160 W, 220 V | correct |
| 08 | Rice cooker (Panasonic SR-DQ102-N), sticker, Simplified Chinese. [Panasonic RICE COOKER SR-DQ102-N SPEC TAG.jpg](https://commons.wikimedia.org/wiki/File:Panasonic_RICE_COOKER_SR-DQ102-N_SPEC_TAG.jpg), Dinkun Chen, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 750 W, 220 V | 750 W, 220 V | correct |
| 09 | Electric fan (TECO XA1438AA, made 2013), sticker, Traditional Chinese (Taiwan). [TECO XA1438AA spec tag 20160603.jpg](https://commons.wikimedia.org/wiki/File:TECO_XA1438AA_spec_tag_20160603.jpg), Solomon203, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 48 W, 110 V | 48 W, 110 V | correct |
| 10 | Microwave oven (TECO YM2323CB, made 2011), sticker on the back, Traditional Chinese (Taiwan). [TECO YM2323CB spec tag 20151029.jpg](https://commons.wikimedia.org/wiki/File:TECO_YM2323CB_spec_tag_20151029.jpg), Solomon203, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 1300 W, 12 A, 110 V | 1300 W, 12 A, 110 V | correct |
| 11 | Washing machine (Miele Wa 75 T1/El 2), old metal plate, German. [Miele Wa75T1El2 H3a.jpg](https://commons.wikimedia.org/wiki/File:Miele_Wa75T1El2_H3a.jpg), Christoph Rieder, [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) | 2000 W, 220 V | 2000 W, 220 V | correct |
| 12 | Split air conditioner, outdoor unit (Fujitsu General AOY24LMAL), sticker photographed at an angle, English. [Conditionneur d'air à Velleron.JPG](https://commons.wikimedia.org/wiki/File:Conditionneur_d%27air_%C3%A0_Velleron.JPG), Vi..Cult..., [CC BY-SA 3.0](http://creativecommons.org/licenses/by-sa/3.0/) | 3170 W, 13.9 A, 230 V | nothing | asked to type it |
| 13 | Canister vacuum cleaner (Siemens-Schuckert VSt 146 x), old stamped metal plate, German. [SiemensSchuckertRotH10a.jpg](https://commons.wikimedia.org/wiki/File:SiemensSchuckertRotH10a.jpg), HelgeRieder, [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) | 300 W, 220 V | 300 W, 220 V | correct |
| 14 | Radiant heater (Wärmag), old worn brass plate, German. [Heizstrahler Waermag Typenschild.jpg](https://commons.wikimedia.org/wiki/File:Heizstrahler_Waermag_Typenschild.jpg), Bernd Schwabe in Hannover, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 500 W, 210 V | 500 W, 220 V | correct |
| 15 | Electric kettle (Maybaum Nr. 501), whole appliance on a table, no plate visible. [Maybaum Wasserkocher Nr.501.JPG](https://commons.wikimedia.org/wiki/File:Maybaum_Wasserkocher_Nr.501.JPG), Bundesstefan, [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) | not a rating plate | nothing | correct (nothing to read) |
| 16 | Washing machine (Foron WN 0800 G), control panel with programme table, German. [Foron typenschild.jpg](https://commons.wikimedia.org/wiki/File:Foron_typenschild.jpg), Ordercrazy, [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) | not a rating plate | nothing | correct (nothing to read) |

## Set 2: 10 photos the reader had never been run on

Collected and keyed after the instructions were final, then run once, on 2026-12-07,
against https://five-amps.amplify.app. Nothing was changed afterwards. Result: 5 correct
(3 plates and both photos that are not rating plates), 4 asked to type it,
1 wrong.

| # | Photo | Printed on the plate | The app answered | Result |
|---|---|---|---|---|
| 01 | Split air conditioner, outdoor unit (Heran HO-1682, made 2017), sticker with a wiring diagram, Traditional Chinese (Taiwan). [Heran HO-1682 spec tag 20170718.jpg](https://commons.wikimedia.org/wiki/File:Heran_HO-1682_spec_tag_20170718.jpg), Solomon203, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 5333 W, 24.7 A, 220 V | 5333 W, 125 A, 220 V | correct |
| 02 | Electric kettle (Tefal KO299), small sticker on the underside, English and French. [Tefal KO299-9253.jpg](https://commons.wikimedia.org/wiki/File:Tefal_KO299-9253.jpg), Raimond Spekking, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 2400 W, 220 V | nothing | asked to type it |
| 03 | Microwave oven with grill (Caso SMG20), label on the back, German and English. [Caso SMG20-7632.jpg](https://commons.wikimedia.org/wiki/File:Caso_SMG20-7632.jpg), Raimond Spekking, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 1250 W, 230 V | 1000 W, 230 V | **wrong** |
| 04 | Small under-sink water heater, 5 litres (Siemens type CTDOB6B), label on the top of the unit, German maker. [Siemens-Electrogeräte CTDOB6B-6666.jpg](https://commons.wikimedia.org/wiki/File:Siemens-Electroger%C3%A4te_CTDOB6B-6666.jpg), Raimond Spekking, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 1800 W, 220 V | nothing | asked to type it |
| 05 | Split air conditioner, outdoor unit (TECO MA63VC3N, made 2015), metal plate, Traditional Chinese (Taiwan). [Teco MA63VC3N spec tag 20160430.jpg](https://commons.wikimedia.org/wiki/File:Teco_MA63VC3N_spec_tag_20160430.jpg), Solomon203, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 1916 W, 8.9 A, 220 V | nothing | asked to type it |
| 06 | Split air conditioner, outdoor unit (LG GM-J0955CG), dirty sticker partly behind a cable, Simplified Chinese. [LG AIR CONDITIONER OUTDOOR UNIT GM-J0955CG SPEC TAG.jpg](https://commons.wikimedia.org/wiki/File:LG_AIR_CONDITIONER_OUTDOOR_UNIT_GM-J0955CG_SPEC_TAG.jpg), Dinkun Chen, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 850 W, 4.1 A, 220 V | nothing | asked to type it |
| 07 | Refrigerator-freezer (Hitachi R-311, made 2001, sold in Taiwan), sticker, Traditional Chinese. [Taiwan Hitachi R-311 PGN spec tag 20160722.jpg](https://commons.wikimedia.org/wiki/File:Taiwan_Hitachi_R-311_PGN_spec_tag_20160722.jpg), Solomon203, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 134 W, 110 V | 134 W, 110 V | correct |
| 08 | Automatic washing machine (Sharp ES-45E8-P, made 2012), sticker, Japanese. [Sharp ES-45E8-P spec tag in Hotel Sun Queen 2F 20191111.jpg](https://commons.wikimedia.org/wiki/File:Sharp_ES-45E8-P_spec_tag_in_Hotel_Sun_Queen_2F_20191111.jpg), Solomon203, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | 360 W, 100 V | 360 W, 100 V | correct |
| 09 | Wall-mounted boiling-water heater (AEG Thermofix K) above a sink, whole appliance from the front, no plate visible. [Kochendwassergerät.JPG](https://commons.wikimedia.org/wiki/File:Kochendwasserger%C3%A4t.JPG), Tetris L, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | not a rating plate | nothing | correct (nothing to read) |
| 10 | US EnergyGuide label on an electric storage water heater (45 gallons), yellow energy-cost label, English. [EnergyGuide Water Heater.jpg](https://commons.wikimedia.org/wiki/File:EnergyGuide_Water_Heater.jpg), Tony Webster, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | not a rating plate | nothing | correct (nothing to read) |

Notes on set 2:

- **03, the wrong one.** The plate prints two input powers, "Input Mikrowelle/microwave: 1250Watt"
  and "Input Grill/grill: 1000 Watt". The reader returned the smaller one, and the text it "copied"
  was a shortened version of the plate, not a copy. The server's check passed because 1000 is in
  that text.
- **01.** The watts are right, but the amps returned (125) are the plate's starting current, not
  its rated current (24.7 A). The form fills in the watts.
- **04 and 06** were looked at once more after the run, by sending the same photos straight to the
  model ([measurements/label-reader-set2-misses.txt](measurements/label-reader-set2-misses.txt)).
  For 04 the model copied "1,8W" for a plate that says 1.8 kW and answered 1800: the server dropped
  it because 1800 is not in the copied text. For 06 it answered with the cooling capacity (2500 W)
  and 4.5 A: the server dropped both because 2500 W is more than 220 V x 4.5 A. In both cases the
  model was wrong and the checks turned a wrong number into "type it yourself".
- **05** came back empty through the app and correct in that second, direct call: the model's
  answers are not the same from one call to the next.
- **02**: the model said the photo is not a rating plate. The plate is a small sticker in a
  large photo.

One photo was taken out of set 2 before the run: [Informazioni di sicurezza su asciugacapelli.jpg](https://commons.wikimedia.org/wiki/File:Informazioni_di_sicurezza_su_asciugacapelli.jpg)
(Daniele Pugliesi, CC BY-SA 4.0). Its plate prints "1850-2200 W", the very example the reader's
instructions use for a range, so it would not have been an unseen case. It was replaced by photo 01.
