# Carbon Ledger

Turns the meter readings and invoices of a factory into a greenhouse gas statement in which every tonne leads back to a dial or a paper. In English and Bangla.

![The total of the year on a meter dial, by month and by source](docs/overview.webp)

## Why

Buyers in Europe ask their suppliers for energy and emissions. The European Commission has laid down in [Delegated Regulation (EU) 2026/1560](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=OJ%3AL_202601560) what smaller companies can report voluntarily. The statement here follows its disclosures B3 (energy and greenhouse gases) and the figures of C3 (targets). It is a tool, not legal advice, and it does not replace an auditor.

## What it does

- **Meters.** Main meters and submeters, dials that go round, new devices, and a refusal when a dial would run backwards. Readings come by hand, as a table, or from a data logger.
- **Bills.** Each is compared with the readings of the same days. The paper can be attached.
- **Everything else.** Fuel by the litre, leaked refrigerants, transport, waste.
- **Factors with their source.** Publisher, year and table stand next to each number. A new edition begins on its day and leaves old years alone.
- **What is normal?** The app learns what a meter uses from output and weather, and shows when it uses more.
- **Did the measure work?** The promise is held against the meter, with output and heat taken into account. The demo has one that saved nothing.
- **Load at night.** Hourly values show what runs when nobody works.
- **Targets and products.** The way to the target year, and kilograms of CO2e for one shirt.
- **Sealed statements.** What was given out cannot be changed. A correction is a new version with its reason.

![Promised and measured savings](docs/measures.webp)
![A meter against its normal use](docs/meter.webp)

| A sealed statement | Bangla, dark |
|---|---|
| ![](docs/statement.webp) | ![](docs/overview-bangla-dark.webp) |

## Decisions worth knowing about

- **Nothing is stored in between.** Each total is worked out again from readings, papers and factors. A corrected reading shows everywhere at once, except in statements that were given out.
- **Guesses are shown as guesses.** Days without a reading are filled in with the average of up to the last thirteen readings, and every total says how much of it is estimated.
- **Two figures for electricity.** Scope 2 by location is what the grid is. Certificates lower only the figure by market.
- **Normal use** is a linear regression on output and cooling degree days, learned from the first twelve full months, or from up to 24 months before a measure. The simplest model that explains nearly as much as the best is kept. It is only used to judge single months if its scatter is below 15 % and it explains at least 75 % of the variation, the limits of ASHRAE Guideline 14 for monthly models. The range given for savings covers the scatter of the months, not the doubt about the model itself.
- **The seal** is a SHA-256 over the content and the seal before it. The database refuses changes to statements, factors and the log. Somebody who controls the server could still rewrite the whole chain, so hand the last seal to your buyer or auditor. Then nobody can.
- **Tests know the answer.** The demo was made with savings that are written in its code, and the tests check that the app finds them, including the zero.

## The factors it begins with

| | Source |
|---|---|
| Fuels | 2006 IPCC Guidelines, volume 2, with the density and heat content that are stated next to each factor |
| Grid of Bangladesh, 0.62 t CO2/MWh | Department of Environment, letter of 23 January 2025. It is a combined margin, because no average of the grid is published |
| Refrigerants, methane, nitrous oxide | IPCC AR6, or AR5 for the two gases if you choose it |
| Truck, container ship, landfill | UK Government conversion factors 2025 and 2026. I took these five figures from a published comparison, not from the original workbook |

Check them against the original before you give out a statement, and add those of your own suppliers.

## Try it

You need [Docker](https://www.docker.com/products/docker-desktop/).

```
git clone https://github.com/tahasinx/carbon-ledger
cd carbon-ledger
docker compose up --build
```

Open http://localhost:3000 and choose a role. The demo is an invented knitwear factory with three years of data up to today. To make it anew: `docker compose run --rm setup npm run db:seed -- --reset`

## Run it for real

Put this in a file named `.env` next to `compose.yaml` and start it the same way:

```
DEMO_MODE=false
INSECURE_COOKIES=false
APP_SECRET=...            # openssl rand -hex 32
ADMIN_EMAIL=you@example.com
ADMIN_PASSWORD=...
```

Put a proxy with HTTPS in front, change the database password in `compose.yaml`, and back up the `data` volume.

## API

Make a key in the settings and send it as `Authorization: Bearer cl_...`.

```
curl https://.../api/v1/readings -H "Authorization: Bearer cl_..." -H "Content-Type: application/json" \
  -d '{"meter": "E-4410", "day": "2027-01-01", "value": 88123.4}'
```

| | |
|---|---|
| `POST /api/v1/readings` | One reading of a dial |
| `POST /api/v1/hours` | `{"meter", "values": [{"day", "hour", "amount"}]}`. Sending an hour again does no harm |
| `GET /api/v1/inventory/{year}` | The statement of a year as data, as of now |

## Develop

Next.js 16, React 19, TypeScript, PostgreSQL, Drizzle. Needs Node 22 and PostgreSQL.

```
npm install
cp .env.example .env      # fill in DATABASE_URL and APP_SECRET, and DEMO_MODE=true
npm run db:migrate && npm run db:seed
npm run dev
```

```
DATABASE_URL=postgres://.../ledger_test npm test   # erases that database
npm run build && npm run e2e                       # erases it too
```

## Limits

One company for each installation. The year begins in January. Scope 3 holds only what you enter, and the statement says so. A product gets its share of the site where it is made, not of yarn or of other sites. There is no export in the XBRL format of the standard. Heating degree days are not used, because the app was made for a hot country.

## Licence

Copyright (c) 2026 Tahasin Islam. All rights reserved. See [LICENSE](LICENSE).
