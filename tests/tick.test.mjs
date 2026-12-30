import { readFileSync } from 'node:fs'

const CLIENT = process.argv[2] || new URL('../client.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const source = readFileSync(CLIENT, 'utf8')

let spec = null
const store = new Map()
globalThis.__fakeNow = 1700000000000
const timers = []

globalThis.window = {
  __ModuleLoader__: { load(input) { spec = input } },
  localStorage: {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)) },
  },
  setInterval: (fn) => { timers.push(fn); return timers.length },
  clearInterval: () => {},
  setTimeout: () => 0,
  clearTimeout: () => {},
  getComputedStyle: () => ({ color: 'rgb(250, 131, 50)' }),
  fetch: async () => ({ ok: true }),
  addEventListener: () => {},
  removeEventListener: () => {},
  innerWidth: 1440,
  focus: () => {},
}
globalThis.document = {
  createElement: () => ({ style: {}, remove() {} }),
  head: { appendChild() {} },
  body: { appendChild() {} },
  title: 'test',
  addEventListener: () => {},
  removeEventListener: () => {},
}
globalThis.AbortController = class { constructor() { this.signal = {} } abort() {} }

Date.now = () => globalThis.__fakeNow

const React = {
  createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
  useEffect: () => {},
  useRef: () => ({ current: null }),
  useState: (value) => [value, () => {}],
  useSyncExternalStore: (_subscribe, get) => get(),
}
const requireStub = (name) => (name === 'react' ? React : {})

store.set('dsh.water-reminder.v1', JSON.stringify({
  intervalMin: 60, cupMl: 200, dailyTargetMl: 1700, dismissSec: 20, snoozeMin: 5,
  day: '2000-01-01', cups: 0, drunkMl: 0,
  lastDrinkAt: globalThis.__fakeNow - 3600000,
  nextAt: globalThis.__fakeNow + 60000,
  dndUntil: 0, reminders: 0, enabled: true,
}))

new Function('window', 'document', source)(globalThis.window, globalThis.document)

const plugin = spec.factory(requireStub)
const registered = []
const cleanups = []
const ctx = {
  effect(fn) { cleanups.push(fn()) },
  locale: { getSnapshot: () => ({ locale: 'zh' }), register: () => {} },
  slots: {
    inject: (_name, callback) => callback(),
    register(slot, Component) { registered.push({ slot, Component }); return () => {} },
  },
}
plugin.apply(ctx)

const pill = registered.find((entry) => entry.slot.id === 'water-reminder-pill')
const layer = registered.find((entry) => entry.slot.id === 'water-reminder-layer')
const results = []
const check = (name, ok, detail) => { results.push({ name, ok, detail }) }
const state = () => JSON.parse(store.get('dsh.water-reminder.v1'))

check('pill registered', Boolean(pill))
check('layer registered', Boolean(layer))

const PillView = pill.Component
const LayerView = layer.Component
/** React.createElement is a plain stub here, so render one level by hand. */
const render = (View) => {
  const element = View()
  return element && typeof element.type === 'function' ? element.type(element.props) : element
}

const pillTree = render(PillView)
check('pill renders a button', Boolean(pillTree && pillTree.type === 'button'))
check('pill exposes aria-expanded', pillTree.props['aria-expanded'] === 'false', pillTree.props['aria-expanded'])
check('card hidden before due', render(LayerView) === null)

const first = state()
globalThis.__fakeNow = first.nextAt + 1000
timers[0]()
check('card appears when due', render(LayerView) !== null)
const due = state()
check('reminder counted once', due.reminders === first.reminders + 1, String(due.reminders))

globalThis.__fakeNow = globalThis.__fakeNow + first.dismissSec * 1000 + 500
timers[0]()
const afterDismiss = state()
check('auto-dismiss postpones the next reminder', afterDismiss.nextAt > globalThis.__fakeNow, afterDismiss.nextAt + ' vs ' + globalThis.__fakeNow)
check('card stays closed after auto-dismiss', render(LayerView) === null)
check('reminder not counted twice', afterDismiss.reminders === due.reminders, afterDismiss.reminders + ' vs ' + due.reminders)

globalThis.__fakeNow = globalThis.__fakeNow + 1000
timers[0]()
check('card still closed on the next tick', render(LayerView) === null)

const failed = results.filter((item) => !item.ok)
for (const item of results) {
  const mark = item.ok ? 'ok  ' : 'FAIL'
  console.log(mark + ' ' + item.name + (item.detail === undefined ? '' : ' -> ' + item.detail))
}
console.log('')
console.log(failed.length === 0 ? 'PASS ' + results.length + '/' + results.length : 'FAIL ' + failed.length + '/' + results.length)
process.exit(failed.length === 0 ? 0 : 1)