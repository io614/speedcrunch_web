import assert from 'node:assert/strict'
import test from 'node:test'
import { calculate } from '../src/engine.js'
import { functions, constants } from '../src/catalog.js'

const result = (raw, settings, saved) => calculate(raw, settings, saved).result
test('high precision and exact integer display', () => {
  assert.equal(result('0.1+0.2'), '0.3')
  assert.equal(result('1/3', { digits: 50 }), '0.' + '3'.repeat(50))
  assert.equal(result('2^64'), '18446744073709551616')
  assert.equal(result('sqrt(2)', { digits: 8 }), '1.4142136')
})
test('syntax, precedence and percentage arithmetic', () => {
  assert.equal(result('√(3² + 4²)'), '5')
  assert.equal(result('2(5+4) × 3 ÷ 2'), '27')
  assert.equal(result('2^3^2'), '512')
  assert.equal(result('100 − 12%'), '88')
  assert.equal(result('2π - tau'), '0')
  assert.equal(result('average(1;2;3;)'), '2')
  assert.equal(result('sqrt(16'), '4')
  assert.equal(result('5!'), '120')
})
test('trigonometry in degrees and radians', () => {
  const deg = { angle: 'deg' }
  assert.equal(result('sin(30)', deg), '0.5')
  assert.equal(result('cos(90)', deg), '0')
  assert.equal(result('sin(180)', deg), '0')
  assert.equal(result('asin(1)', deg), '90')
  assert.equal(result('sin(pi/2)', { angle: 'rad' }), '1')
  assert.equal(result('sin(90°)', { angle: 'rad' }), '1')
  assert.equal(result('cos(pi rad)', deg), '-1')
  assert.equal(result('sin(1e-62)'), '1e-62')
  assert.throws(() => result('tan(90)', deg))
})
test('variables, function definitions and full-precision ans survive serialization', () => {
  let saved = {}
  for (const raw of ['a=1/3', 'f(x;y)=a*x+y']) {
    saved = JSON.parse(JSON.stringify(calculate(raw, { digits: 8 }, saved).definitions))
  }
  assert.equal(result('ans * 3', {}, saved), '1')
  assert.equal(result('f(3;5)', {}, saved), '6')
  calculate('a=7', {}, saved)
  assert.equal(result('f(3;5)', {}, saved), '6')
})
test('units, including names shared with variables', () => {
  const saved = calculate('m=7').definitions
  assert.equal(result('90 km/h to m/s'), '25 m / s')
  assert.equal(result('2 [m] -> [cm]', {}, saved), '200 cm')
  assert.equal(result('2m', {}, saved), '14')
  assert.equal(result('5 inch to cm'), '12.7 cm')
  assert.throws(() => result('2 kg + 3 cm'))
})
test('base formatting and bit operations', () => {
  assert.equal(result('0xff + 1', { format: 'hex' }), '0x100')
  assert.equal(result('3 << 2', { format: 'binary' }), '0b1100')
  assert.equal(result('-8', { format: 'octal' }), '-0o10')
  assert.equal(result('bitAnd(5;3)'), '1')
})
test('complex numbers, matrices and statistics', () => {
  assert.equal(result('sqrt(-1)'), 'i')
  assert.equal(result('abs(3+4i)'), '5')
  assert.equal(result('det({{1;2};{3;4}})'), '-2')
  assert.equal(result('stdevp(0;2)'), '1')
  assert.equal(result('log(100)+ln(e)'), '3')
  assert.equal(result('ncr(10;2)'), '45')
})
test('invalid inputs and unsupported expressions fail cleanly', () => {
  for (const raw of ['x=', '1/0', '2 +', 'a.b', '(x=1)+2', 'evaluate(2)', 'ans=9', '1:500000', '"test"'])
    assert.throws(() => result(raw), raw)
})
test('catalog entries resolve', () => {
  for (const [name] of Object.values(constants).flat()) assert.ok(result(name), name)
  for (const [sig] of Object.values(functions).flat()) {
    const name = sig.split('(')[0]
    const examples = {
      ytm: '5%;98;10;2',
      dv01: '5%;4%;10;2;1000000',
      pv: '5%;10;1000',
      fv: '5%;10;1000',
      pmt: '5%;10;1000',
      npv: '5%;-100;60;60',
      atanh: '0.5',
      randint: '1;6',
      dot: '{1;2};{1;2}',
      cross: '{1;2;3};{3;2;1}',
      log: '8;2',
    }
    const args =
      examples[name] ??
      sig
        .slice(name.length + 1, -1)
        .replaceAll('A', '{{1;2};{3;4}}')
        .replace(/[a-z]/g, '1')
        .replace('…', '1;2;3')
    assert.ok(result(name + '(' + args + ')'), sig)
  }
})
