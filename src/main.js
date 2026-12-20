import './style.css'
import './bonds.css'
import { initBonds } from './bonds.js'
import { Landmark, Calculator, SlidersHorizontal, RotateCcw, CircleHelp, CircleAlert } from 'lucide'
import {
  createIcons,
  createElement,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownLeft,
  Delete,
  Download,
  Grid3X3,
  History,
  Keyboard,
  Moon,
  Search,
  Settings,
  Sun,
  Trash2,
  X,
} from 'lucide'
import { functions, constants } from './catalog.js'

const $ = (selector) => document.querySelector(selector)
const $$ = (selector) => [...document.querySelectorAll(selector)]
const input = $('#expression'),
  search = $('#search'),
  suggestions = $('#suggestions')
const defaults = {
  angle: 'deg',
  digits: 16,
  format: 'decimal',
  theme: 'light',
  keypad: false,
  live: true,
  autocomplete: true,
  continue: true,
}
const storageKey = 'speedcrunch.finance.v1'
let prefs = { ...defaults },
  entries = [],
  definitions = {}
let tab = 'functions',
  historyIndex,
  draft = '',
  matches = [],
  selected = 0
let previewTimer,
  noticeTimer,
  revision = 0,
  committing = false
const mobile = matchMedia('(max-width: 900px)')
try {
  const state = JSON.parse(localStorage.getItem(storageKey))
  if (state) {
    prefs = { ...defaults, ...state.prefs }
    entries = state.entries
    definitions = state.definitions
  }
} catch {
  storageUnavailable()
}

function storageUnavailable() {
  $('#saved').textContent = 'Session only'
  $('#saved').classList.add('failed')
}
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ prefs, entries, definitions }))
  } catch {
    storageUnavailable()
  }
}
function notify(text) {
  clearTimeout(noticeTimer)
  $('#notice').textContent = text
  $('#notice').hidden = false
  noticeTimer = setTimeout(() => ($('#notice').hidden = true), 1800)
}
function element(tag, text, className) {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (className) node.className = className
  return node
}
function button(label, action, className) {
  const b = element('button', label, className)
  b.onclick = action
  return b
}
function iconButton(icon, label, action) {
  const b = button('', action, 'icon')
  b.append(createElement(icon, { class: 'lucide' }))
  b.title = label
  b.setAttribute('aria-label', label)
  return b
}
createIcons({
  icons: {
    Landmark,
    Calculator,
    SlidersHorizontal,
    RotateCcw,
    CircleHelp,
    CircleAlert,
    ArrowUpRight,
    BookOpen,
    ChevronDown,
    ChevronRight,
    CornerDownLeft,
    Download,
    Grid3X3,
    Grid3x3: Grid3X3,
    History,
    Keyboard,
    Moon,
    Search,
    Settings,
    Sun,
    Trash2,
    X,
  },
})
if (!/Mac|iPhone|iPad/.test(navigator.platform)) {
  $('#search-hint').textContent = 'Ctrl K'
  $$('.mod').forEach((node) => (node.textContent = 'Ctrl'))
}

// One worker at a time, with a hard timeout even for incomplete previews.
const spawn = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
let worker = spawn(),
  busy = false,
  timeout
