import assert from 'node:assert/strict'
import test from 'node:test'
import { calculate } from '../src/engine.js'
import { scenario, schedule, valueBond } from '../src/finance.js'

const base = {
  settlement: '2026-06-15',
  maturity: '2036-03-15',
  frequency: 2,
  coupon: 0.05,
  face: 1000000,
  basis: 'actual',
  rate: 0.0425,
  mode: 'price',
}
function near(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' should be near ' + expected)
}

test('matches the published Excel PRICE example (30/360 US)', () => {
  // https://support.microsoft.com/en-us/excel/functions/price-function
  const v = valueBond({
    ...base,
    settlement: '2008-02-15',
    maturity: '2017-11-15',
    coupon: 0.0575,
    rate: 0.065,
    basis: 'us',
  })
  assert.equal(v.clean.toFixed(2), '94.63')
  near(v.dirty - v.clean, 1.4375)
})
test('regular par bonds reprice at par on coupon dates', () => {
  for (const frequency of [1, 2, 4]) {
    const v = valueBond({ ...base, settlement: '2026-03-15', rate: 0.05, frequency })
    near(v.clean, 100)
    near(v.accrued, 0)
    near(v.flows.length, frequency * 10)
    near(v.flows[0].coupon, 50000 / frequency)
  }
})
test('first coupon, principal and discounted payments reconcile to settlement cash', () => {
  const v = valueBond(base)
  assert.equal(v.flows[0].date, '2026-09-15')
  assert.equal(v.flows.at(-1).date, base.maturity)
  near(v.flows.at(-1).total, 1025000)
  near(
    v.flows.reduce((total, r) => total + r.pv, 0),
    v.settlementValue,
    1e-7,
  )
  near(v.accrued, 12500)
  near(v.clean * 10000 + v.accrued, v.settlementValue, 1e-7)
})
test('solver inverts prices across frequencies, conventions, zero and negative rates', () => {
  for (const frequency of [1, 2, 4])
    for (const basis of ['actual', 'us', 'euro'])
      for (const rate of [-0.02, 0, 0.0575, 0.1]) {
        const terms = { ...base, rate, basis, frequency }
        const price = valueBond(terms).clean
        near(valueBond({ ...terms, price, mode: 'yield' }).rate, rate)
      }
})
test('zero-coupon duration and convexity match analytic values', () => {
  const v = valueBond({ ...base, settlement: '2026-03-15', coupon: 0, rate: 0.04 })
  assert.equal(v.flows.length, 1)
  near(v.clean, 100 / 1.02 ** 20)
  near(v.macaulay, 10)
  near(v.modified, 10 / 1.02)
  near(v.convexity, (20 * 21) / 2.04 ** 2)
})
test('DV01 and convexity agree with independent repricing', () => {
  const v = valueBond(base)
  const up = valueBond({ ...base, rate: base.rate + 0.0001 })
  const down = valueBond({ ...base, rate: base.rate - 0.0001 })
  near((down.settlementValue - up.settlementValue) / 2, v.dv01, 0.001)
  near(((down.dirty + up.dirty - 2 * v.dirty) / v.dirty) * 1e8, v.convexity, 0.0001)
  near(scenario(v, 1).pnl, up.settlementValue - v.settlementValue, 1e-7)
  assert.equal(scenario(v, 0).pnl, 0)
  assert.ok(scenario(v, -100).pnl > 0 && scenario(v, 100).pnl < 0)
})
test('coupon roll preserves end-of-month and leap days', () => {
  const terms = { ...base, settlement: '2023-08-31', maturity: '2025-02-28' }
  assert.deepEqual(schedule(terms).dates, ['2024-02-29', '2024-08-31', '2025-02-28'])
  near(schedule({ ...terms, settlement: '2024-02-29' }).elapsed, 0)
  near(schedule({ ...terms, settlement: '2024-03-31', basis: 'us' }).elapsed, 30 / 180)
  near(schedule({ ...terms, settlement: '2024-03-31', basis: 'euro' }).elapsed, 31 / 180)
  near(schedule({ ...terms, settlement: '2024-03-31' }).elapsed, 31 / 184)
})
test('invalid dates, yields, inputs and unsolvable prices are rejected', () => {
  for (const bad of [
    { settlement: base.maturity },
    { maturity: '2027-02-29' },
    { frequency: 0 },
    { basis: 'other' },
    { maturity: '2226-06-15' },
    { face: -1 },
    { coupon: -1 },
    { rate: -1 },
    { price: 0, mode: 'yield' },
    { price: 1e14, mode: 'yield' },
  ])
    assert.throws(() => valueBond({ ...base, ...bad }))
})
test('finance expressions accept percentage syntax, payments and zero rates', () => {
  const calc = (expr) => Number(calculate(expr).result)
  near(calc('bondprice(5%;5%;10;2)'), 100)
  near(calc('ytm(5%;100;10;2)'), 0.05)
  near(calc('spread(5%;4.5%)'), 50)
  near(calc('pv(5%;1;105)'), 100)
  near(calc('fv(5%;1;100)'), 105)
  near(calc('pmt(0;12;1200)'), 100)
  near(calc('npv(10%;-100;110)'), 0)
  near(
    calc('dv01(5%;4%;10;2;1000000)'),
    valueBond({ ...base, settlement: '2026-03-15', rate: 0.04 }).dv01,
  )
  assert.throws(() => calc('bondprice(5%;5%;2.1;2)'))
})
test('the current dated bond is accessible as read-only calculator variables', () => {
  const settings = { bond: { bondYield: 0.0425, bondDV01: 796.8 } }
  assert.equal(calculate('spread(bondYield;4%)', settings).result, '25')
  assert.equal(calculate('bondDV01*25', settings).result, '19920')
  assert.throws(() => calculate('bondDV01=7', settings))
})
