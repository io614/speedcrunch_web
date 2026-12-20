import { valueBond, scenario } from './finance.js'

const $ = (selector) => document.querySelector(selector)
const $$ = (selector) => [...document.querySelectorAll(selector)]
const number = (value, places = 2) =>
  value.toLocaleString('en-US', {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  })
const pct = (rate, places = 3) => number(rate * 100, places) + '%'
const sign = (value) => (value > 0 ? '+' : '')
const bp = (value) => (value === 0 ? 'Base' : sign(value) + value + ' bp')
const fields = [
  'rate',
  'price',
  'coupon',
  'frequency',
  'face',
  'currency',
  'settlement',
  'maturity',
  'basis',
]
const key = 'speedcrunch.bond-terms.v1'

function quoteTable(selector, headers, rows) {
  const table = document.createElement('table')
  const head = table.createTHead().insertRow()
  for (const title of headers) {
    const th = document.createElement('th')
    th.textContent = title
    head.append(th)
  }
  const body = table.createTBody()
  for (const values of rows) {
    const row = body.insertRow()
    if (values[0] === 'Base') row.className = 'base'
    values.forEach((text, i) => {
      const cell = row.insertCell()
      cell.dataset.heading = headers[i]
      cell.textContent = text
    })
  }
  $(selector).replaceChildren(table)
}

function priceChart() {
  const area = $('#price-plot'),
    svg = $('#yield-chart'),
    label = $('#quote')
  let result,
    extent,
    shift = 0,
    left,
    right,
    top,
    bottom,
    y
  function draw(valuation = result, span = extent) {
    result = valuation
    extent = span
    const w = area.clientWidth,
      h = area.clientHeight
    if (!result || w < 100 || h < 80) return
    const steps = 100
    const prices = Array.from(
      { length: steps + 1 },
      (_, i) => scenario(result, span * ((2 * i) / steps - 1)).price,
    )
    // Choose evenly spaced, rounded price ticks independently of the hover values.
    const delta = prices[0] - prices[steps]
    const roughStep = delta / (h > 290 ? 6 : 4)
    const scale = 10 ** Math.floor(Math.log10(roughStep))
    const interval = ([1, 2, 2.5, 5].find((n) => n * scale >= roughStep) ?? 10) * scale
    const high = prices[0] + delta * 0.07
    const low = prices[steps] - delta * 0.07
    const digits = Math.max(0, -Math.floor(Math.log10(interval))) + (interval === 2.5 * scale ? 1 : 0)
    const tickLabel = (n) =>
      Math.abs(n) > 100000 || delta < 1e-6 ? n.toExponential(2) : number(n, digits)
    left = Math.max(34, tickLabel(high).length * 7 + 17)
    right = w - 25
    top = 10
    bottom = h - 31
    y = (price) => top + ((high - price) / (high - low)) * (bottom - top)
    const path = prices
      .map((price, i) => (i ? 'L' : 'M') + (left + (i / steps) * (right - left)) + ' ' + y(price))
      .join(' ')
    let grid = ''
    const firstTick = Math.ceil(low / interval)
    for (let i = 0; i < 10; i++) {
      const price = (firstTick + i) * interval
      if (price > high) break
      const yy = y(price)
      grid += `<line x1="${left}" x2="${right}" y1="${yy}" y2="${yy}"/>
        <text x="${left - 12}" y="${yy + 4}" text-anchor="end">${tickLabel(price)}</text>`
    }
    const ticks = w < 470 ? 2 : w < 675 ? 4 : 8
    for (let i = 0; i <= ticks; i++) {
      const xx = left + (i / ticks) * (right - left)
      const yieldTick = result.rate + (span * ((2 * i) / ticks - 1)) / 10000
      grid += `<text x="${xx}" y="${bottom + 24}" text-anchor="middle">${pct(yieldTick, 2)}</text>`
    }
    // SVG markup contains only locally computed numeric coordinates and tick values.
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
    svg.innerHTML = `<defs>
      <linearGradient id="price-fill" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="var(--chart)" stop-opacity=".16"/>
        <stop offset="1" stop-color="var(--chart)" stop-opacity=".008"/>
      </linearGradient>
    </defs>
    <g class="axes">${grid}</g>
    <path fill="url(#price-fill)" d="${path} L${right} ${bottom} L${left} ${bottom}Z"/>
    <path fill="none" stroke="var(--chart)" stroke-width="2.4" stroke-linecap="round" d="${path}"/>
    <path class="cross" stroke="var(--chart)" opacity=".55" stroke-dasharray="3 4" fill="none"/>
    <g class="point"><circle r="12" fill="var(--chart)" opacity=".12"/><circle r="5.75" fill="var(--chart)" stroke="var(--panel)" stroke-width="2.25"/></g>`
    area.setAttribute('aria-valuemin', -span)
    area.setAttribute('aria-valuemax', span)
    inspect(0)
  }
  function inspect(shiftBp) {
    if (!result || !svg.querySelector('.point')) return
    shift = Math.round(Math.max(-extent, Math.min(extent, shiftBp)))
    const data = scenario(result, shift)
    const x = left + ((right - left) * (shift / extent + 1)) / 2,
      yy = y(data.price)
    svg.querySelector('.point').setAttribute('transform', 'translate(' + x + ' ' + yy + ')')
    svg.querySelector('.cross').setAttribute('d', 'M' + left + ' ' + yy + 'H' + x + 'V' + bottom)
    label.firstElementChild.textContent = pct(data.rate, 2)
    label.lastElementChild.textContent = number(data.price, 4)
    const labelX = x + label.offsetWidth + 15 < area.clientWidth ? x + 15 : x - label.offsetWidth - 15
    label.style.left = Math.max(0, labelX) + 'px'
    label.style.top = (yy < 55 ? yy + 14 : yy - label.offsetHeight - 8) + 'px'
    area.setAttribute('aria-valuenow', shift)
    area.setAttribute(
      'aria-valuetext',
      'Yield ' + pct(data.rate) + ' at clean price ' + number(data.price, 4),
    )
    $('#shock-summary').textContent = shift
      ? bp(shift) + ' · ' + sign(data.change) + pct(data.change, 2)
      : 'Base yield ' + pct(result.rate, 2)
  }
  function move(e) {
    const xx = e.clientX - area.getBoundingClientRect().left
    inspect(extent * ((2 * (xx - left)) / (right - left) - 1))
  }
  area.onpointermove = area.onpointerdown = move
  area.onpointerleave = () => inspect(0)
  area.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(e.key)) return
    e.preventDefault()
    if (e.key === 'Home') inspect(-extent)
    else if (e.key === 'End') inspect(extent)
    else if (e.key === 'Escape') inspect(0)
    else inspect(shift + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 25 : 1))
  }
  new ResizeObserver(() => draw()).observe(area)
  return draw
}