function evaluate(commit) {
  const raw = input.value.trim()
  if (!raw || committing) return
  clearTimeout(previewTimer)
  const ticket = ++revision
  if (commit) {
    committing = true
    suggestions.hidden = true
  }
  if (busy) {
    clearTimeout(timeout)
    worker.terminate()
    worker = spawn()
  }
  busy = true
  const active = worker
  timeout = setTimeout(() => {
    busy = false
    active.terminate()
    worker = spawn()
    finish({ error: 'Calculation took too long' })
  }, 5000)
  function finish({ result, definitions: next, error }) {
    clearTimeout(timeout)
    if (active === worker) busy = false
    if (commit) committing = false
    if (!commit && ticket !== revision) return
    if (error) {
      if (commit) showPreview(error, true)
      return
    }
    if (!commit) return showPreview('= ' + result)
    definitions = next
    entries.push({ raw, result })
    save()
    renderTape()
    renderCatalog()
    if (ticket === revision) setInput('')
    else changed()
    focusEditor()
  }
  active.onmessage = (e) => finish(e.data)
  active.onerror = () => finish({ error: 'Could not run the calculator. Reload and try again.' })
  active.postMessage({ raw, settings: { ...prefs, bond: bondView.variables() }, definitions })
}
function showPreview(message = '', error = false) {
  const preview = $('#preview')
  preview.textContent = message
  preview.classList.toggle('error', error)
  preview.hidden = !message
  $('#tape').scrollTop = $('#tape').scrollHeight
}
function changed(complete = true) {
  revision++
  clearTimeout(previewTimer)
  showPreview()
  $('#highlight').replaceChildren()
  for (const token of input.value.match(/[a-zA-Z_πφτ]+\w*|./gu) || []) {
    const color = /^[a-zA-Z_πφτ]/.test(token) ? 'symbol' : /[-+*/^%=!×÷−]/.test(token) ? 'operator' : ''
    $('#highlight').append(element('span', token, color))
  }
  syncScroll()
  suggestions.hidden = true
  if (complete && prefs.autocomplete) suggest()
  if (prefs.live && input.value.trim()) previewTimer = setTimeout(() => evaluate(false), 130)
}
function syncScroll() {
  $('#highlight').scrollLeft = input.scrollLeft
}
function focusEditor() {
  if (matchMedia('(pointer:fine)').matches) input.focus({ preventScroll: true })
}
function setInput(value, caret = value.length) {
  input.value = value
  input.setSelectionRange(caret, caret)
  input.scrollLeft = input.scrollWidth
  historyIndex = entries.length
  changed(false)
}
function insert(value, offset = 0, start = input.selectionStart) {
  const end = input.selectionEnd
  if (value === ')' && input.value[start] === ')' && start === end) {
    input.setSelectionRange(start + 1, start + 1)
    focusEditor()
    return
  }
  if (value === '1/()' && start === end && input.value) {
    setInput('1/(' + input.value + ')')
    focusEditor()
    return
  }
  if (value.endsWith('()') && start === input.selectionStart && end > start) {
    value = value.slice(0, -1) + input.value.slice(start, end) + ')'
    offset = 0
  }
  if (!input.value && prefs.continue && definitions.ans && /^[+*/^×÷]/.test(value)) value = 'ans' + value
  input.setRangeText(value, start, end, 'end')
  const pos = start + value.length + offset
  input.setSelectionRange(pos, pos)
  historyIndex = entries.length
  focusEditor()
  changed(false)
}
function backspace() {
  const { selectionStart: a, selectionEnd: b } = input
  const start = a === b ? Math.max(0, a - 1) : a
  const pair = a === b && input.value.slice(start, a + 1) === '()'
  input.setRangeText('', start, b + Number(pair), 'end')
  changed(false)
  focusEditor()
}
input.oninput = () => {
  if (prefs.continue && definitions.ans && /^[+*/^×÷]$/.test(input.value)) setInput('ans' + input.value)
  else changed()
  historyIndex = entries.length
}
input.onscroll = syncScroll
input.onclick = () => (suggestions.hidden = true)
input.onblur = () => (suggestions.hidden = true)
input.onkeydown = (e) => {
  const key = e.key
  if (!suggestions.hidden) {
    if (key === 'Tab' || (key === 'Enter' && selected >= 0)) {
      e.preventDefault()
      suggestions.children[Math.max(0, selected)].click()
      return
    }
    if (key === 'ArrowUp' || key === 'ArrowDown') {
      e.preventDefault()
      selected = (selected + (key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length
      Array.from(suggestions.children).forEach((child, i) =>
        child.classList.toggle('active', i === selected),
      )
      suggestions.children[selected].scrollIntoView({ block: 'nearest' })
      return
    }
    if (key === 'Escape') {
      suggestions.hidden = true
      return
    }
  }
  if (key === 'Enter') {
    e.preventDefault()
    evaluate(true)
  }
  if (key === 'Escape') setInput('')
  if (key === ')' && input.value[input.selectionStart] === ')') {
    e.preventDefault()
    const pos = input.selectionStart + 1
    input.setSelectionRange(pos, pos)
  }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    e.preventDefault()
    if (historyIndex === entries.length) draft = input.value
    const index = Math.max(0, Math.min(entries.length, historyIndex + (key === 'ArrowUp' ? -1 : 1)))
    setInput(entries[index]?.raw ?? draft)
    historyIndex = index
  }
}
$('#submit').onclick = () => evaluate(true)
const scientific = [
  ['sin', 'sin()'],
  ['cos', 'cos()'],
  ['tan', 'tan()'],
  ['ln', 'ln()'],
  ['log', 'log()'],
  ['xʸ', '^'],
  ['√', 'sqrt()'],
  ['x²', '^2'],
  ['1/x', '1/()'],
  ['π', 'π'],
  ['e', 'e'],
  ['n!', '!'],
  ['(', '('],
  [')', ')'],
  ['ans', 'ans'],
]
for (const [label, value] of scientific) {
  $('#science').append(button(label, () => insert(value, value.endsWith('()') ? -1 : 0)))
}
for (const label of [
  'AC',
  'delete',
  '%',
  '÷',
  '7',
  '8',
  '9',
  '×',
  '4',
  '5',
  '6',
  '−',
  '1',
  '2',
  '3',
  '+',
  '0',
  '.',
  '±',
  '=',
]) {
  if (label === 'delete') {
    const del = iconButton(Delete, 'Backspace', backspace)
    del.className = 'action'
    $('#numbers').append(del)
    continue
  }
  const cls =
    label === 'AC'
      ? 'action'
      : label === '='
        ? 'equals'
        : label === '%'
          ? 'op percent'
          : '÷×−+'.includes(label)
            ? 'op'
            : ''
  $('#numbers').append(
    button(
      label,
      () => {
        if (label === '=') return evaluate(true)
        if (label === 'AC') {
          setInput('')
          focusEditor()
          return
        }
        if (label === '±') {
          const value = input.value
          setInput(
            value.startsWith('-(') && value.endsWith(')')
              ? value.slice(2, -1)
              : /^-?[\d.]*$/.test(value)
                ? value.startsWith('-')
                  ? value.slice(1)
                  : '-' + value
                : '-(' + value + ')',
          )
          focusEditor()
          return
        }
        insert(label === '−' && prefs.continue && !input.value && definitions.ans ? 'ans−' : label)
      },
      cls,
    ),
  )
}
for (const area of [$('#keypad'), suggestions, $('#submit')]) {
  area.onmousedown = (e) => e.preventDefault()
}
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value)
    notify('Result copied')
  } catch {
    setInput(value)
    input.select()
    notify('Result selected for copying')
  }
}
function renderTape() {
  $('#empty').hidden = !!entries.length
  $('#clear').disabled = $('#export').disabled = !entries.length
  $('#entries').replaceChildren()
  for (const { raw, result } of entries) {
    const li = element('li')
    const pair = element('div', undefined, 'calculation')
    const expr = button(raw, () => {
      setInput(raw)
      focusEditor()
    })
    expr.title = 'Use expression'
    const answer = button('= ' + result, () => insert(result), 'result')
    answer.title = 'Insert result'
    pair.append(expr, answer)
    li.append(
      pair,
      iconButton(Copy, 'Copy result', () => copy(result)),
    )
    $('#entries').append(li)
  }
  historyIndex = entries.length
  $('#tape').scrollTop = $('#tape').scrollHeight
}

