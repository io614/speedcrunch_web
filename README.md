# SpeedCrunch Web · Fixed income

The `finance/fixed-income` branch opens on a bond calculator. The [public Pages site](https://io614.github.io/speedcrunch_web/) continues to serve the scientific calculator from `main`. To try this version, run `npm ci` and `npm run dev` on this branch.

An independent, browser-based scientific calculator inspired by [SpeedCrunch](https://www.speedcrunch.org/). The interface uses vanilla JavaScript, with [math.js](https://mathjs.org/) in a dedicated Web Worker. The production build consists entirely of static files, including fonts and icons.

## Fixed income

Choose **Clean price** to price a bond from its yield, or **Yield** to solve from a clean quote. Enter annual percentages in the form, e.g. `4.25` for 4.25%. The example is illustrative. No market data is fetched. The currency selector labels the face amount and payments and performs no exchange conversion.

- Move across the chart or use the arrow keys to reprice the bond. Shift + arrow changes yield by 25 basis points. Escape returns to the base.
- Scenarios show full repricing under a change in yield, holding settlement and promised cash flows fixed. Return is the change divided by the initial dirty value.
- Cash flows include the coupon, principal and present value of each payment. The CSV includes bond terms, valuation, risk measures, the selected range of scenarios and the payment schedule.
- Valid inputs are saved locally. Reset restores the example. The calculator keypad starts hidden and can be toggled above the bottom edge.

### Model

The model uses fixed annual coupon rates from 0% to 100% and principal repaid at par. Dates roll back from maturity with end-of-month preservation for regular annual, semiannual or quarterly coupons. It excludes payments on settlement. There are no stub periods, business-day adjustments, ex-coupon rules, amortization or embedded options. The supported maturity is up to 100 years. The yield solver uses bisection from −50% through 500%.

Prices are per 100 of face value. Dirty price discounts payment `i` at `(1 + yield / frequency) ^ (i − elapsed)`, where the first payment has index 1. This uses compound discounting even for the final fractional period. Clean price subtracts the regular coupon multiplied by the elapsed fraction. Actual/Actual uses actual days in the coupon period. The 30/360 options use a regular period of 360 divided by frequency. See [OpenGamma day counts](https://strata.opengamma.io/day_counts/) and the [published PRICE example used in tests](https://support.microsoft.com/en-us/excel/functions/price-function).

The implementation computes Macaulay and modified duration, analytical DV01 on the position and annualized convexity from discounted flows. DV01 is the positive first-order loss for a 1 bp yield rise. See [CFA Institute on yield-based duration](https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/yield-based-bond-duration-measures-and-properties).

### Finance expressions

Switch to **Calculator** and open **Variables** to insert current bond values. Enter rates in expressions as `5%` or `0.05`. Finance routines use JavaScript floating point and return up to 14 significant digits to the expression engine.

| Expression | Meaning |
| --- | --- |
| `spread(bondYield;4%)` | Yield spread over 4% in basis points |
| `bondDV01 * 25` | Estimated loss on the current position for a 25 bp increase |
| `bondprice(5%;4%;10;2)` | Price per 100 for a 5% coupon, 4% yield, 10 years, two payments a year |
| `ytm(5%;98;10;2)` | Annual yield as a decimal from a clean price of 98 |
| `dv01(5%;4%;10;2;1000000)` | DV01 for one million face value |
| `duration(5%;4%;10;2)` | Macaulay duration. Use the same arguments for `modduration` and `convexity` |
| `pv(5%;10;1000)` or `fv(5%;10;1000)` | Discount or compound a lump sum |
| `pmt(5%/12;360;300000)` | End-of-period payment amount on a fully amortizing loan |
| `npv(8%;-1000;600;600)` | Present value of signed cash flows starting at time zero |

The bond functions assume settlement on a coupon date with a whole number of periods remaining. Frequency defaults to two. For between-coupon dates, use the bond view and its live variables.

## Using the calculator

Enter an expression and press Enter or the equals key. The preview leaves variables and history untouched. Click an old expression to recall it, click a result to insert it, or use the copy icon.

| Expression | Purpose |
| --- | --- |
| `r = 5` then `pi * r^2` | Define a variable and calculate circle area |
| `f(x) = x^2 + 1` then `f(3)` | Define and reuse a function |
| `ans / 2` | Use the previous answer with its stored precision |
| `sin(30)` in DEG mode or `sin(pi/6)` in RAD mode | Calculate a sine |
| `90 km/h to m/s` or `2 [m] -> [cm]` | Convert units |
| `average(1; 2; 3)` | Separate arguments with semicolons or commas |
| `det({{1;2};{3;4}})` | Calculate a matrix determinant |
| `0xff & 0x0f` | Use bitwise operators |

Use ↑ and ↓ to recall expressions, Tab to complete a name, Esc to dismiss suggestions or clear the editor, and Ctrl+K (⌘K on macOS) to search the reference.

The browser stores history, definitions and preferences in local storage. Clearing history retains variables and `ans`. Use **Settings → Reset calculator data** to remove them too. Settings also lets you export history to a text file.

## Precision and compatibility

Real decimal calculations use 64 significant digits internally. Settings offers up to 50 displayed significant digits. Decimal integers of up to 64 digits are displayed in full. Complex numbers and some specialized operations use standard JavaScript floating point. Nondecimal base settings apply to integers. Calculations have a five-second time limit.

This project implements common SpeedCrunch workflows with a separate parser and engine. Some syntax and functions differ from the desktop app. Desktop session files, custom units, dockable panes and the formula book are outside the current feature set.

## Development and hosting

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

The production build uses relative asset paths. Serve the contents of `dist/` over HTTP or HTTPS, including at a subdirectory. Opening the HTML via a file URL can block the worker.

For GitHub Pages, choose **Settings → Pages → Source → GitHub Actions**. The [deployment workflow](.github/workflows/pages.yml) runs tests, builds and deploys on pushes to `main`. There are no API keys or backend services.

Icons come from [Lucide](https://lucide.dev/). [Inter](https://rsms.me/inter/), [Newsreader](https://github.com/productiontype/Newsreader) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/) are bundled via Fontsource.
