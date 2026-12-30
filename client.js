/**
 * Client half of the water-reminder bundle.
 *
 * A pill in the conversation header shows the distance to the next glass with a
 * progress ring; when the countdown reaches zero a non-modal card appears under
 * the header, asks the Host to raise the window, and dismisses itself after the
 * configured number of seconds. Nothing here touches another running Session:
 * the reminder is page-local UI plus `localStorage`.
 */

window.__ModuleLoader__.load({
  id: '@local/dsh-water-reminder',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState, useSyncExternalStore } = React

    const STORAGE_KEY = 'dsh.water-reminder.v1'

    /** Defaults follow the Chinese Dietary Guidelines (2022): 60 min, 200 ml, 1700 ml. */
    const DEFAULTS = {
      intervalMin: 60,
      cupMl: 200,
      dailyTargetMl: 1700,
      dismissSec: 20,
      snoozeMin: 5,
      day: '',
      cups: 0,
      drunkMl: 0,
      lastDrinkAt: 0,
      nextAt: 0,
      dndUntil: 0,
      reminders: 0,
      history: [],
      events: [],
      drinkMl: { milktea: 500, coffee: 300, tea: 300, other: 250 },
    }

    /** Focus-mode shortcuts offered on the card, in minutes. */
    const DND_CHOICES = [30, 60, 120]

    /** How many daily rows the local log keeps. */
    const HISTORY_LIMIT = 180

    /** How many special-drink events the local log keeps. */
    const EVENT_LIMIT = 1000

    /** Drinks logged beside plain water; order is the button order. */
    const DRINK_KINDS = ['milktea', 'coffee', 'tea', 'other']

    /** Default millilitres one cup of each drink contributes to the daily total. */
    const DRINK_ML_DEFAULTS = { milktea: 500, coffee: 300, tea: 300, other: 250 }

    const TEXT = {
      zh: {
        pillWaiting: '距下次喝水',
        pillDue: '该喝水了',
        pillDnd: '勿扰中',
        title: '该喝水啦',
        subtitle: (min, ml) => `已经专注了 ${min} 分钟，建议补充约 ${ml} ml 水。`,
        drank: '喝了',
        skip: '不喝',
        dnd: '勿扰',
        dndHint: '分钟',
        autoClose: (s) => `${s} 秒后自动收起`,
        today: (cups, ml, target) => `今日 ${cups} 杯 · ${ml} / ${target} ml`,
        todayShort: (cups, ml, target) => `今日 ${cups} 杯 · ${ml} / ${target} ml`,
        intakeLabel: '今日饮水',
        intakeText: (ml, target) => `${ml} / ${target} ml`,
        intakeCups: (cups) => `${cups} 杯`,
        logTitle: '饮水记录',
        logLocal: '仅存本机，不会上传',
        logEmpty: '还没有记录',
        logAvg7: '近 7 天平均',
        logHitDays: (hit, total) => `达标 ${hit}/${total} 天`,
        exportLog: '导出 JSON',
        toastExported: '已导出到下载目录',
        drinkTitle: '饮品记录',
        drinkHint: '点一次填毫升，计入今日饮水',
        drinkKinds: { milktea: '奶茶', coffee: '咖啡', tea: '茶', other: '其他' },
        drinkToday: (text) => `今日 ${text}`,
        drinkNone: '今天还没记饮品',
        drinkLogged: (label, ml) => `已记 1 杯${label}（+${ml} ml）`,
        drinkUndo: '撤销上一杯',
        drinkConfirm: '记下',
        drinkCancel: '取消',
        drinkAmount: '毫升数',
        drinkUndone: (label) => `已撤销 1 杯${label}`,
        intakeBreakdown: (water, drinks) => `水 ${water} ml · 饮品 ${drinks} ml`,
        logShowAll: '展开全部',
        logShowLess: '收起',
        toastExportFailed: '导出失败',
        panelTitle: '喝水提醒设置',
        close: '关闭',
        cancel: '取消',
        interval: '提醒间隔',
        cup: '每杯容量',
        target: '每日目标',
        dismiss: '自动收起',
        snooze: '「不喝」顺延',
        units: { min: '分钟', ml: 'ml', sec: '秒' },
        now: '现在提醒我',
        drinkNow: '记一杯',
        resetToday: '清零今天',
        resetConfirm: '再点一次清零',
        nextAt: (t) => `下次提醒 ${t}`,
        paused: (t) => `勿扰至 ${t}`,
        dueNow: '已到时间',
        off: '已暂停提醒',
        enable: '启用提醒',
        disable: '暂停提醒',
        hint: '点开设置',
        toastDrink: (t) => `记下 1 杯，下次提醒 ${t}`,
        toastSkip: (t) => `已顺延，下次提醒 ${t}`,
        toastDnd: (m) => `勿扰 ${m} 分钟，到点再提醒你`,
        toastReset: '今日记录已清零',
        toastOff: '已暂停提醒',
        toastOn: '已恢复提醒',
        endDnd: '结束勿扰',
        toastDndEnd: '已结束勿扰，按正常间隔继续',
        announce: '该喝水了。按「喝了」记一杯，按「不喝」顺延，或选择勿扰时长。',
        storageFailed: '设置未能保存',
      },
      en: {
        pillWaiting: 'Next sip',
        pillDue: 'Time to drink',
        pillDnd: 'Focus',
        title: 'Time to drink water',
        subtitle: (min, ml) => `You have been heads-down for ${min} min. About ${ml} ml would help.`,
        drank: 'Drank',
        skip: 'Not now',
        dnd: 'Focus',
        dndHint: 'min',
        autoClose: (s) => `Closes in ${s}s`,
        today: (cups, ml, target) => `Today: ${cups} cups · ${ml} / ${target} ml`,
        todayShort: (cups, ml, target) => `Today ${cups} cups · ${ml} / ${target} ml`,
        intakeLabel: 'Today',
        intakeText: (ml, target) => `${ml} / ${target} ml`,
        intakeCups: (cups) => `${cups} cups`,
        logTitle: 'Drinking log',
        logLocal: 'Local only, never uploaded',
        logEmpty: 'No entries yet',
        logAvg7: '7-day average',
        logHitDays: (hit, total) => `${hit}/${total} days met`,
        exportLog: 'Export JSON',
        toastExported: 'Saved to your downloads',
        drinkTitle: 'Other drinks',
        drinkHint: 'Pick a drink, enter ml, it counts today',
        drinkKinds: { milktea: 'Milk tea', coffee: 'Coffee', tea: 'Tea', other: 'Other' },
        drinkToday: (text) => `Today ${text}`,
        drinkNone: 'No other drinks today',
        drinkLogged: (label, ml) => `Logged 1 ${label} (+${ml} ml)`,
        drinkUndo: 'Undo last',
        drinkConfirm: 'Log it',
        drinkCancel: 'Cancel',
        drinkAmount: 'millilitres',
        drinkUndone: (label) => `Removed 1 ${label}`,
        intakeBreakdown: (water, drinks) => `Water ${water} ml · drinks ${drinks} ml`,
        logShowAll: 'Show all',
        logShowLess: 'Show less',
        toastExportFailed: 'Export failed',
        panelTitle: 'Water reminder',
        close: 'Close',
        cancel: 'Cancel',
        interval: 'Interval',
        cup: 'Cup size',
        target: 'Daily goal',
        dismiss: 'Auto close',
        snooze: 'Not now delays',
        units: { min: 'min', ml: 'ml', sec: 's' },
        now: 'Remind me now',
        drinkNow: 'Count a cup',
        resetToday: 'Reset today',
        resetConfirm: 'Tap again to reset',
        nextAt: (t) => `Next reminder ${t}`,
        paused: (t) => `Quiet until ${t}`,
        dueNow: 'Due now',
        off: 'Reminders paused',
        enable: 'Enable reminders',
        disable: 'Pause reminders',
        hint: 'Open settings',
        toastDrink: (t) => `Counted 1 cup. Next reminder ${t}`,
        toastSkip: (t) => `Postponed. Next reminder ${t}`,
        toastDnd: (m) => `Quiet for ${m} min. I will remind you after that.`,
        toastReset: 'Today has been cleared',
        toastOff: 'Reminders paused',
        toastOn: 'Reminders resumed',
        endDnd: 'End focus',
        toastDndEnd: 'Focus ended. Back to the normal interval.',
        announce: 'Time to drink water. Press Drank to log a cup, Not now to postpone, or pick a focus length.',
        storageFailed: 'Settings could not be saved',
      },
    }

    function pad2(n) {
      return n < 10 ? `0${n}` : String(n)
    }

    function dayKeyOf(date) {
      return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
    }

    function clockText(ms) {
      const d = new Date(ms)
      return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
    }

    function countdownText(ms) {
      const total = Math.max(0, Math.round(ms / 1000))
      const m = Math.floor(total / 60)
      const s = total % 60
      if (m >= 60) {
        const hh = Math.floor(m / 60)
        return `${hh}:${pad2(m % 60)}:${pad2(s)}`
      }
      return `${m}:${pad2(s)}`
    }

    function clampNumber(value, min, max, fallback) {
      const n = Number(value)
      if (!Number.isFinite(n)) return fallback
      return Math.min(max, Math.max(min, n))
    }

    function normalize(raw) {
      const today = dayKeyOf(new Date())
      const merged = { ...DEFAULTS, ...(raw && typeof raw === 'object' ? raw : {}) }
      const state = {
        intervalMin: clampNumber(merged.intervalMin, 1, 480, DEFAULTS.intervalMin),
        cupMl: clampNumber(merged.cupMl, 50, 2000, DEFAULTS.cupMl),
        dailyTargetMl: clampNumber(merged.dailyTargetMl, 200, 6000, DEFAULTS.dailyTargetMl),
        dismissSec: clampNumber(merged.dismissSec, 0, 600, DEFAULTS.dismissSec),
        snoozeMin: clampNumber(merged.snoozeMin, 1, 240, DEFAULTS.snoozeMin),
        day: typeof merged.day === 'string' ? merged.day : '',
        cups: Math.max(0, Math.round(Number(merged.cups) || 0)),
        drunkMl: Math.max(0, Math.round(Number(merged.drunkMl) || 0)),
        lastDrinkAt: Number(merged.lastDrinkAt) || 0,
        nextAt: Number(merged.nextAt) || 0,
        dndUntil: Number(merged.dndUntil) || 0,
        reminders: Math.max(0, Math.round(Number(merged.reminders) || 0)),
        history: Array.isArray(merged.history)
          ? merged.history
            .filter((item) => item && typeof item.day === 'string')
            .map((item) => ({
              day: item.day,
              cups: Math.max(0, Math.round(Number(item.cups) || 0)),
              ml: Math.max(0, Math.round(Number(item.ml) || 0)),
              target: Math.max(0, Math.round(Number(item.target) || 0)),
              reminders: Math.max(0, Math.round(Number(item.reminders) || 0)),
            }))
            .slice(-HISTORY_LIMIT)
          : [],
        events: Array.isArray(merged.events)
          ? merged.events
            .filter((item) => item && typeof item.day === 'string' && DRINK_KINDS.includes(item.kind))
            .map((item) => ({ day: item.day, at: Number(item.at) || 0, kind: item.kind, ml: Math.max(0, Math.round(Number(item.ml) || 0)) }))
            .slice(-EVENT_LIMIT)
          : [],
        drinkMl: DRINK_KINDS.reduce((acc, kind) => {
          const source = merged.drinkMl && typeof merged.drinkMl === 'object' ? merged.drinkMl[kind] : undefined
          acc[kind] = clampNumber(source, 0, 2000, DRINK_ML_DEFAULTS[kind])
          return acc
        }, {}),
        enabled: merged.enabled !== false,
      }
      const now = Date.now()
      if (state.day !== today) {
        state.day = today
        state.cups = 0
        state.drunkMl = 0
      }
      if (!state.lastDrinkAt) state.lastDrinkAt = now
      if (!state.nextAt) state.nextAt = now + state.intervalMin * 60000
      return state
    }

    /** Set when a write to localStorage is rejected, so the panel can say so. */
    let storageFailed = false

    function readPersisted() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        return raw ? JSON.parse(raw) : undefined
      } catch (error) {
        return undefined
      }
    }

    function writePersisted(state) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
        storageFailed = false
      } catch (error) {
        storageFailed = true
      }
    }

    function createStore(initial, persist) {
      let state = initial
      const listeners = new Set()
      return {
        get() {
          return state
        },
        set(patch) {
          const next = typeof patch === 'function' ? patch(state) : { ...state, ...patch }
          if (next === state) return
          state = next
          if (persist) writePersisted(state)
          for (const listener of Array.from(listeners)) listener()
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      }
    }

    const data = createStore(normalize(readPersisted()), true)
    const ui = createStore(
      { now: Date.now(), popup: false, popupAt: 0, dismissAt: 0, panel: false, notice: '', noticeAt: 0 },
      false,
    )

    /** Rect of the pill, so overlays hang under the header instead of covering it. */
    let anchor = { bottom: 96, right: 16 }

    /** The dictionary in force for this page; `apply` swaps it for the active locale. */
    let tr = TEXT.zh

    function phaseOf(state, now) {
      if (!state.enabled) return 'off'
      if (state.dndUntil > now) return 'dnd'
      if (state.nextAt <= now) return 'due'
      return 'waiting'
    }

    /**
     * Ask the Host to raise the window. `window.focus()` on its own only moves
     * focus inside the page, so the Host route does the platform work; when the
     * route is missing (browser-only, or another OS) the call simply fails quiet.
     */
    function raiseWindow() {
      try {
        window.focus()
      } catch (error) {
        /* not every shell allows a page to raise its window. */
      }
      try {
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        const timer = window.setTimeout(() => {
          try {
            if (controller) controller.abort()
          } catch (error) {
            /* already finished */
          }
        }, 5000)
        const request = window.fetch('/dsh-water-reminder/raise', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}',
          signal: controller ? controller.signal : undefined,
        })
        Promise.resolve(request)
          .catch(() => {})
          .then(() => window.clearTimeout(timer))
      } catch (error) {
        /* a page without fetch keeps the in-page card only. */
      }
      try {
        const base = document.title || ''
        if (!base.startsWith('💧 ')) {
          document.title = `💧 ${base}`
          window.setTimeout(() => {
            document.title = document.title.replace(/^💧 /, '')
          }, 8000)
        }
      } catch (error) {
        /* document access can be restricted in tests. */
      }
    }

    /** Show a short-lived confirmation line under the overlays. */
    function notify(text) {
      ui.set({ notice: text, noticeAt: Date.now() })
    }

    function openPopup(now) {
      const state = data.get()
      ui.set({
        now,
        popup: true,
        popupAt: now,
        dismissAt: state.dismissSec > 0 ? now + state.dismissSec * 1000 : 0,
      })
      data.set({ reminders: state.reminders + 1 })
      raiseWindow()
    }

    function dismissPopup() {
      ui.set({ popup: false, dismissAt: 0, notice: '', noticeAt: 0 })
    }

    /** Close the card without touching the schedule (the × control). */
    function closeCard() {
      dismissPopup()
    }

    function drink() {
      const state = data.get()
      const now = Date.now()
      const nextAt = now + state.intervalMin * 60000
      data.set({
        day: dayKeyOf(new Date(now)),
        cups: state.cups + 1,
        drunkMl: state.drunkMl + state.cupMl,
        lastDrinkAt: now,
        nextAt,
        dndUntil: 0,
      })
      dismissPopup()
      notify(tr.toastDrink(clockText(nextAt)))
    }

    function skip() {
      const state = data.get()
      const now = Date.now()
      const nextAt = now + state.snoozeMin * 60000
      data.set({ nextAt })
      dismissPopup()
      notify(tr.toastSkip(clockText(nextAt)))
    }

    function focusMode(minutes) {
      const state = data.get()
      const now = Date.now()
      const until = now + minutes * 60000
      data.set({ dndUntil: until, nextAt: Math.max(state.nextAt, until) })
      dismissPopup()
      notify(tr.toastDnd(minutes))
    }

    function tick() {
      const now = Date.now()
      let state = data.get()
      const view = ui.get()
      let popup = view.popup
      let dismissAt = view.dismissAt
      let notice = view.noticeAt > 0 && now - view.noticeAt > 4000 ? '' : view.notice
      if (popup && dismissAt > 0 && now >= dismissAt) {
        popup = false
        dismissAt = 0
        // Auto-dismiss postpones the next reminder, so the state must be
        // re-read before the phase decides whether to pop the card again.
        const nextAt = now + state.snoozeMin * 60000
        data.set({ nextAt })
        state = { ...state, nextAt }
      }
      const phase = phaseOf(state, now)
      if (!popup && phase === 'due') {
        openPopup(now)
        return
      }
      if (popup && phase !== 'due') {
        popup = false
        dismissAt = 0
      }
      // Keep today's row in the local log current. Nothing here leaves the page:
      // the log lives in localStorage and is only written to a file on export.
      const day = dayKeyOf(new Date(now))
      const stored = state.history.find((item) => item.day === day)
      if (!stored || stored.cups !== state.cups || stored.ml !== state.drunkMl || stored.target !== state.dailyTargetMl) {
        const history = [
          ...state.history.filter((item) => item.day !== day),
          { day, cups: state.cups, ml: state.drunkMl, target: state.dailyTargetMl, reminders: state.reminders },
        ]
          .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
          .slice(-HISTORY_LIMIT)
        data.set({ history })
      }
      ui.set({ now, popup, dismissAt, notice });
    }

    function useWater() {
      const state = useSyncExternalStore(data.subscribe, data.get, data.get)
      const view = useSyncExternalStore(ui.subscribe, ui.get, ui.get)
      return { state, view }
    }

    function ringColor(phase, progress) {
      if (phase === 'due') return 'var(--dsw-alias-state-warn-primary)'
      if (phase === 'dnd' || phase === 'off') return 'var(--dsw-alias-state-idle-primary)'
      return progress > 0.85 ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-state-success-primary)'
    }

    function Ring(props) {
      const size = props.size
      const stroke = props.stroke
      const radius = (size - stroke) / 2
      const circumference = 2 * Math.PI * radius
      const offset = circumference * (1 - Math.min(1, Math.max(0, props.progress)))
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: `0 0 ${size} ${size}`,
          style: { display: 'block', flex: 'none' },
          'aria-hidden': true,
        },
        h('circle', {
          cx: size / 2,
          cy: size / 2,
          r: radius,
          fill: 'none',
          stroke: 'var(--dsw-alias-border-l2)',
          strokeWidth: stroke,
        }),
        h('circle', {
          cx: size / 2,
          cy: size / 2,
          r: radius,
          fill: 'none',
          stroke: props.color,
          strokeWidth: stroke,
          strokeLinecap: 'round',
          strokeDasharray: String(circumference),
          strokeDashoffset: String(offset),
          transform: `rotate(-90 ${size / 2} ${size / 2})`,
        }),
      )
    }

    /**
     * Text colour that stays readable on the brand fill.
     *
     * The theme only exposes 14 alias tokens and none of them is an on-brand
     * foreground, so the ink is chosen from the resolved brand colour: a light
     * brand (the orange account theme) takes dark text, a dark one takes white.
     */
    let inkCache = { at: 0, value: '#ffffff' }

    function onBrandInk() {
      const now = Date.now()
      if (now - inkCache.at < 2000) return inkCache.value
      let value = '#ffffff'
      try {
        const probe = document.createElement('span')
        probe.style.color = 'var(--dsw-alias-brand-primary)'
        probe.style.position = 'absolute'
        probe.style.opacity = '0'
        probe.style.pointerEvents = 'none'
        document.body.appendChild(probe)
        const resolved = window.getComputedStyle(probe).color
        probe.remove()
        const parts = String(resolved).match(/[\d.]+/g)
        if (parts && parts.length >= 3) {
          const luminance = parts.slice(0, 3).map((raw) => {
            const channel = Number(raw) / 255
            return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4)
          }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0)
          value = luminance > 0.42 ? '#1b1b1b' : '#ffffff'
        }
      } catch (error) {
        /* keep the light ink when the probe cannot run */
      }
      inkCache = { at: now, value }
      return value
    }

    function buttonStyle(primary, extra) {
      return {
        appearance: 'none',
        border: primary ? '1px solid transparent' : '1px solid var(--dsw-alias-border-l1)',
        background: primary ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-bg-layer-2)',
        color: primary ? onBrandInk() : 'var(--dsw-alias-label-primary)',
        borderRadius: 8,
        padding: '6px 12px',
        minHeight: 32,
        fontSize: 13,
        lineHeight: '18px',
        cursor: 'pointer',
        fontFamily: 'inherit',
        ...extra,
      }
    }

    function tinyButtonStyle() {
      return {
        appearance: 'none',
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'transparent',
        color: 'var(--dsw-alias-label-secondary)',
        borderRadius: 6,
        padding: '3px 9px',
        minHeight: 24,
        fontSize: 12,
        lineHeight: '16px',
        cursor: 'pointer',
        fontFamily: 'inherit',
      }
    }

    const SR_ONLY = {
      position: 'absolute',
      width: 1,
      height: 1,
      overflow: 'hidden',
      clip: 'rect(0 0 0 0)',
      whiteSpace: 'nowrap',
    }

    function WaterPill(props) {
      const { state, view } = useWater()
      const t = props.t
      const [hover, setHover] = useState(false)
      const [focused, setFocused] = useState(false)
      const ref = useRef(null)
      useEffect(() => {
        const node = ref.current
        if (!node) return undefined
        const sync = () => {
          const rect = node.getBoundingClientRect()
          anchor = { bottom: rect.bottom, right: Math.max(16, window.innerWidth - rect.right) }
        }
        sync()
        window.addEventListener('resize', sync)
        return () => window.removeEventListener('resize', sync)
      }, [])
      const phase = phaseOf(state, view.now)
      const total = state.intervalMin * 60000
      const remaining = Math.max(0, state.nextAt - view.now)
      const progress = total > 0 ? Math.min(1, Math.max(0, 1 - remaining / total)) : 0
      let label
      if (phase === 'due') label = t.pillDue
      else if (phase === 'dnd') label = `${t.pillDnd} ${countdownText(state.dndUntil - view.now)}`
      else if (phase === 'off') label = t.off
      else label = countdownText(remaining)
      const color = ringColor(phase, progress)
      const active = hover || focused || view.panel
      let ariaLabel;
      if (phase === 'due') ariaLabel = `${t.pillDue}。${t.hint}`
      else if (phase === 'dnd') ariaLabel = `${t.pillDnd} ${countdownText(state.dndUntil - view.now)}，${t.hint}`
      else if (phase === 'off') ariaLabel = `${t.off}，${t.hint}`
      else ariaLabel = `${t.pillWaiting} ${countdownText(remaining)}，${t.hint}`
      return h(
        'button',
        {
          type: 'button',
          ref,
          'data-water-surface': 'pill',
          onClick: () => ui.set({ panel: !view.panel }),
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          onFocus: () => setFocused(true),
          onBlur: () => setFocused(false),
          title: `${t.pillWaiting} · ${t.today(state.cups, state.drunkMl, state.dailyTargetMl)}`,
          'aria-label': ariaLabel,
          'aria-haspopup': 'dialog',
          'aria-expanded': view.panel ? 'true' : 'false',
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            height: 28,
            minWidth: 82,
            padding: '0 8px 0 6px',
            borderRadius: 999,
            border: `1px solid ${active ? 'var(--dsw-alias-border-l2)' : 'var(--dsw-alias-border-l1)'}`,
            background: active ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
            color: phase === 'due' ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-label-secondary)',
            fontSize: 12,
            fontVariantNumeric: 'tabular-nums',
            cursor: 'pointer',
            fontFamily: 'inherit',
            outline: focused ? '2px solid var(--dsw-alias-brand-primary)' : 'none',
            outlineOffset: focused ? 2 : 0,
            transition: 'background 120ms ease, border-color 120ms ease',
          },
        },
        h(Ring, { size: 16, stroke: 2, progress: phase === 'dnd' ? 1 : progress, color }),
        h('span', null, label),
        h('span', { 'aria-hidden': true, style: { opacity: active ? 0.75 : 0, fontSize: 10, lineHeight: '10px' } }, '▾'),
      )
    }

    function DndChoices(props) {
      const t = props.t
      return h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
        h(
          'span',
          { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', marginRight: 2 } },
          t.dnd,
        ),
        h(
          'div',
          {
            style: {
              display: 'inline-flex',
              border: '1px solid var(--dsw-alias-border-l1)',
              borderRadius: 8,
              overflow: 'hidden',
            },
          },
          DND_CHOICES.map((minutes, index) =>
            h(
              'button',
              {
                key: minutes,
                type: 'button',
                onClick: () => focusMode(minutes),
                style: {
                  appearance: 'none',
                  border: 'none',
                  borderLeft: index === 0 ? 'none' : '1px solid var(--dsw-alias-border-l1)',
                  background: 'transparent',
                  color: 'var(--dsw-alias-label-secondary)',
                  padding: '0 10px',
                  minHeight: 28,
                  fontSize: 12,
                  lineHeight: '28px',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontVariantNumeric: 'tabular-nums',
                },
                'aria-label': `${t.dnd} ${minutes} ${t.dndHint}`,
              },
              `${minutes}`,
            ),
          ),
        ),
      )
    }

    function ReminderCard(props) {
      const { state, view } = useWater()
      const t = props.t
      const remainingSec = view.dismissAt > 0 ? Math.max(0, Math.ceil((view.dismissAt - view.now) / 1000)) : 0
      const totalSec = state.dismissSec > 0 ? state.dismissSec : 1
      const closePct = view.dismissAt > 0 ? Math.max(0, Math.min(1, remainingSec / totalSec)) : 0
      const focusMinutes = Math.max(1, Math.min(state.intervalMin, Math.round((view.now - state.lastDrinkAt) / 60000)))
      const goalPct = state.dailyTargetMl > 0 ? Math.min(1, state.drunkMl / state.dailyTargetMl) : 0
      return h(
        'div',
        {
          role: 'dialog',
          'aria-modal': 'false',
          'aria-labelledby': 'water-reminder-title',
          'data-water-surface': 'card',
          style: {
            width: 340,
            maxWidth: 'calc(100vw - 32px)',
            borderRadius: 14,
            border: '1px solid var(--dsw-alias-border-l2)',
            background: 'var(--dsw-alias-bg-overlay)',
            boxShadow: '0 18px 48px rgba(0, 0, 0, 0.22)',
            overflow: 'hidden',
            color: 'var(--dsw-alias-label-primary)',
            pointerEvents: 'auto',
          },
        },
        view.dismissAt > 0
          ? h('div', {
              'aria-hidden': true,
              style: { height: 2, background: 'var(--dsw-alias-border-l1)' },
            }, h('div', {
              style: {
                width: `${Math.round(closePct * 100)}%`,
                height: '100%',
                background: 'var(--dsw-alias-brand-primary)',
                transition: 'width 1s linear',
              },
            }))
          : null,
        h('div', { style: { padding: '12px 16px 12px' } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } },
            h('div', { style: { fontSize: 22, lineHeight: '26px' }, 'aria-hidden': true }, '💧'),
            h('div', { style: { flex: 1, minWidth: 0 } },
              h('div', { id: 'water-reminder-title', style: { fontSize: 14, fontWeight: 600 } }, t.title),
              h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', marginTop: 2 } }, t.subtitle(focusMinutes, state.cupMl)),
            ),
          ),
          h('div', { style: { margin: '10px 0 4px' } },
            h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--dsw-alias-label-secondary)', marginBottom: 4 } },
              h('span', null, t.todayShort(state.cups, state.drunkMl, state.dailyTargetMl)),
              h('span', null, `${Math.round(goalPct * 100)}%`),
            ),
            h('div', { style: { height: 4, borderRadius: 999, background: 'var(--dsw-alias-border-l1)', overflow: 'hidden' } },
              h('div', { style: { width: `${Math.round(goalPct * 100)}%`, height: '100%', background: 'var(--dsw-alias-state-success-primary)' } }),
            ),
          ),
          h('div', { style: { display: 'flex', gap: 8, marginTop: 12 } },
            h('button', { type: 'button', onClick: drink, style: buttonStyle(true, { flex: '1 1 auto' }) }, t.drank),
            h('button', { type: 'button', onClick: skip, style: buttonStyle(false, { flex: '0 0 auto' }) }, t.skip),
          ),
          h('div', { style: { marginTop: 8 } }, h(DndChoices, { t })),
          h('div', {
            style: {
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 10,
              fontSize: 12,
              color: 'var(--dsw-alias-label-secondary)',
            },
          },
            h('span', { 'aria-hidden': true }, view.dismissAt > 0 ? t.autoClose(remainingSec) : ''),
            h('button', {
              type: 'button',
              onClick: closeCard,
              style: { ...tinyButtonStyle(), border: 'none', background: 'transparent', padding: '2px 4px' },
            }, t.close),
          ),
        ),
      )
    }

    /**
     * One numeric rule: the value is a text field, so a number can be typed
     * directly instead of clicking the steppers. Enter or blur commits it,
     * Escape abandons the edit, and every path clamps to [min, max].
     */
    function Stepper(props) {
      const { label, value, unit, step, min, max, onCommit } = props
      const [draft, setDraft] = useState(null)
      const [focused, setFocused] = useState(false)
      const commit = () => {
        if (draft === null) return
        setDraft(null)
        const parsed = Number(draft)
        if (!Number.isFinite(parsed)) return
        const next = clampNumber(parsed, min, max, value)
        if (next !== value) onCommit(next)
      }
      const bump = (delta) => {
        const next = clampNumber(value + delta, min, max, value)
        if (next !== value) onCommit(next)
      }
      return h(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '5px 0',
            borderBottom: '1px solid var(--dsw-alias-border-l1)',
          },
        },
        h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, label),
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 6 } },
          h('input', {
            type: 'number',
            inputMode: 'numeric',
            'data-water-number': '',
            min,
            max,
            step,
            value: draft === null ? String(value) : draft,
            onChange: (event) => setDraft(event.target.value),
            onFocus: () => setFocused(true),
            onBlur: () => {
              setFocused(false)
              commit()
            },
            onKeyDown: (event) => {
              if (event.key === 'Enter') {
                commit()
                event.currentTarget.blur()
              } else if (event.key === 'Escape') {
                setDraft(null)
              }
            },
            'aria-label': label,
            style: {
              width: 58,
              textAlign: 'right',
              padding: '3px 6px',
              borderRadius: 6,
              border: `1px solid ${focused ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l1)'}`,
              background: 'var(--dsw-alias-bg-layer-2)',
              color: 'var(--dsw-alias-label-primary)',
              outline: 'none',
              boxShadow: focused ? '0 0 0 2px color-mix(in oklab, var(--dsw-alias-brand-primary) 28%, transparent)' : 'none',
              fontSize: 13,
              fontVariantNumeric: 'tabular-nums',
              fontFamily: 'inherit',
              WebkitAppearance: 'none',
              MozAppearance: 'textfield',
            },
          }),
          h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', minWidth: 24 } }, unit),
          h('button', { type: 'button', style: { ...tinyButtonStyle(), minWidth: 28, minHeight: 28 }, onClick: () => bump(-step), 'aria-label': `${label} -` }, '−'),
          h('button', { type: 'button', style: { ...tinyButtonStyle(), minWidth: 28, minHeight: 28 }, onClick: () => bump(step), 'aria-label': `${label} +` }, '+'),
        ),
      )
    }

    function IntakeBar(props) {
      const state = props.state
      const t = props.t
      const target = state.dailyTargetMl > 0 ? state.dailyTargetMl : 1
      const drinksMl = drinksMlOf(state)
      const waterMl = Math.max(0, state.drunkMl - drinksMl)
      const ratio = state.drunkMl / target
      const percent = Math.min(100, Math.round(ratio * 100))
      const over = ratio >= 1
      const fill = over
        ? 'linear-gradient(90deg, #5fd39a 0%, #2fae76 100%)'
        : 'linear-gradient(90deg, #7cc9ff 0%, #3f97ee 55%, #1f74d4 100%)'
      return h(
        'div',
        { style: { margin: '2px 0 10px' } },
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 5 } },
          h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t.intakeLabel + ' · ' + t.intakeCups(state.cups)),
          h(
            'span',
            { style: { fontSize: 12, fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-primary)' } },
            t.intakeText(state.drunkMl, state.dailyTargetMl),
            h('span', { style: { marginLeft: 6, color: 'var(--dsw-alias-label-secondary)' } }, percent + '%'),
          ),
        ),
        h(
          'div',
          {
            role: 'progressbar',
            'aria-label': t.intakeLabel,
            'aria-valuemin': 0,
            'aria-valuemax': state.dailyTargetMl,
            'aria-valuenow': state.drunkMl,
            'aria-valuetext': percent + '%',
            style: {
              position: 'relative',
              height: 10,
              borderRadius: 999,
              background: 'var(--dsw-alias-bg-layer-2)',
              boxShadow: 'inset 0 0 0 1px var(--dsw-alias-border-l1)',
              overflow: 'hidden',
            },
          },
          h('div', {
            style: {
              width: percent + '%',
              height: '100%',
              borderRadius: 999,
              background: fill,
              boxShadow: '0 0 8px rgba(63, 151, 238, 0.5)',
              transition: 'width 320ms ease, background 200ms ease',
            },
          }),
        ),
        drinksMl > 0
          ? h('div', { style: { fontSize: 10, color: 'var(--dsw-alias-label-secondary)', marginTop: 4 } }, t.intakeBreakdown(waterMl, drinksMl))
          : null,
      )
    }

    /** Drinks logged today, oldest first. */
    function todayDrinks(state) {
      const day = dayKeyOf(new Date())
      return state.events.filter((event) => event.day === day)
    }

    /** Millilitres today's special drinks contributed to the total. */
    function drinksMlOf(state) {
      return todayDrinks(state).reduce((sum, event) => sum + (Number(event.ml) || 0), 0)
    }

    /**
     * Log one special drink with the millilitres the user entered.
     * The amount is remembered per kind, so the next entry starts from it.
     */
    function addDrink(kind, amount) {
      const now = Date.now()
      const day = dayKeyOf(new Date(now))
      const state = data.get()
      const fallback = clampNumber(state.drinkMl[kind], 0, 2000, DRINK_ML_DEFAULTS[kind])
      const ml = clampNumber(amount, 0, 2000, fallback)
      const events = [...state.events, { day, at: now, kind, ml }].slice(-EVENT_LIMIT)
      data.set({
        events,
        drunkMl: state.drunkMl + ml,
        drinkMl: { ...state.drinkMl, [kind]: ml },
      })
      notify(tr.drinkLogged(tr.drinkKinds[kind], ml))
    }

    /** Take back the most recent drink logged today. */
    function undoDrink() {
      const state = data.get()
      const list = todayDrinks(state)
      if (list.length === 0) return
      const last = list[list.length - 1]
      data.set({
        events: state.events.filter((event) => event !== last),
        drunkMl: Math.max(0, state.drunkMl - (Number(last.ml) || 0)),
      })
      notify(tr.drinkUndone(tr.drinkKinds[last.kind]))
    }

    function DrinkBlock(props) {
      const state = props.state
      const t = props.t
      const [pending, setPending] = useState(null)
      const [amount, setAmount] = useState('')
      const amountRef = useRef(null)
      useEffect(() => {
        if (pending && amountRef.current) amountRef.current.focus()
      }, [pending])
      const counts = drinkCountsOf(state, dayKeyOf(new Date()))
      const summary = DRINK_KINDS
        .filter((kind) => counts[kind])
        .map((kind) => `${t.drinkKinds[kind]} ${counts[kind]}`)
        .join(' · ')
      const openDrink = (kind) => {
        setPending(kind)
        setAmount(String(clampNumber(state.drinkMl[kind], 0, 2000, DRINK_ML_DEFAULTS[kind])))
      }
      const commitDrink = () => {
        if (!pending) return
        const parsed = Number(amount)
        addDrink(pending, Number.isFinite(parsed) ? parsed : DRINK_ML_DEFAULTS[pending])
        setPending(null)
        setAmount('')
      }
      return h(
        'div',
        { style: { marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--dsw-alias-border-l1)' } },
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 6 } },
          h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t.drinkTitle),
          h('span', { style: { fontSize: 10, color: 'var(--dsw-alias-label-secondary)', textAlign: 'right' } }, t.drinkHint),
        ),
        h(
          'div',
          { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
          DRINK_KINDS.map((kind) =>
            h(
              'button',
              {
                key: kind,
                type: 'button',
                style: pending === kind ? { ...tinyButtonStyle(), borderColor: 'var(--dsw-alias-brand-primary)' } : tinyButtonStyle(),
                onClick: () => (pending === kind ? setPending(null) : openDrink(kind)),
                'aria-expanded': pending === kind ? 'true' : 'false',
                title: `${t.drinkKinds[kind]} · ${t.drinkAmount}`,
              },
              t.drinkKinds[kind],
            ),
          ),
        ),
        pending
          ? h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' } },
            h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, t.drinkKinds[pending]),
            h('input', {
              ref: amountRef,
              type: 'number',
              inputMode: 'numeric',
              'data-water-number': '',
              min: 0,
              max: 2000,
              step: 50,
              value: amount,
              onChange: (event) => setAmount(event.target.value),
              onKeyDown: (event) => {
                if (event.key === 'Enter') commitDrink()
                else if (event.key === 'Escape') setPending(null)
              },
              'aria-label': `${t.drinkKinds[pending]} · ${t.drinkAmount}`,
              style: {
                width: 64,
                textAlign: 'right',
                padding: '3px 6px',
                borderRadius: 6,
                border: '1px solid var(--dsw-alias-brand-primary)',
                background: 'var(--dsw-alias-bg-layer-2)',
                color: 'var(--dsw-alias-label-primary)',
                fontSize: 12,
                fontVariantNumeric: 'tabular-nums',
                fontFamily: 'inherit',
                WebkitAppearance: 'none',
                MozAppearance: 'textfield',
              },
            }),
            h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, t.units.ml),
            h('button', { type: 'button', style: { ...buttonStyle(true), padding: '3px 10px', minHeight: 26, fontSize: 12 }, onClick: commitDrink }, t.drinkConfirm),
            h('button', { type: 'button', style: tinyButtonStyle(), onClick: () => setPending(null) }, t.drinkCancel),
          )
          : null,
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 6 } },
          h(
            'span',
            { style: { fontSize: 10, color: 'var(--dsw-alias-label-secondary)' } },
            summary ? t.drinkToday(summary) : t.drinkNone,
          ),
          summary
            ? h('button', { type: 'button', style: tinyButtonStyle(), onClick: undoDrink }, t.drinkUndo)
            : null,
        ),
      )
    }
    /**
     * Write the local log to a file the user picks up themselves.
     * The plugin never sends this anywhere: the only copy is localStorage, and this
     * turns it into a download the browser saves on this machine.
     */
    function exportLog(state) {
      try {
        const payload = {
          app: 'dsh-water-reminder',
          exportedAt: new Date().toISOString(),
          storage: 'local only; the plugin never uploads this',
          days: state.history,
        }
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `water-reminder-${dayKeyOf(new Date())}.json`
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        notify(tr.toastExported)
      } catch (error) {
        notify(tr.toastExportFailed)
      }
    }

    /** Count the special drinks logged on one day, keyed by kind. */
    function drinkCountsOf(state, day) {
      const counts = {}
      for (const event of state.events) {
        if (event.day !== day) continue
        counts[event.kind] = (counts[event.kind] || 0) + 1
      }
      return counts
    }

    function LogBlock(props) {
      const state = props.state
      const t = props.t
      const [showAll, setShowAll] = useState(false)
      const visible = showAll ? state.history : state.history.slice(-5)
      const rows = visible.slice().reverse()
      const recent = state.history.slice(-7)
      const average = recent.length > 0 ? Math.round(recent.reduce((sum, item) => sum + item.ml, 0) / recent.length) : 0
      const hit = recent.filter((item) => item.target > 0 && item.ml >= item.target).length
      return h(
        'div',
        { style: { marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--dsw-alias-border-l1)' } },
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 } },
          h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t.logTitle),
          h('span', { style: { fontSize: 10, color: 'var(--dsw-alias-label-secondary)' } }, t.logLocal),
        ),
        rows.length === 0
          ? h('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, t.logEmpty)
          : rows.map((row) => {
            const pct = row.target > 0 ? Math.min(100, Math.round((row.ml / row.target) * 100)) : 0
            const counts = drinkCountsOf(state, row.day)
            const drinkText = DRINK_KINDS
              .filter((kind) => counts[kind])
              .map((kind) => t.drinkKinds[kind] + ' ' + counts[kind])
              .join(' · ')
            return h(
              'div',
              { key: row.day, style: { display: 'flex', alignItems: 'center', gap: 8, padding: '2px 0' } },
              h('span', { style: { fontSize: 11, fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-secondary)', minWidth: 40 } }, row.day.slice(5)),
              h(
                'div',
                { style: { flex: 1, height: 6, borderRadius: 999, background: 'var(--dsw-alias-bg-layer-2)', overflow: 'hidden' } },
                h('div', {
                  style: {
                    width: pct + '%',
                    height: '100%',
                    borderRadius: 999,
                    background: pct >= 100
                      ? 'linear-gradient(90deg, #5fd39a 0%, #2fae76 100%)'
                      : 'linear-gradient(90deg, #7cc9ff 0%, #2f86e8 100%)',
                  },
                }),
              ),
              h(
                'div',
                { style: { minWidth: 56, textAlign: 'right' } },
                h('div', { style: { fontSize: 11, fontVariantNumeric: 'tabular-nums' } }, row.ml + ' ml'),
                drinkText
                  ? h('div', { style: { fontSize: 9, color: 'var(--dsw-alias-label-secondary)' } }, drinkText)
                  : null,
              ),
            )
          }),
        h(
          'div',
          { style: { fontSize: 10, color: 'var(--dsw-alias-label-secondary)', marginTop: 8 } },
          `${t.logAvg7} ${average} ml · ${t.logHitDays(hit, recent.length)}`,
        ),
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 6 } },
          h('button', { type: 'button', style: tinyButtonStyle(), onClick: () => setShowAll((value) => !value) }, showAll ? t.logShowLess : t.logShowAll),
          h('button', { type: 'button', style: tinyButtonStyle(), onClick: () => exportLog(state) }, t.exportLog),
        ),
      )
    }
    function SettingsPanel(props) {
      const { state, view } = useWater()
      const t = props.t
      const [confirmReset, setConfirmReset] = useState(false)
      useEffect(() => {
        if (!confirmReset) return undefined
        const timer = window.setTimeout(() => setConfirmReset(false), 4000)
        return () => window.clearTimeout(timer)
      }, [confirmReset])
      const phase = phaseOf(state, view.now)
      const setIntervalTo = (next) => {
        const now = Date.now()
        const candidate = state.lastDrinkAt + next * 60000
        data.set({ intervalMin: next, nextAt: candidate > now ? candidate : now + next * 60000 })
      }
      return h(
        'div',
        {
          role: 'dialog',
          'aria-label': t.panelTitle,
          'data-water-surface': 'panel',
          style: {
            width: 320,
            maxWidth: 'calc(100vw - 32px)',
            borderRadius: 14,
            border: '1px solid var(--dsw-alias-border-l2)',
            background: 'var(--dsw-alias-bg-overlay)',
            boxShadow: '0 18px 48px rgba(0, 0, 0, 0.22)',
            padding: '12px 14px',
            color: 'var(--dsw-alias-label-primary)',
            pointerEvents: 'auto',
          },
        },
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 } },
          h('div', { style: { fontSize: 13, fontWeight: 600 } }, t.panelTitle),
          h('button', { type: 'button', onClick: () => ui.set({ panel: false }), style: tinyButtonStyle() }, t.close),
        ),
        h(
          'div',
          { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', marginBottom: 8 } },
          phase === 'due' ? t.dueNow : phase === 'dnd' ? t.paused(clockText(state.dndUntil)) : phase === 'off' ? t.off : t.nextAt(clockText(state.nextAt)),
        ),
        h(IntakeBar, { state, t }),
        h(Stepper, { label: t.interval, value: state.intervalMin, unit: t.units.min, step: 5, min: 5, max: 240, onCommit: setIntervalTo }),
        h(Stepper, { label: t.cup, value: state.cupMl, unit: t.units.ml, step: 50, min: 50, max: 1000, onCommit: (next) => data.set({ cupMl: next }) }),
        h(Stepper, { label: t.target, value: state.dailyTargetMl, unit: t.units.ml, step: 100, min: 500, max: 5000, onCommit: (next) => data.set({ dailyTargetMl: next }) }),
        h(Stepper, { label: t.dismiss, value: state.dismissSec, unit: t.units.sec, step: 5, min: 0, max: 120, onCommit: (next) => data.set({ dismissSec: next }) }),
        h(Stepper, { label: t.snooze, value: state.snoozeMin, unit: t.units.min, step: 5, min: 5, max: 120, onCommit: (next) => data.set({ snoozeMin: next }) }),
        h(
          'div',
          { style: { display: 'flex', gap: 8, marginTop: 12 } },
          h('button', {
            type: 'button',
            style: buttonStyle(true, { flex: '1 1 auto' }),
            onClick: () => {
              // Focus mode has to end here too, or "remind me now" could never fire.
              data.set({ nextAt: Date.now() - 1, dndUntil: 0 })
              ui.set({ panel: false })
            },
          }, phase === 'dnd' ? t.endDnd : t.now),
          h('button', {
            type: 'button',
            style: buttonStyle(false, { flex: '0 0 auto' }),
            onClick: () => {
              drink()
              ui.set({ panel: false })
            },
          }, t.drinkNow),
        ),
        h(
          'div',
          { style: { marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 } },
          h(
            'div',
            { style: { display: 'flex', gap: 6 } },
            h(
              'button',
              {
                type: 'button',
                style: tinyButtonStyle(),
                onClick: () => {
                  const enabled = !state.enabled
                  data.set({
                    enabled,
                    nextAt: enabled ? Date.now() + state.intervalMin * 60000 : state.nextAt,
                  })
                  notify(enabled ? t.toastOn : t.toastOff)
                },
              },
              state.enabled ? t.disable : t.enable,
            ),
            h(
              'button',
              {
                type: 'button',
                style: confirmReset ? { ...tinyButtonStyle(), borderColor: 'var(--dsw-alias-state-warn-primary)', color: 'var(--dsw-alias-state-warn-primary)' } : tinyButtonStyle(),
                onClick: () => {
                  if (!confirmReset) {
                    setConfirmReset(true)
                    return
                  }
                  setConfirmReset(false)
                  data.set({ cups: 0, drunkMl: 0 })
                  notify(t.toastReset)
                },
              },
              confirmReset ? t.resetConfirm : t.resetToday,
            ),
          ),
        ),
        h(LogBlock, { state, t }),
        h(DrinkBlock, { state, t }),
        storageFailed
          ? h('div', { style: { marginTop: 8, fontSize: 11, color: 'var(--dsw-alias-state-warn-primary)' } }, t.storageFailed)
          : null,
      )
    }

    function Layer(props) {
      const { view } = useWater()
      const t = props.t
      useEffect(() => {
        if (!view.panel) return undefined
        const onKey = (event) => {
          if (event.key === 'Escape') ui.set({ panel: false })
        }
        const onPointerDown = (event) => {
          const node = event.target
          if (node && typeof node.closest === 'function' && node.closest('[data-water-surface]')) return
          ui.set({ panel: false })
        }
        window.addEventListener('keydown', onKey)
        window.addEventListener('pointerdown', onPointerDown, true)
        return () => {
          window.removeEventListener('keydown', onKey)
          window.removeEventListener('pointerdown', onPointerDown, true)
        }
      }, [view.panel])
      if (!view.popup && !view.panel && !view.notice) return null
      return h(
        'div',
        {
          style: {
            position: 'fixed',
            top: Math.round(anchor.bottom) + 8,
            right: Math.round(anchor.right),
            zIndex: 200,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            alignItems: 'flex-end',
            pointerEvents: 'none',
          },
        },
        h('div', { 'aria-live': 'polite', style: SR_ONLY }, view.popup ? t.announce : ''),
        view.popup ? h(ReminderCard, { t }) : null,
        view.panel ? h(SettingsPanel, { t }) : null,
        view.notice
          ? h('div', {
              role: 'status',
              'data-water-surface': 'notice',
              style: {
                pointerEvents: 'auto',
                borderRadius: 10,
                border: '1px solid var(--dsw-alias-border-l2)',
                background: 'var(--dsw-alias-bg-overlay)',
                boxShadow: '0 10px 28px rgba(0, 0, 0, 0.18)',
                color: 'var(--dsw-alias-label-primary)',
                fontSize: 12,
                padding: '6px 10px',
                maxWidth: 320,
              },
            }, view.notice)
          : null,
      )
    }

    /** Locale dictionaries carry plain strings only; the wording lives in TEXT. */
    function flatDictionary(dict) {
      const flat = {}
      for (const key of Object.keys(dict)) {
        const value = dict[key]
        if (typeof value === 'string') flat[key] = value
      }
      return flat
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        let localeId = 'zh'
        try {
          localeId = String(ctx.locale.getSnapshot().locale || 'zh')
        } catch (error) {
          /* the locale service answers late on a cold page; Chinese is the default. */
        }
        tr = localeId.toLowerCase().startsWith('zh') ? TEXT.zh : TEXT.en
        try {
          ctx.locale.register('water-reminder', 'zh', flatDictionary(TEXT.zh))
          ctx.locale.register('water-reminder', 'en', flatDictionary(TEXT.en))
        } catch (error) {
          /* an already-registered namespace is not an error for this module. */
        }
        const tr0 = tr
        const PillView = () => h(WaterPill, { t: tr0 })
        const LayerView = () => h(Layer, { t: tr0 })
        ctx.effect(() => {
          // Hide the native number spinners; they overlap the value at this size.
          const style = document.createElement('style')
          style.textContent = [
            '[data-water-number]::-webkit-inner-spin-button,',
            '[data-water-number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}',
            '[data-water-number]{-moz-appearance:textfield}',
          ].join('')
          const host = document.head || document.body
          if (!host || typeof host.appendChild !== 'function') return undefined
          host.appendChild(style)
          return () => style.remove()
        })
        ctx.effect(() => {
          const timer = window.setInterval(tick, 1000)
          tick()
          return () => window.clearInterval(timer)
        })
        ctx.effect(() => {
          const disposePill = ctx.slots.inject('conversation.session.header.utilities', () =>
            ctx.slots.register(
              { name: 'conversation.session.header.utilities', id: 'water-reminder-pill', order: 20 },
              PillView,
            ),
          )
          const disposeLayer = ctx.slots.inject('shell.overlay', () =>
            ctx.slots.register({ name: 'shell.overlay', id: 'water-reminder-layer', order: 900 }, LayerView),
          )
          return () => {
            disposePill()
            disposeLayer()
          }
        })
      },
    }
  },
})