function referenceItem([signature, description], action) {
  const [name, args] = signature.split('(')
  const b = button('', action, 'item')
  const code = element('code', name)
  if (args) code.append(element('span', '(' + args))
  b.append(code, element('span', description))
  b.title = signature + ' — ' + description
  return b
}
function useItem(signature, start) {
  closeLibrary()
  const [name, args] = signature.split('(')
  insert(args ? name + '()' : name, args && args !== ')' ? -1 : 0, start)
}
function variables() {
  return Object.entries(definitions).map(([name, item]) =>
    item.fn ? [item.label, item.fn] : [name, item.label],
  )
}
function activeBond() {
  return Object.entries(bondView.variables()).map(([name, value]) => [
    name,
    String(Number(value.toPrecision(10))),
  ])
}
function suggest() {
  const part = input.value.slice(0, input.selectionStart).match(/[a-zA-Z_]\w*$/)?.[0]
  if (!part || part.length < 2 || input.value[input.selectionStart] === '(') return
  const list = [
    ...variables(),
    ...activeBond(),
    ...Object.values(functions).flat(),
    ...Object.values(constants).flat(),
  ]
  matches = list
    .filter(([name]) => name.toLowerCase().startsWith(part.toLowerCase()) && name !== part)
    .slice(0, 5)
  selected = -1
  const start = input.selectionStart - part.length
  suggestions.replaceChildren(
    ...matches.map((item) => referenceItem(item, () => useItem(item[0], start))),
  )
  suggestions.hidden = !matches.length
}
function renderCatalog() {
  const catalog = $('#catalog')
  const collapsed = [...catalog.querySelectorAll('details:not([open])')].map((x) => x.dataset.group)
  catalog.replaceChildren()
  const groups =
    tab === 'functions'
      ? functions
      : tab === 'constants'
        ? constants
        : { 'Current bond': activeBond(), 'Saved variables': variables() }
  const query = search.value.trim().toLowerCase()
  $('#search-hint').hidden = !!query
  for (const [name, items] of Object.entries(groups)) {
    const filtered = items.filter((item) => (name + ' ' + item.join(' ')).toLowerCase().includes(query))
    if (!filtered.length) continue
    const group = element('details')
    group.dataset.group = name
    group.open = !!query || !collapsed.includes(name)
    const heading = element('summary', name)
    heading.append(createElement(ChevronDown, { class: 'lucide' }))
    group.append(heading)
    for (const item of filtered) {
      const b = referenceItem(item, () => useItem(item[0]))
      if (name === 'Saved variables' && item[0] !== 'ans') {
        const row = element('div', undefined, 'variable')
        const key = item[0].split('(')[0]
        row.append(
          b,
          iconButton(X, 'Delete ' + key, () => {
            delete definitions[key]
            save()
            renderCatalog()
            changed(false)
          }),
        )
        group.append(row)
      } else group.append(b)
    }
    catalog.append(group)
  }
  if (!catalog.children.length)
    catalog.append(
      element(
        'p',
        query ? 'No matches found.' : 'Define a variable with x = 5 or a function with f(x) = x^2.',
      ),
    )
}
function selectTab(name) {
  tab = name
  $$('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === tab))
  search.placeholder = 'Search ' + tab + '…'
  search.value = ''
  renderCatalog()
  $('#catalog').scrollTop = 0
}
$$('[data-tab]').forEach((b) => (b.onclick = () => selectTab(b.dataset.tab)))
search.oninput = renderCatalog
search.onkeydown = (e) => {
  if (e.key === 'Enter') $('#catalog .item')?.click()
  if (e.key === 'Escape' && !search.value) {
    closeLibrary()
    input.focus()
  }
}
function closeLibrary() {
  $('aside').classList.remove('open')
}
$('#close-library').onclick = closeLibrary
$('#open-library').onclick = () => $('aside').classList.add('open')
document.addEventListener('click', (e) => {
  if (!e.target.closest('aside,#open-library')) closeLibrary()
})
function applySettings() {
  const light = prefs.theme === 'light'
  document.documentElement.classList.toggle('light', light)
  $('meta[name="theme-color"]').content = light ? '#f6f6f1' : '#101614'
  $('#theme').title = light ? 'Use dark theme' : 'Use light theme'
  $$('[data-angle]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.angle === prefs.angle))
  $('#format').value = prefs.format
  $('#format-label').textContent = $('#format').selectedOptions[0].textContent
  $('#keypad').hidden = !prefs.keypad
  $('#toggle').setAttribute('aria-expanded', prefs.keypad)
  $('#digits').value = prefs.digits
  $('#precision').textContent = prefs.digits + '-digit precision'
  for (const id of ['live', 'autocomplete', 'continue']) $('#' + id).checked = prefs[id]
  save()
  changed(false)
}
function changeSetting(key, value) {
  prefs[key] = value
  applySettings()
  focusEditor()
}
$('#theme').onclick = () => changeSetting('theme', prefs.theme === 'dark' ? 'light' : 'dark')
$('#toggle').onclick = () => changeSetting('keypad', !prefs.keypad)
$$('[data-angle]').forEach((b) => (b.onclick = () => changeSetting('angle', b.dataset.angle)))
$('#format').onchange = (e) => changeSetting('format', e.target.value)
$('#digits').onchange = (e) => changeSetting('digits', Number(e.target.value))
for (const id of ['live', 'autocomplete', 'continue'])
  $('#' + id).onchange = (e) => changeSetting(id, e.target.checked)
$('#help').onclick = () => $('#shortcuts').showModal()
$('#settings').onclick = $('#precision').onclick = () => $('#preferences').showModal()
for (const data of [
  ['bondprice(5%;4%;10;2)', 'Price per 100'],
  ['ytm(5%;98;10;2)', 'Yield as a decimal'],
  ['dv01(5%;4%;10;2;1000000)', 'Position DV01'],
  ['90 km/h to m/s', 'Unit conversion'],
  ['r = 5', 'Assign a variable'],
  ['f(x) = x^2 + 1', 'Define a function'],
  ['average(2; 5; 8)', 'Multiple arguments'],
]) {
  $('#examples').append(
    referenceItem(data, () => {
      $('#shortcuts').close()
      setInput(data[0])
      input.focus()
    }),
  )
}
$$('.close').forEach((b) => (b.onclick = () => b.closest('dialog').close()))
function confirmClear(reset) {
  const modal = $('#confirm')
  $('#confirm h2').textContent = reset ? 'Reset calculator?' : 'Clear history?'
  $('#confirm p').textContent = reset
    ? 'This clears calculator history, definitions and preferences. Bond terms are kept.'
    : 'This removes all calculations from history. Saved variables and ans will stay available.'
  $('#accept').textContent = reset ? 'Reset' : 'Clear'
  $('#accept').onclick = () => {
    entries = []
    if (reset) {
      prefs = { ...defaults }
      definitions = {}
      $('#preferences').close()
      setInput('')
      applySettings()
      selectTab('functions')
    }
    renderTape()
    save()
    modal.close()
    focusEditor()
  }
  modal.showModal()
}
$('#reset').onclick = () => confirmClear(true)
$('#clear').onclick = () => confirmClear(false)
$('#export').onclick = () => {
  const link = element('a')
  const text = entries.map(({ raw, result }) => raw + '\n= ' + result).join('\n\n')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  link.download = 'speedcrunch-history.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
document.addEventListener('keydown', (e) => {
  if ($('#math').hidden || $('dialog[open]')) return
  if (e.ctrlKey || e.metaKey) {
    if (e.key.toLowerCase() === 'k') {
      e.preventDefault()
      if (mobile.matches) $('#open-library').click()
      search.focus()
      search.select()
    }
    if (e.shiftKey && e.key.toLowerCase() === 'c' && entries.length) {
      e.preventDefault()
      copy(entries.at(-1).result)
    }
  } else if (e.key === 'Escape') closeLibrary()
  else if (!e.altKey && e.key.length === 1 && e.key !== ' ' && !e.target.closest('input,select')) {
    input.focus()
  }
})
const bondView = initBonds(storageUnavailable)
selectTab(tab)
renderTape()
applySettings()
function switchWorkspace(space) {
  const bonds = space === 'bonds'
  $('#fixed').hidden = !bonds
  $('#math').hidden = bonds
  document.body.classList.toggle('bonds', bonds)
  for (const b of $$('[data-space]')) b.setAttribute('aria-pressed', b.dataset.space === space)
  if (bonds) {
    closeLibrary()
    bondView.refresh()
  } else {
    renderCatalog()
    changed(false)
    focusEditor()
  }
}
for (const b of $$('[data-space]')) b.onclick = () => switchWorkspace(b.dataset.space)
for (const [formula, title] of [
  ['bondprice(5%;4%;10;2)', 'Bond price'],
  ['ytm(5%;98;10;2)', 'Yield to maturity'],
  ['dv01(5%;4%;10;2;1000000)', 'DV01'],
  ['spread(bondYield;4%)', 'Spread vs. 4%'],
]) {
  $('#quick-examples').append(
    button(title, () => {
      setInput(formula)
      input.focus()
    }),
  )
}
switchWorkspace('bonds')
