// Regular bullet bonds. Annual rates are decimals, prices are per 100 face.
function check(ok, message) {
  if (!ok) throw Error(message)
}

function parseDate(text) {
  const date = new Date(text + 'T00:00:00Z')
  check(
    /^\d{4}-\d{2}-\d{2}$/.test(text) &&
      Number.isFinite(+date) &&
      date.getUTCFullYear() >= 1900 &&
      date.toISOString().startsWith(text),
    'Enter valid dates from 1900 onward.',
  )
  return date
}

function monthEnd(year, month) {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
}

function days360(start, end, european, eom) {
  let d1 = start.getUTCDate(),
    d2 = end.getUTCDate()
  if (!european && eom && start.getUTCMonth() === 1) d1 = 30
  if (european || d1 >= 30) d2 = Math.min(30, d2)
  return (
    (end.getUTCFullYear() - start.getUTCFullYear()) * 360 +
    (end.getUTCMonth() - start.getUTCMonth()) * 30 +
    d2 -
    Math.min(30, d1)
  )
}

export function schedule({ settlement, maturity, frequency, basis }) {
  const settle = parseDate(settlement),
    end = parseDate(maturity)
  check(settle < end, 'Maturity must be after settlement.')
  check([1, 2, 4].includes(frequency), 'Choose annual, semiannual or quarterly coupons.')
  check(['actual', 'us', 'euro'].includes(basis), 'Choose a day count convention.')
  const year = end.getUTCFullYear(),
    month = end.getUTCMonth(),
    day = end.getUTCDate()
  const eom = day === monthEnd(year, month)
  const dates = []
  let previous = end
  while (previous > settle) {
    check(dates.length < 100 * frequency, 'Choose a maturity within 100 years of settlement.')
    dates.push(previous.toISOString().slice(0, 10))
    // Roll from the original maturity, so a short February never changes the anchor.
    const m = month - (dates.length * 12) / frequency
    const last = monthEnd(year, m)
    previous = new Date(Date.UTC(year, m, eom ? last : Math.min(day, last)))
  }
  dates.reverse()
  const next = parseDate(dates[0])
  const elapsed =
    basis === 'actual'
      ? (settle - previous) / (next - previous)
      : (days360(previous, settle, basis === 'euro', eom) * frequency) / 360
  check(
    elapsed >= 0 && elapsed < 1,
    'This day count gives a full coupon before the payment date. Use Actual/Actual.',
  )
  return { dates, elapsed, count: dates.length }
}

function terms(coupon, frequency, count, elapsed = 0) {
  check([1, 2, 4].includes(frequency), 'Frequency must be 1, 2 or 4.')
  check(
    Number.isInteger(count) && count > 0 && count <= 100 * frequency,
    'Use whole coupon periods up to 100 years.',
  )
  check(coupon >= 0 && coupon <= 1, 'Coupon must be between 0% and 100%.')
  const payment = (100 * coupon) / frequency
  return { payment, frequency, count, elapsed, accrued: payment * elapsed }
}

function discount(rate, frequency) {
  check(Number.isFinite(rate) && rate > -frequency, 'Yield is outside the supported range.')
  return Math.log1p(rate / frequency)
}

// A stable geometric sum also handles small yields without cancellation.
export function cleanPrice({ payment, frequency, count, elapsed, accrued }, rate) {
  const k = discount(rate, frequency)
  const annuity = k === 0 ? count : -Math.expm1(-count * k) / Math.expm1(k)
  return (payment * annuity + 100 * Math.exp(-count * k)) * Math.exp(elapsed * k) - accrued
}

function yieldFromPrice(bond, price) {
  check(price > 0 && Number.isFinite(price), 'Clean price must be greater than zero.')
  let lo = -0.5,
    hi = 5
  check(
    price <= cleanPrice(bond, lo) && price >= cleanPrice(bond, hi),
    'No yield between −50% and 500% matches that price.',
  )
  for (let i = 0; i < 70; i++) {
    const mid = (lo + hi) / 2
    if (cleanPrice(bond, mid) > price) lo = mid
    else hi = mid
  }
  const rate = (lo + hi) / 2
  return Math.abs(rate) < 1e-13 ? 0 : rate
}

