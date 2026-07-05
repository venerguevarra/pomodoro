import { useEffect, useRef, useState } from 'react'
import { Button, Group, Paper, SegmentedControl, Text } from '@mantine/core'
import './App.css'

const isDevelopment = import.meta.env.DEV

const modes = {
  focus: { label: 'Focus', seconds: isDevelopment ? 5 : 25 * 60, theme: 'focus' },
  short: { label: 'Short break', seconds: isDevelopment ? 2 : 5 * 60, theme: 'short' },
  long: { label: 'Long break', seconds: isDevelopment ? 3 : 15 * 60, theme: 'long' },
}

const focusSessionsByDayStorageKey = 'pomodoro.focusSessionsByDay'
const legacyFocusSessionsStorageKey = 'pomodoro.completedFocusSessions'

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function getRelativeDate(dayOffset) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + dayOffset)

  return date
}

function getStoredFocusSessionsByDay() {
  const storedValue = window.localStorage.getItem(focusSessionsByDayStorageKey)

  if (storedValue) {
    try {
      const parsedValue = JSON.parse(storedValue)

      if (parsedValue && typeof parsedValue === 'object' && !Array.isArray(parsedValue)) {
        return parsedValue
      }
    } catch {
      return {}
    }
  }

  const legacyStoredValue = window.localStorage.getItem(legacyFocusSessionsStorageKey)
  const legacyStoredCount = Number.parseInt(legacyStoredValue ?? '', 10)

  return Number.isNaN(legacyStoredCount) ? {} : { [getLocalDateKey()]: legacyStoredCount }
}

function formatDisplayDate(date = new Date()) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function formatDisplayTime(date = new Date()) {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function formatTrendDay(date) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
  }).format(date)
}

