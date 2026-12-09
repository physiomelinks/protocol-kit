/**
 * Reads the points of a figure from a CSV, as a digitiser writes them, for a figure's data items:
 * - `x, value[, std]`, where x is a protocol input's value, so each row is put in the experiment and sub-experiment
 *   where that input is closest to x (matchRowsToInput);
 * - or `t, value[, std]`, a trace over time, resampled onto the even steps (obs_dt) of a series, which CA compares from
 *   the start of its sub-experiment (resampleSeries).
 * A header row is optional; commas, tabs or semicolons separate the columns.
 */
import { readInputValue } from './predictionPlots.js'
import { isMapping } from './protocolShapes.js'

/**
 * Reads a CSV of two or three numeric columns: a coordinate, a value and, optionally, its std. Rows that aren't
 * numbers (a header, notes) are skipped.
 *
 * @param {string} text
 * @returns {{rows: Array<{x: number, value: number, std: number|null}>, hasStd: boolean, problem: string|null}}
 */
export function parseFigureCsv(text) {
  const data = String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.split(/[,\t;]/).map((cell) => (cell.trim() === '' ? NaN : Number(cell.trim()))))
  const rows = data
    .filter((row) => Number.isFinite(row[0]) && Number.isFinite(row[1]))
    .map((row) => ({ x: row[0], value: row[1], std: Number.isFinite(row[2]) ? row[2] : null }))
  if (!rows.length) return { rows, hasStd: false, problem: 'No rows of numbers: the CSV needs two columns, x and value, and optionally a third, std.' }
  const hasStd = rows.some((row) => row.std != null)
  if (hasStd && rows.some((row) => row.std == null)) return { rows, hasStd, problem: 'Some rows have a std and some do not: give one on every row, or on none.' }
  if (rows.some((row) => row.std != null && !(row.std > 0))) return { rows, hasStd, problem: 'Every std must be above 0, as CA requires.' }
  return { rows, hasStd, problem: null }
}

/**
 * Lists the protocol inputs a figure's x can be: the keys of the protocol_info's params_to_change.
 *
 * @param {Object|Array|null} document
 * @returns {string[]}
 */
export const listProtocolInputs = (document) => (isMapping(document) && isMapping(document.protocol_info?.params_to_change) ? Object.keys(document.protocol_info.params_to_change) : [])

/**
 * Lists the places an input has a number, with that number: every experiment's given sub-experiment, or every
 * sub-experiment of every experiment for 'any'. A trace (a string) has no number, and is left out.
 *
 * @param {Object} document
 * @param {string} key - A params_to_change key.
 * @param {number|'any'} sub
 * @returns {Array<{experiment: number, subexperiment: number, input: number}>}
 */
export function listInputPlaces(document, key, sub) {
  const info = isMapping(document) && isMapping(document.protocol_info) ? document.protocol_info : {}
  const simTimes = Array.isArray(info.sim_times) ? info.sim_times : []
  return simTimes.flatMap((subs, experiment) => {
    const count = Array.isArray(subs) ? subs.length : 1
    const subexperiments = sub === 'any' ? Array.from({ length: count }, (_, index) => index) : [sub]
    return subexperiments.flatMap((subexperiment) => {
      const { value } = readInputValue(info, { params_to_change: key, subexperiment_idx: subexperiment }, experiment)
      return Number.isFinite(value) ? [{ experiment, subexperiment, input: value }] : []
    })
  })
}

/**
 * Lists the places rows go in by their order: each experiment's sub-experiments in turn, or only one experiment's, or
 * only one sub-experiment of each.
 *
 * @param {Object|Array|null} document
 * @param {{experiment?: number|'any', sub?: number|'any'}} [choice]
 * @returns {Array<{experiment: number, subexperiment: number}>} One place, experiment 1's sub-experiment 1, for a
 *   document with no protocol.
 */
export function listOrderedPlaces(document, { experiment = 'any', sub = 'any' } = {}) {
  const simTimes = isMapping(document) && Array.isArray(document.protocol_info?.sim_times) ? document.protocol_info.sim_times : [[0]]
  return simTimes.flatMap((subs, index) => {
    if (experiment !== 'any' && index !== experiment) return []
    const count = Array.isArray(subs) ? subs.length : 1
    if (sub !== 'any') return sub < count ? [{ experiment: index, subexperiment: sub }] : []
    return Array.from({ length: count }, (_, subexperiment) => ({ experiment: index, subexperiment }))
  })
}

/**
 * Chooses where rows go by their order, by default: an experiment each when there are enough, at the sub-experiment
 * given; else the sub-experiments of the first experiment with enough; else every sub-experiment of every experiment.
 *
 * @param {Object|Array|null} document
 * @param {number} rowCount
 * @param {number} [sub] - The sub-experiment an experiment each takes.
 * @returns {{experiment: number|'any', sub: number|'any'}}
 */
export function chooseOrderedPlaces(document, rowCount, sub = 0) {
  if (listOrderedPlaces(document, { sub }).length >= rowCount) return { experiment: 'any', sub }
  const simTimes = isMapping(document) && Array.isArray(document.protocol_info?.sim_times) ? document.protocol_info.sim_times : []
  const experiment = simTimes.findIndex((subs) => Array.isArray(subs) && subs.length >= rowCount)
  return experiment >= 0 ? { experiment, sub: 'any' } : { experiment: 'any', sub: 'any' }
}

