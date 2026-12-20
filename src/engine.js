import { finance } from './finance.js'
import { all, create } from 'mathjs'

const math = create(all, { number: 'BigNumber', precision: 64, relTol: 1e-55, absTol: 1e-60 })
const forbidden = new Set([
  'import',
  'createUnit',
  'evaluate',
  'parse',
  'simplify',
  'derivative',
  'resolve',
  'config',
  'reviver',
  'parser',
  'compile',
  'help',
  'chain',
  'map',
  'filter',
  'forEach',
  'typed',
  'factory',
  'print',
  'range',
  'zeros',
  'ones',
  'identity',
  'resize',
  'reshape',
  'random',
  'randomInt',
  'pickRandom',
  'constructor',
  'prototype',
  '__proto__',
])
const aliases = {
  ...finance,
  ln: math.log,
  log: (x, base) => (base === undefined ? math.log10(x) : math.log(x, base)),
  lg: math.log10,
  lb: math.log2,
  root: math.nthRoot,
  average: math.mean,
  ncr: math.combinations,
  npr: math.permutations,
  fact: math.factorial,
  stdevs: math.std,
  stdevp: (...xs) => math.std(xs, 'uncorrected'),
  vars: math.variance,
  varp: (...xs) => math.variance(xs, 'uncorrected'),
  rand: () => math.bignumber(Math.random()),
  randint: (a, b) => math.bignumber(math.randomInt(Number(a), Number(b) + 1)),
  frac: (x) => math.subtract(x, math.fix(x)),
  int: math.fix,
  dec: math.bignumber,
  oct: math.oct,
  xor: math.bitXor,
  // Keep the familiar desktop form of the function as well as sqrt(x).
  sqr: (x) => math.multiply(x, x),
}

function builtins(angle) {
  const bindings = new Map(Object.entries(aliases))
  const factor = math.divide(math.pi, 180)
  for (const name of ['sin', 'cos', 'tan', 'sec', 'csc', 'cot']) {
    bindings.set(name, (x) => {
      if (math.isComplex(x) || math.isMatrix(x)) return math[name](x)
      const rad = math.isUnit(x) ? x.toNumeric('rad') : angle === 'deg' ? math.multiply(x, factor) : x
      const turns = math.divide(rad, math.divide(math.pi, 2))
      // Eliminate small residuals from the finite precision of pi at quarter turns.
      if (
        math.abs(turns) < 1e12 &&
        (Number(turns) === 0 || (math.abs(turns) >= 0.5 && math.equal(turns, math.round(turns))))
      ) {
        const index = Number(math.mod(math.round(turns), 4))
        const sin = [0, 1, 0, -1][index],
          cos = [1, 0, -1, 0][index]
        const exact = { sin, cos, tan: sin / cos, cot: cos / sin, sec: 1 / cos, csc: 1 / sin }[name]
        if (!Number.isFinite(exact)) throw Error('Undefined at this angle')
        return math.bignumber(exact)
      }
      return math[name](rad)
    })
  }
  if (angle === 'deg') {
    for (const name of ['asin', 'acos', 'atan', 'atan2', 'asec', 'acsc', 'acot']) {
      bindings.set(name, (...args) => {
        const result = math[name](...args)
        return math.isComplex(result) ? result : math.divide(result, factor)
      })
    }
  }
  return bindings
}