function App() {
  const [mode, setMode] = useState('focus')
  const [secondsLeft, setSecondsLeft] = useState(modes.focus.seconds)
  const [isRunning, setIsRunning] = useState(false)
  const [isTimerComplete, setIsTimerComplete] = useState(false)
  const [focusSessionsByDay, setFocusSessionsByDay] = useState(getStoredFocusSessionsByDay)
  const [isModeTransitioning, setIsModeTransitioning] = useState(false)
  const [isHistoryVisible, setIsHistoryVisible] = useState(false)
  const [currentDateTime, setCurrentDateTime] = useState(() => new Date())
  const activeFocusRunIdRef = useRef(null)
  const loggedFocusRunIdRef = useRef(null)

  const todayKey = getLocalDateKey()
  const currentDateLabel = formatDisplayDate(currentDateTime)
  const currentTimeLabel = formatDisplayTime(currentDateTime)
  const completedFocusSessionsToday = focusSessionsByDay[todayKey] ?? 0
  const totalCompletedFocusSessions = Object.values(focusSessionsByDay).reduce(
    (total, count) => total + count,
    0,
  )
  const recentFocusTrend = Array.from({ length: 7 }, (_, index) => {
    const date = getRelativeDate(index - 6)
    const dateKey = getLocalDateKey(date)

    return {
      count: focusSessionsByDay[dateKey] ?? 0,
      dateKey,
      label: formatTrendDay(date),
    }
  })
  const maxRecentFocusCount = Math.max(1, ...recentFocusTrend.map(({ count }) => count))
  const recentFocusAverage =
    recentFocusTrend.reduce((total, { count }) => total + count, 0) / recentFocusTrend.length
  const totalSeconds = modes[mode].seconds

  useEffect(() => {
    window.localStorage.setItem(focusSessionsByDayStorageKey, JSON.stringify(focusSessionsByDay))
  }, [focusSessionsByDay])

  useEffect(() => {
    if (isRunning && mode === 'focus' && secondsLeft > 0 && !activeFocusRunIdRef.current) {
      activeFocusRunIdRef.current = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`
    }

    if (!isRunning && secondsLeft > 0) {
      activeFocusRunIdRef.current = null
    }
  }, [isRunning, mode, secondsLeft])

  useEffect(() => {
    const clock = window.setInterval(() => setCurrentDateTime(new Date()), 1000)
    return () => window.clearInterval(clock)
  }, [])

  useEffect(() => {
    if (!isRunning) {
      return undefined
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((currentSeconds) => {
        if (currentSeconds > 1) {
          return currentSeconds - 1
        }

        window.clearInterval(timer)
        setIsRunning(false)
        setIsTimerComplete(true)

        return 0
      })
    }, 1000)

    return () => window.clearInterval(timer)
  }, [isRunning, mode])

  useEffect(() => {
    if (isRunning || mode !== 'focus' || secondsLeft !== 0) {
      return
    }

    const completedRunId = activeFocusRunIdRef.current

    if (!completedRunId || loggedFocusRunIdRef.current === completedRunId) {
      return
    }

    loggedFocusRunIdRef.current = completedRunId

    const completedAt = new Date()
    const completedDateKey = getLocalDateKey(completedAt)

    setFocusSessionsByDay((sessionsByDay) => ({
      ...sessionsByDay,
      [completedDateKey]: (sessionsByDay[completedDateKey] ?? 0) + 1,
    }))
    activeFocusRunIdRef.current = null
  }, [isRunning, mode, secondsLeft])

  useEffect(() => {
    if (!isModeTransitioning) {
      return undefined
    }

    const transitionTimer = window.setTimeout(() => setIsModeTransitioning(false), 220)
    return () => window.clearTimeout(transitionTimer)
  }, [isModeTransitioning])

  function selectMode(nextMode) {
    if (nextMode === mode) {
      return
    }

    setIsModeTransitioning(true)
    setMode(nextMode)
    setSecondsLeft(modes[nextMode].seconds)
    setIsRunning(false)
    setIsTimerComplete(false)
  }

  function resetTimer() {
    setSecondsLeft(totalSeconds)
    setIsRunning(false)
    setIsTimerComplete(false)
  }

  return (
    <main
      className={`pomodoro-page ${modes[mode].theme}-mode ${
        isHistoryVisible ? 'history-open' : ''
      } ${isTimerComplete ? 'timer-complete' : ''}`}
    >
      {!isHistoryVisible ? (
        <Paper className="timer" component="section" aria-labelledby="timer-heading">
          <div className="day-summary">
            <Text className="session-count">{completedFocusSessionsToday} focus sessions today</Text>
          </div>
          <SegmentedControl
            aria-label="Timer mode"
            className="mode-tabs"
            data={Object.entries(modes).map(([modeKey, modeConfig]) => ({
              label: modeConfig.label,
              value: modeKey,
            }))}
            onChange={selectMode}
            value={mode}
          />

          <div className={`timer-display ${isModeTransitioning ? 'is-transitioning' : ''}`}>
            <Text className="current-mode">{modes[mode].label}</Text>
            <h1 id="timer-heading">{formatTime(secondsLeft)}</h1>
          </div>

          <Group className="actions" justify="center">
            <Button
              className="primary-action"
              onClick={() => {
                setIsTimerComplete(false)
                setIsRunning((running) => !running)
              }}
              size="lg"
              variant="filled"
            >
              {isRunning ? 'Pause' : 'Start'}
            </Button>
            <Button
              className="secondary-action"
              onClick={resetTimer}
              size="lg"
              variant="outline"
            >
              Reset
            </Button>
            <Button
              className="secondary-action"
              onClick={() => setIsHistoryVisible(true)}
              size="lg"
              variant="outline"
            >
              Show history
            </Button>
          </Group>
        </Paper>
      ) : (
        <Paper className="focus-history" component="section" aria-labelledby="history-heading">
          <Group className="history-header" justify="space-between">
            <Text id="history-heading" className="history-title">
              Focus history
            </Text>
            <Button
              className="secondary-action history-back"
              onClick={() => setIsHistoryVisible(false)}
              size="sm"
              variant="outline"
            >
              Back to timer
            </Button>
          </Group>

          <div className="history-stats" aria-label="Focus summary">
            <div className="history-stat">
              <Text
                className={`stat-value ${
                  completedFocusSessionsToday > 0 ? 'has-focus' : 'no-focus'
                }`}
              >
                {completedFocusSessionsToday}
              </Text>
              <Text className="stat-label">Today</Text>
            </div>
            <div className="history-stat">
              <Text className={`stat-value ${recentFocusAverage > 0 ? 'has-focus' : 'no-focus'}`}>
                {recentFocusAverage.toFixed(1)}
              </Text>
              <Text className="stat-label">7-day avg</Text>
            </div>
            <div className="history-stat">
              <Text
                className={`stat-value ${
                  totalCompletedFocusSessions > 0 ? 'has-focus' : 'no-focus'
                }`}
              >
                {totalCompletedFocusSessions}
              </Text>
              <Text className="stat-label">Total</Text>
            </div>
          </div>

          <div className="trend-chart" aria-label="Last 7 days of focus sessions">
            {recentFocusTrend.map(({ count, dateKey, label }) => (
              <div className="trend-day" key={dateKey} title={`${dateKey}: ${count} sessions`}>
                <div className={`trend-track ${count > 0 ? 'has-focus' : 'no-focus'}`}>
                  <div
                    className="trend-bar"
                    style={{ height: `${Math.max(8, (count / maxRecentFocusCount) * 100)}%` }}
                  />
                </div>
                <Text className="trend-count">{count}</Text>
                <Text className="trend-label">{label}</Text>
              </div>
            ))}
          </div>
          {totalCompletedFocusSessions === 0 ? (
            <Text className="history-empty">No focus sessions completed yet.</Text>
          ) : null}
        </Paper>
      )}

      <footer className="page-clock" aria-label="Current date and time">
        <Text className="current-time">{currentTimeLabel}</Text>
        <Text className="current-date">{currentDateLabel}</Text>
      </footer>
    </main>
  )
}

export default App