function measures(bond, rate, face, dates) {
  const { payment, frequency, count, elapsed, accrued } = bond
  const k = discount(rate, frequency)
  let dirty = 0,
    first = 0,
    second = 0
  const flows = []
  for (let i = 1; i <= count; i++) {
    const t = i - elapsed
    const principal = i === count ? 100 : 0
    const pv = (payment + principal) * Math.exp(-t * k)
    dirty += pv
    first += t * pv
    second += t * (t + 1) * pv
    if (dates && pv > 0)
      flows.push({
        date: dates[i - 1],
        coupon: (payment * face) / 100,
        principal: (principal * face) / 100,
        total: ((payment + principal) * face) / 100,
        pv: (pv * face) / 100,
      })
  }
  const macaulay = first / (dirty * frequency)
  const modified = macaulay / (1 + rate / frequency)
  const convexity = second / (dirty * (frequency + rate) ** 2)
  const clean = dirty - accrued
  check(clean > 0 && Number.isFinite(dirty), 'These terms produce a nonpositive or unsupported price.')
  const settlementValue = (dirty * face) / 100
  return {
    bond,
    rate,
    clean,
    dirty,
    settlementValue,
    flows,
    accrued: (accrued * face) / 100,
    current: (payment * frequency) / clean,
    macaulay,
    modified,
    convexity,
    dv01: (settlementValue * modified) / 10000,
  }
}

export function valueBond(input) {
  const { coupon, frequency, face, mode, price } = input
  check(face > 0 && face <= 1e15, 'Enter a positive face value up to 1 quadrillion.')
  const { dates, elapsed, count } = schedule(input)
  const bond = terms(coupon, frequency, count, elapsed)
  const rate = mode === 'yield' ? yieldFromPrice(bond, price) : input.rate
  check(rate >= -0.5 && rate <= 5, 'Yield must be between −50% and 500%.')
  return measures(bond, rate, face, dates)
}

export function scenario(valuation, shiftBp) {
  const { bond, rate, settlementValue, dirty, clean } = valuation
  const shifted = rate + shiftBp / 10000
  const price = shiftBp === 0 ? clean : cleanPrice(bond, shifted)
  const change = (price - clean) / dirty
  return { shiftBp, rate: shifted, price, change, pnl: change * settlementValue }
}

// Expression functions assume settlement on a coupon date, with years remaining.
function regular(coupon, years, frequency = 2) {
  return terms(coupon, frequency, years * frequency)
}
function growth(rate, periods) {
  check(
    rate > -1 && Number.isFinite(periods) && periods >= 0,
    'Use a rate above −100% and nonnegative periods.',
  )
  return periods * Math.log1p(rate)
}
const formulas = {
  bondprice: (c, y, n, f) => cleanPrice(regular(c, n, f), y),
  ytm: (c, p, n, f) => yieldFromPrice(regular(c, n, f), p),
  duration: (c, y, n, f) => measures(regular(c, n, f), y, 100).macaulay,
  modduration: (c, y, n, f) => measures(regular(c, n, f), y, 100).modified,
  convexity: (c, y, n, f) => measures(regular(c, n, f), y, 100).convexity,
  dv01: (c, y, n, f, face = 100) => measures(regular(c, n, f), y, face).dv01,
  spread: (a, b) => (a - b) * 10000,
  pv: (r, n, fv) => fv * Math.exp(-growth(r, n)),
  fv: (r, n, pv) => pv * Math.exp(growth(r, n)),
  pmt: (r, n, loan) => (r === 0 ? loan / n : (loan * r) / -Math.expm1(-growth(r, n))),
  npv: (r, ...flows) => flows.reduce((sum, cf, i) => sum + cf * Math.exp(-growth(r, i)), 0),
}
export const finance = Object.fromEntries(
  Object.entries(formulas).map(([name, fn]) => [
    name,
    (...args) => {
      const values = args.map(Number)
      const min = name === 'spread' ? 2 : 3
      const max =
        name === 'npv'
          ? Infinity
          : name === 'dv01'
            ? 5
            : ['pv', 'fv', 'pmt', 'spread'].includes(name)
              ? min
              : 4
      check(
        values.length >= min && values.length <= max && values.every(Number.isFinite),
        'Check numeric arguments for ' + name + '.',
      )
      const value = fn(...values)
      check(Number.isFinite(value), 'Result is outside the supported range.')
      return Number(value.toPrecision(14))
    },
  ]),
)