/**
 * Puts each row of a figure's CSV in the place where an input is closest to its x. A digitised x is never exact, so a
 * row matches the nearest of the input's values when it is within half the gap to the next (or 5% of it, for an input
 * of one value); a row whose nearest value is in several places is ambiguous, and a place a row already took is not
 * taken again.
 *
 * @param {Object} document
 * @param {Array<{x: number, value: number, std: number|null}>} rows - From parseFigureCsv.
 * @param {{key: string, sub: number|'any'}} input
 * @returns {{matched: Array<{row: Object, experiment: number, subexperiment: number, input: number}>, unmatched:
 *   Object[], ambiguous: Array<{row: Object, places: Array<{experiment: number, subexperiment: number}>}>,
 *   duplicates: Array<{row: Object, experiment: number, subexperiment: number}>}}
 */
export function matchRowsToInput(document, rows, { key, sub }) {
  const places = listInputPlaces(document, key, sub)
  const values = [...new Set(places.map((place) => place.input))].sort((a, b) => a - b)
  const tolerance = (value) => {
    const position = values.indexOf(value)
    const gaps = [values[position + 1] - value, value - values[position - 1]].filter(Number.isFinite)
    return gaps.length ? Math.min(...gaps) / 2 : Math.max(Math.abs(value) * 0.05, 1e-12)
  }
  const result = { matched: [], unmatched: [], ambiguous: [], duplicates: [] }
  const taken = new Set()
  for (const row of rows) {
    const nearest = values.reduce((best, value) => (best == null || Math.abs(value - row.x) < Math.abs(best - row.x) ? value : best), null)
    if (nearest == null || Math.abs(nearest - row.x) > tolerance(nearest)) {
      result.unmatched.push(row)
      continue
    }
    const at = places.filter((place) => place.input === nearest)
    if (at.length > 1) {
      result.ambiguous.push({ row, places: at.map(({ experiment, subexperiment }) => ({ experiment, subexperiment })) })
      continue
    }
    const [{ experiment, subexperiment }] = at
    const id = `${experiment}/${subexperiment}`
    if (taken.has(id)) {
      result.duplicates.push({ row, experiment, subexperiment })
      continue
    }
    taken.add(id)
    result.matched.push({ row, experiment, subexperiment, input: nearest })
  }
  return result
}

/**
 * The median step between a trace's times, to three significant figures: the obs_dt a resample defaults to.
 *
 * @param {number[]} times
 * @returns {number|null}
 */
export function findMedianStep(times) {
  const steps = times
    .slice(1)
    .map((time, index) => time - times[index])
    .sort((a, b) => a - b)
  if (!steps.length) return null
  const middle = steps.length % 2 ? steps[(steps.length - 1) / 2] : (steps[steps.length / 2 - 1] + steps[steps.length / 2]) / 2
  return middle > 0 ? Number(middle.toPrecision(3)) : null
}

/**
 * Interpolates a sample linearly at a time within the trace.
 *
 * @param {number[]} times - Increasing.
 * @param {number[]} values
 * @param {number} time
 * @returns {number}
 */
function interpolate(times, values, time) {
  const upper = times.findIndex((at) => at >= time)
  if (upper === -1) return values.at(-1)
  if (upper === 0) return values[0]
  const lower = upper - 1
  const fraction = (time - times[lower]) / (times[upper] - times[lower])
  return values[lower] + fraction * (values[upper] - values[lower])
}

/**
 * Resamples a trace onto a series' even steps: CA compares sample k with the model at k·obs_dt from the start of the
 * sub-experiment, so the trace's times are read from that start. A trace that starts later than half a step can be
 * shifted to start there (`shift`); one that starts at it, within half a step, takes its first value at 0.
 *
 * @param {Array<{x: number, value: number, std: number|null}>} rows - From parseFigureCsv, x as the time.
 * @param {number} obsDt - Above 0.
 * @param {{shift?: boolean}} [options]
 * @returns {{value: number[], std: number[]|null, obsDt: number, problem: string|null}} `std` is one per sample when
 *   the rows give one, else null.
 */
export function resampleSeries(rows, obsDt, { shift = false } = {}) {
  const fail = (problem) => ({ value: [], std: null, obsDt, problem })
  if (!(obsDt > 0)) return fail('obs_dt must be above 0.')
  if (rows.length < 2) return fail('A time series needs two rows at least.')
  if (rows.some((row, index) => index > 0 && !(row.x > rows[index - 1].x))) return fail('The times must only increase.')
  const start = rows[0].x
  if (!shift && Math.abs(start) > obsDt / 2) return fail(`The time series starts at ${start}, not at the start of the sub-experiment: shift it to start there, or give times from that start.`)
  const times = rows.map((row) => row.x - (shift ? start : 0))
  const end = times.at(-1)
  const count = Math.floor(end / obsDt + 1e-9) + 1
  const grid = Array.from({ length: count }, (_, k) => k * obsDt)
  const value = grid.map((time) => interpolate(times, rows.map((row) => row.value), time))
  const hasStd = rows.every((row) => row.std != null)
  const std = hasStd ? grid.map((time) => interpolate(times, rows.map((row) => row.std), time)) : null
  return { value, std, obsDt, problem: null }
}
