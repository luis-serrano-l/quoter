# Quoter

A solar quoting demo for residential installers in Mexico. Set the electricity bill, watch the panels land on the roof, and send the customer a branded proposal by WhatsApp.

**Live demo:** https://luis-serrano-l.github.io/quoter/

## What it does

- Works out consumption from the CFE bill, using the real tiers of tariffs 1 to 1F and DAC.
- Suggests a system to cover almost all consumption, or just enough to leave DAC.
- Builds a proposal with the new bill, price with IVA, payback and 25-year balance.
- Shares it as a link or PDF. The quote lives inside the link, so there is no server or account.
- Spanish and English. Company name, colour and prices are set under **Mi empresa**.

## Run it

No build step and no dependencies.

```sh
npm start   # http://localhost:8080
npm test    # Node 22 or later
```

## Assumptions to check before real use

| Item | Value | Where |
|---|---|---|
| CFE prices | Read from CFE on 21 December 2026. Winter tiers and DAC are December, summer tiers are August. | `js/data.js` |
| Solar yield | PVGIS 5.3, reduced by 8% | `js/data.js` |
| City tariff and DAC region | Set by hand; the bill is the authority | `js/data.js` |
| Installed price | 22 MXN per watt plus IVA, a placeholder | Mi empresa |
| Consumption | Spread evenly over the year | `js/calc.js` |
| Leaving DAC | After 12 months, once grid usage is under the limit | `js/calc.js` |

Links are readable by anyone who has them. Do not put sensitive data in a quote.

## Next steps

Accounts and saved quotes, reading the bill from a photo, equipment catalogue with costs and margin, financing, and automatic tariff updates.

Fonts: [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) and [Figtree](https://github.com/erikdkennedy/figtree), SIL Open Font License.