function exportReport(input, valuation, shocks) {
  const { currency, face, frequency, coupon, settlement, maturity, basis } = input
  const v = valuation
  const rows = [
    ['Fixed-rate bond', currency],
    ['Face value', face],
    ['Coupon (%)', coupon * 100],
    ['Coupons per year', frequency],
    ['Settlement', settlement],
    ['Maturity', maturity],
    ['Day count', { actual: 'Actual/Actual (ICMA)', us: '30/360 US', euro: '30E/360' }[basis]],
    ['Clean price', v.clean],
    ['Yield (%)', v.rate * 100],
    ['Dirty price', v.dirty],
    ['Current yield (%)', v.current * 100],
    ['Accrued interest', v.accrued],
    ['Settlement amount', v.settlementValue],
    ['DV01', v.dv01],
    ['Modified duration', v.modified],
    ['Macaulay duration', v.macaulay],
    ['Convexity', v.convexity],
    [],
    ['Shift (bp)', 'Yield (%)', 'Clean price', 'Return (%)', 'P&L'],
    ...shocks.map((s) => [s.shiftBp, s.rate * 100, s.price, s.change * 100, s.pnl]),
    [],
    ['Payment date', 'Coupon', 'Principal', 'Total', 'Present value'],
    ...v.flows.map((s) => [s.date, s.coupon, s.principal, s.total, s.pv]),
  ]
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([rows.map((row) => row.join(',')).join('\r\n')], { type: 'text/csv' }),
  )
  link.download = 'bond-' + maturity + '.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export function initBonds(onStorageError) {
  const form = $('#terms'),
    f = form.elements,
    plot = priceChart(),
    range = $('#range')
  let mode = 'price',
    view = 'curve',
    valuation,
    input,
    shocks
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (saved && fields.every((name) => typeof saved[name] === 'string')) {
      for (const field of fields) f[field].value = saved[field]
      mode = saved.mode === 'yield' ? 'yield' : 'price'
    }
  } catch {
    onStorageError()
  }
  function display() {
    if (!valuation) return
    const v = valuation
    const money = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: input.currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    const values = {
      clean: number(v.clean, 4),
      dirty: number(v.dirty, 4),
      ytm: pct(v.rate),
      current: pct(v.current),
      amount: money.format(v.settlementValue),
      accrued: money.format(v.accrued),
      dv01: money.format(v.dv01),
      modified: number(v.modified, 3) + ' yr',
      macaulay: number(v.macaulay, 3) + ' yr',
      convexity: number(v.convexity, 3),
    }
    for (const [id, text] of Object.entries(values)) {
      const element = $('#' + id)
      element.textContent = text
      // Allow long currency amounts to scale down within their metric column.
      if (element.tagName === 'STRONG') element.style.setProperty('--characters', text.length)
    }
    $('#overview').dataset.mode = mode
    for (const b of $$('[data-view]')) b.setAttribute('aria-pressed', b.dataset.view === view)
    $('#plot-area').hidden = view !== 'curve'
    $('#cash-table').hidden = view !== 'flows'
    $('#shock-table').hidden = view !== 'scenarios'
    range.hidden = view === 'flows'
    const span = Number(range.value)
    shocks = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((step) => scenario(v, step * span))
    if (view === 'curve') plot(v, span)
    if (view === 'flows')
      quoteTable(
        '#cash-table',
        ['Payment date', 'Coupon', 'Principal', 'Cash flow', 'Present value'],
        v.flows.map((row) => [
          row.date,
          number(row.coupon),
          number(row.principal),
          number(row.total),
          number(row.pv),
        ]),
      )
    if (view === 'scenarios')
      quoteTable(
        '#shock-table',
        ['Yield shift', 'Yield', 'Clean price', 'Return', 'P&L (' + input.currency + ')'],
        shocks.map((s) => [
          bp(s.shiftBp),
          pct(s.rate, 4),
          number(s.price, 4),
          sign(s.change) + pct(s.change, 2),
          sign(s.pnl) + number(s.pnl),
        ]),
      )
  }
  function refresh() {
    for (const b of $$('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === mode)
    $('#price-label').hidden = f.price.disabled = mode === 'price'
    $('#rate-label').hidden = f.rate.disabled = mode === 'yield'
    const values = Object.fromEntries(fields.map((name) => [name, f[name].value]))
    try {
      if (!/^([0-9]+|[0-9]{1,3}(,[0-9]{3})+)(\.[0-9]{0,2})?$/.test(values.face))
        throw Error('Enter a face value with up to two decimal places.')
      if (!values.currency) throw Error('Choose a currency.')
      if (!values.coupon || !(mode === 'price' ? values.rate : values.price))
        throw Error('Enter the coupon rate and the price or yield.')
      input = {
        ...values,
        mode,
        price: Number(values.price),
        coupon: values.coupon / 100,
        rate: values.rate / 100,
        frequency: Number(values.frequency),
        face: Number(values.face.replaceAll(',', '')),
      }
      valuation = valueBond(input)
      try {
        localStorage.setItem(key, JSON.stringify({ ...values, mode }))
      } catch {
        onStorageError()
      }
    } catch (error) {
      valuation = null
      $('#invalid-terms p').textContent = error.message
    }
    $('#invalid-terms').hidden = !!valuation
    $('.analytics').hidden = $('#download-bond').disabled = !valuation
    display()
  }
  for (const b of $$('[data-mode]'))
    b.onclick = () => {
      if (mode === b.dataset.mode) return
      mode = b.dataset.mode
      if (valuation) {
        if (mode === 'price') f.rate.value = Number((valuation.rate * 100).toPrecision(12))
        else f.price.value = Number(valuation.clean.toPrecision(12))
      }
      refresh()
    }
  for (const b of $$('[data-view]'))
    b.onclick = () => {
      view = b.dataset.view
      display()
    }
  form.oninput = refresh
  form.onsubmit = (e) => e.preventDefault()
  f.face.onfocus = () => {
    f.face.value = f.face.value.replaceAll(',', '')
    f.face.select()
  }
  f.face.onblur = () => {
    if (valuation) f.face.value = input.face.toLocaleString('en-US', { maximumFractionDigits: 2 })
    refresh()
  }
  range.onchange = display
  $('#restore-bond').onclick = () => {
    form.reset()
    mode = 'price'
    view = 'curve'
    range.value = '200'
    refresh()
  }
  $('#download-bond').onclick = () => exportReport(input, valuation, shocks)
  $('#guide').onclick = () => $('#method').showModal()
  function variables() {
    if (!valuation) return {}
    const v = valuation
    return {
      bondPrice: v.clean,
      bondYield: v.rate,
      bondDV01: v.dv01,
      bondFace: input.face,
      bondDirty: v.dirty,
      bondAccrued: v.accrued,
      bondValue: v.settlementValue,
      bondModDur: v.modified,
      bondMacDur: v.macaulay,
      bondConvexity: v.convexity,
    }
  }
  return { refresh, variables }
}