function normalize(raw) {
  if (raw.length > 2048) throw Error('Expression is too long')
  let source = raw
    .trim()
    .replace(/[×·⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, ' pi ')
    .replace(/τ/g, ' tau ')
    .replace(/φ/g, ' phi ')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/°/g, ' deg ')
    .replace(/->|→/g, ' to ')
    .replace(/\[([a-zA-Z][\w]*)\]/g, (_, name) => ' scUnit_' + name + ' ')
    .replaceAll('{', '[')
    .replaceAll('}', ']')
    .replaceAll(';', ',')
    .replace(/\*\*/g, '^')
    .replace(/\bans\b/gi, 'ans')
  if (/["'`#\n\r]/.test(source)) throw Error('Enter one mathematical expression')
  const missing = (source.match(/\(/g) || []).length - (source.match(/\)/g) || []).length
  source += ')'.repeat(Math.max(0, missing))
  return source.replace(/,\s*\)/g, ')').trim()
}

function parse(source) {
  const node = math.parse(source)
  node.traverse((part) => {
    if (
      part.isBlockNode ||
      part.isObjectNode ||
      part.isAccessorNode ||
      part.isRangeNode ||
      forbidden.has(part.name) ||
      (part.isFunctionNode && !part.fn.isSymbolNode)
    )
      throw Error('Unsupported expression')
    if (part.isAssignmentNode || part.isFunctionAssignmentNode) {
      if (
        part !== node ||
        !/^[a-zA-Z][\w]*$/.test(part.name) ||
        part.name === 'ans' ||
        part.name.startsWith('scUnit_')
      )
        throw Error('Use a single variable or function name on the left')
    }
    if (part.isConstantNode && math.isBigNumber(part.value) && Math.abs(part.value.e) > 100000)
      throw Error('Exponent is too large')
  })
  return node
}

export function format(value, { digits = 16, format = 'decimal' } = {}) {
  if (typeof value === 'function') return value.syntax
  if (typeof value === 'string') return value
  if (math.isBigNumber(value) || typeof value === 'number') {
    if (typeof value === 'number' ? !Number.isFinite(value) : !value.isFinite())
      throw Error('Result is undefined or infinite')
    if (format === 'decimal' && math.isBigNumber(value) && value.isInteger() && value.e < 64)
      return value.toFixed(0)
    const base = { binary: 2, octal: 8, hex: 16 }[format]
    if (base && math.isInteger(value)) {
      if (Math.abs(value.e) > 2000) throw Error('Too many digits for this base')
      const integer = BigInt(math.format(value, { notation: 'fixed', precision: 0 }))
      return (
        (integer < 0n ? '-' : '') +
        { 2: '0b', 8: '0o', 16: '0x' }[base] +
        (integer < 0n ? -integer : integer).toString(base)
      )
    }
  }
  const options = { precision: digits, lowerExp: -9, upperExp: Math.max(21, digits) }
  if (format === 'scientific') options.notation = 'exponential'
  return math.format(value, options)
}

// Each call gets an isolated scope. A preview can never change a stored definition.
export function calculate(raw, settings = {}, saved = {}) {
  const scope = builtins(settings.angle)
  const linked = Object.entries(settings.bond ?? {})
  for (const [key, number] of linked) scope.set(key, math.bignumber(number.toPrecision(14)))
  const definitions = new Map(Object.entries(saved))
  for (const [name, item] of definitions) {
    if (item.fn) {
      const fn = parse(item.fn)
      prepareUnits(fn)
      fn.evaluate(scope)
    } else scope.set(name, JSON.parse(item.json, math.reviver))
  }
  const source = normalize(raw)
  if (!source) throw Error('Enter an expression')
  const tree = parse(source)
  // Bracketed units remain unambiguous even when a variable shadows a unit.
  function prepareUnits(node) {
    node.traverse((part) => {
      if (part.isSymbolNode && part.name.startsWith('scUnit_'))
        scope.set(part.name, math.unit(part.name.slice(7)))
    })
  }
  prepareUnits(tree)
  if (
    (tree.isAssignmentNode || tree.isFunctionAssignmentNode) &&
    linked.some(([name]) => name === tree.name)
  )
    throw Error('Current bond values are read only. Change them under Fixed income.')
  const value = tree.evaluate(scope)
  if (typeof value === 'function' && !tree.isFunctionAssignmentNode)
    throw Error('Enter a function argument')
  if (math.isUnit(value) && value.value === null) throw Error('Enter a value before the unit')
  const result = format(value, settings)
  if (!result || result.length > 8192) throw Error('Result is too long')
  if (tree.isFunctionAssignmentNode) {
    definitions.set(tree.name, { fn: source, label: result })
  } else {
    const item = { json: JSON.stringify(value, math.replacer), label: format(value, { digits: 16 }) }
    if (item.json.length > 32000) throw Error('Result is too large')
    if (tree.isAssignmentNode) definitions.set(tree.name, item)
    definitions.set('ans', item)
  }
  return { result, definitions: Object.fromEntries(definitions) }
}
