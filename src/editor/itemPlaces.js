/**
 * Labels for the experiment and sub-experiment an item is in, as the timeline names them: an experiment by its
 * experiment_label (else "Experiment n"), a sub-experiment by its number from 1 and its window in seconds. The item
 * keeps its indices from 0, as obs_data has them.
 */
import { nameExperiment } from '../core/protocolModel.js'
import { isMapping } from '../core/protocolShapes.js'

/**
 * Formats a time to four significant figures.
 *
 * @param {number} value
 * @returns {string}
 */
const formatTime = (value) => String(Number(value.toPrecision(4)))

/**
 * Reads a document's protocol_info, or none.
 *
 * @param {Object|Array} document
 * @returns {Object|null}
 */
const readInfo = (document) => (isMapping(document) && isMapping(document.protocol_info) ? document.protocol_info : null)

/**
 * Labels an experiment as the timeline does.
 *
 * @param {Object|Array} document - The obs_data document.
 * @param {number} experiment - From 0.
 * @returns {string} Its experiment_label, else "Experiment n"; "Experiment n" for one the protocol hasn't.
 */
export function labelExperiment(document, experiment) {
  const label = readInfo(document)?.experiment_labels?.[experiment]
  return typeof label === 'string' && label.trim() ? label : nameExperiment(experiment)
}

/**
 * Labels a sub-experiment as the timeline does: its number from 1, and its window after the warm-up.
 *
 * @param {Object|Array} document - The obs_data document.
 * @param {number} experiment - From 0.
 * @param {number} sub - From 0.
 * @returns {string} "2 · 1–3 s", or the number alone for a sub-experiment the protocol hasn't or whose lengths aren't
 *   numbers.
 */
export function labelSubexperiment(document, experiment, sub) {
  const lengths = readInfo(document)?.sim_times?.[experiment]
  const number = String(sub + 1)
  if (!Array.isArray(lengths) || sub < 0 || sub >= lengths.length) return number
  const before = lengths.slice(0, sub + 1).map(Number)
  if (!before.every(Number.isFinite)) return number
  const end = before.reduce((sum, length) => sum + length, 0)
  return `${number} · ${formatTime(end - before[sub])}–${formatTime(end)} s`
}
