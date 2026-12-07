# Where the appliance numbers come from

Five Amps offers a short list of typical appliances so a home can be set up in a minute.
Every number in that list (`src/lib/catalog.ts`) comes from a published table or a product
specification, quoted below. They are starting points: the number that counts is the one
on your own appliance's rating plate, and the app asks you to correct each value from it.

All pages were opened on 7 December 2026.

| Appliance in the app | Watts | Amps at 230 V | Source, as printed |
|---|---|---|---|
| Fridge | 150 | 0.7 | CSE: "Fridge (150 W)" (it cycles on and off) |
| Lights (6 bulbs) | 60 | 0.3 | CSE: "Light bulb (10 W)", six of them |
| Router | 10 | 0.04 | CSE: "Broadband router (10 W)" |
| TV | 120 | 0.5 | CSE: "LCD TV (120 W)"; ESF: "Television 55” UHD, <0.5 A, 120 W" |
| Laptop | 50 | 0.2 | CSE: "Laptop (50 W)" |
| Washing machine, cold wash | 500 | 2.2 | VT: "Clothes washer = 350–500" (the motor, with no water heating) |
| Washing machine, hot wash | 2100 | 9.1 | CSE: "Washing machine (2100 W)"; ESF: "Washing machine, 10 A, 2200 W" |
| Water heater (80 L tank) | 1500 | 6.5 | Ariston PRO R 80 V specification at a Beirut dealer: "Power (kW) 1,5", "Voltage (V) 230" |
| Immersion heater | 3000 | 13.0 | CSE: "Immersion heater (3000 W)" |
| Kettle | 3000 | 13.0 | CSE: "Kettle (3000 W)"; ESF: "Up to 3000 W, typically 2200 – 3000W" |
| Microwave | 1000 | 4.3 | CSE: "Microwave (1000 W)" |
| Iron | 1500 | 6.5 | CSE: "Iron (1500 W)" |
| Hair dryer | 2000 | 8.7 | CSE: "Hairdryer (2000 W)" |
| Vacuum cleaner | 900 | 3.9 | CSE: "Vacuum cleaner (900 W)" |
| Toaster | 1000 | 4.3 | CSE: "Toaster (1000 W)" |
| Electric oven | 2100 | 9.1 | CSE: "Oven (2100 W)" (it cycles once hot) |
| Dishwasher | 2200 | 9.6 | ESF: "Dishwasher, 10.0 A, 2200 W" |
| Tumble dryer | 2500 | 10.9 | CSE: "Tumble Dryer (2500 W)" |
| Air conditioner (9,000 Btu/h) | 900 | 3.9 | LG ICE10FB specification: "Power input (rating), Cooling (W): 900", "Running current, Cooling (A): 4.0" |
| Electric heater | 2000 | 8.7 | CSE: "Oil-filled radiator (2000 W)" |
| Water pump | 1100 | 4.8 | VT: "Water pump (deep well) = 250–1100" (the top of the range) |

"Amps at 230 V" is watts divided by volts, worked out here; it is not a quoted figure.

## Sources

- **CSE**: Centre for Sustainable Energy (UK charity), "How much electricity am I using?",
  reviewed July 2026. "We've taken an average power rating for each appliance."
  https://www.cse.org.uk/advice/how-much-electricity-am-i-using/
- **ESF**: Electrical Safety First (UK charity), home appliance ratings, updated 1 May 2026.
  "The power ratings shown on this page are indicative only. We've used the highest that we could find."
  https://www.electricalsafetyfirst.org.uk/guidance/safety-around-the-home/home-appliances-ratings
- **VT**: Virginia Cooperative Extension, publication 2901-9014, "Typical Wattages of Various Appliances"
  (US nameplate ranges). https://www.pubs.ext.vt.edu/content/pubs_ext_vt_edu/en/2901/2901-9014/2901-9014.html
- **Ariston**: specification image for the PRO R range on the site of ETS Khoury, a plumbing dealer in Beirut.
  http://www.etskhoury.com/Home/ItemsDetails/235
- **LG**: LG Malaysia product page, model ICE10FB (non-inverter wall split).
  https://www.lg.com/my/home-air-conditioners/lg-ICE10FB-non-inverter-wall-single-split

## What these numbers do not tell you

- **Published figures disagree.** An iron is 1500 W in one UK table and 3000 W in another
  that lists the highest rating it could find. A US water heater is 4500 to 5500 W, a
  Lebanese wall tank 1500 W. Read the plate.
- **A rating plate states the most an appliance draws in normal use.** A fridge or an oven
  runs in cycles and averages less. The board counts the full rating, on purpose.
- **Motors draw more for a moment when they start.** Generac: "Appliances with motors
  (refrigerators, air conditioners, well pumps, etc.) briefly draw additional power when
  starting", and "This extra demand typically lasts two to three seconds". Briggs & Stratton:
  "Approximately two to three times the rated running wattage of an appliance is needed to
  make it start." The board does not model this. When it says an air conditioner "fits" with
  little room left, the start can still trip a small breaker.
  https://support.generac.com/articles/Knowledge/What-Does-Surge-Starting-Wattage-Mean ,
  https://energy.briggsandstratton.com/en-us/resources/article-categories/resource-articles/motor-starting-101-how-generators-power-up-your-home-appliances
