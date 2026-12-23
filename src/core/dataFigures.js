/**
 * Groups an obs_data document's data_items into the figures they were read from: the items CA plots together, the
 * pooled ones sharing an item_name_for_plotting (by default their trace's name and operation). A figure's points differ in their
 * place (experiment and sub-experiment), value and std, and share the rest, which is edited once for them all. This
 * is a view only: the document keeps one data item per point, as CA reads it, and each edit gives a new document.
 */
import { DATA_ITEM_VOCABULARY, PLOT_TYPES, POOLED, POOLED_VS_EXP_NAME, SAME_SCALE_OPERATIONS } from './dataItemVocabulary.js'
import { buildDataItem, editDataItems, isRowDataItem, listDataItems, readDataItem, readPlotType } from './dataItems.js'
import { nameDataItemForPlotting } from './dataItemValidation.js'
import { readOperation } from './predictionValidation.js'
import { isMapping } from './protocolShapes.js'

// The fields of a row that every point of a figure shares.
export const FIGURE_FIELDS = ['operands', 'operation', 'operationKwargs', 'unit', 'traceName', 'itemName', 'dataReference', 'plotType', 'plotVs', 'plotColor', 'weight', 'costType', 'costKwargs', 'comment']
// The keys of an item that are its point's own, left out when a new point copies another.
const POINT_KEYS = ['data_item_name', 'variable', 'value', 'std', 'experiment_idx', 'subexperiment_idx']

const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const copy = (value) => JSON.parse(JSON.stringify(value))

/**
 * Lists a document's data items as figures, in the order of their first items: the constants a row holds
 * (isRowDataItem), those drawn pooled (resolvePlotTypes) grouped by the name CA plots them under and any other a figure
 * of its own, and each series with its values in the file a figure of its own. Other items (a frequency, a distribution, a series read from files) are in none.
 *
 * @param {Object|Array|null} document
 * @param {Object} [vocabulary] - As DATA_ITEM_VOCABULARY.
 * @returns {Array<{key: number, name: string, isNamed: boolean, kind: 'points'|'series', shared: Object, mixed:
 *   string[], points: Array<Object>}>} `key` is its first item's place; `isNamed` is true when an item sets its
 *   item_name_for_plotting; `shared` is the first point's FIGURE_FIELDS and `mixed` those the points differ in; each
 *   point is its row (as listDataItems gives), with its place in data_items as `index`.
 */
export function listDataFigures(document, vocabulary = DATA_ITEM_VOCABULARY) {
  const figures = new Map()
  const listed = []
  const plotTypes = resolvePlotTypes(document)
  for (const row of listDataItems(document)) {
    const kind = isRowDataItem(row, vocabulary) ? 'points' : row.dataType === 'series' && row.isValueEditable && Array.isArray(row.value) ? 'series' : null
    if (!kind) continue
    const name = nameDataItemForPlotting(row.original)
    const isPooled = kind === 'points' && plotTypes[row.index].some((type) => type === POOLED || type === POOLED_VS_EXP_NAME)
    const id = isPooled ? `pooled:${name}` : `item:${row.index}`
    if (!figures.has(id)) {
      const figure = { key: row.index, name, isNamed: false, kind, shared: Object.fromEntries(FIGURE_FIELDS.map((field) => [field, row[field]])), mixed: [], points: [] }
      figures.set(id, figure)
      listed.push(figure)
    }
    const figure = figures.get(id)
    figure.points.push(row)
    if (row.itemName) figure.isNamed = true
    for (const field of FIGURE_FIELDS) if (!figure.mixed.includes(field) && !isSame(figure.shared[field], row[field])) figure.mixed.push(field)
  }
  return listed
}

/**
 * Lists the data items in no figure, which an editor keeps as they are or removes.
 *
 * @param {Object|Array|null} document
 * @param {Object} [vocabulary]
 * @returns {Array<Object>} Their rows, as listDataItems gives.
 */
export function listItemsInNoFigure(document, vocabulary = DATA_ITEM_VOCABULARY) {
  const drawn = new Set(listDataFigures(document, vocabulary).flatMap((figure) => figure.points.map((point) => point.index)))
  return listDataItems(document).filter((row) => !drawn.has(row.index))
}

const findTrace = (item) => (Array.isArray(item.operands) && item.operands.length ? String(item.operands[0]) : '')
const readDataType = (item) => (item.data_type === 'timeseries' ? 'series' : (item.data_type ?? 'constant'))
const listRawItems = (document) => {
  const items = Array.isArray(document) ? document : (document?.data_items ?? document?.data_item)
  return Array.isArray(items) ? items : []
}

/**
 * Makes the rule that gives an item of a document its default plot_types, reading the document once: the unit of the
 * series on each first operand, and how many constants have each label.
 *
 * @param {Object|Array} document
 * @param {string[]} plotTypes - The plot types offered.
 * @returns {function(Object): string[]}
 */
function makeDefaultPlotTypes(document, plotTypes) {
  const traceUnits = new Map()
  const labelCounts = new Map()
  for (const item of listRawItems(document).filter(isMapping)) {
    const dataType = readDataType(item)
    if (dataType === 'series' && !traceUnits.has(findTrace(item))) traceUnits.set(findTrace(item), item.unit ?? '')
    if (dataType !== 'constant') continue
    const label = nameDataItemForPlotting(item)
    labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1)
  }
  return (item) => {
    const dataType = readDataType(item)
    if (dataType !== 'constant') return [dataType]
    if (!plotTypes.includes(POOLED)) return ['horizontal']
    const trace = findTrace(item)
    const operation = readOperation(item.operation)
    const isSameUnit = traceUnits.has(trace) ? traceUnits.get(trace) === (item.unit ?? '') : !operation || SAME_SCALE_OPERATIONS.has(operation)
    if (!isSameUnit) return [POOLED]
    return labelCounts.get(nameDataItemForPlotting(item)) > 1 ? ['horizontal', POOLED] : ['horizontal']
  }
}

/**
 * The plot_types each of a document's data items is drawn with, as circulatory_autogen's parser gives them
 * (`resolved_plot_types`): those it sets, none for no marker, else its default. A constant's unit is its trace's when it
 * is the unit of a series item on the same first operand, or, with none, when its operation keeps its operand's units
 * (`SAME_SCALE_OPERATIONS`) or it has none; CA reads no model units, so neither does this. One in another unit cannot
 * sit on its trace, so is drawn on its pooled figure only; one in its trace's unit is drawn on the trace, and pooled
 * too when another constant has its label.
 *
 * @param {Object|Array} document
 * @returns {Array<string[]>} One list per data item, in order.
 */
export function resolvePlotTypes(document) {
  const defaultOf = makeDefaultPlotTypes(document, PLOT_TYPES)
  return listRawItems(document).map((item) => {
    if (!isMapping(item)) return []
    return [readPlotType(item.plot_type) ?? defaultOf(item)].flat().filter(Boolean)
  })
}

/**
 * The plot_types a row with none set is drawn with (`resolvePlotTypes`), which an editor shows rather than writes.
 *
 * @param {Object} row - One of the document's, as listDataItems gives.
 * @param {Object|Array} document
 * @param {string[]} [plotTypes] - The plot types offered.
 * @returns {string[]|null} Null for the data type's own default (horizontal for a constant).
 */
export function defaultPlotType(row, document, plotTypes = PLOT_TYPES) {
  if (!isMapping(row?.original)) return null
  const types = makeDefaultPlotTypes(document, plotTypes ?? [])(row.original)
  return types.includes(POOLED) ? types : null
}

/**
 * Changes what a figure's points share, on each of them: its FIGURE_FIELDS, or a series' value, std and obs_dt. An
 * item keeps the keys the change leaves alone, as updateDataItem does. Naming a figure (`itemName`) names it on every
 * point, so they stay one figure whatever else changes.
 *
 * @param {Object|Array} document
 * @param {{points: Array<{index: number}>}} figure - From listDataFigures.
 * @param {Object} change - Any of a row's fields.
 * @returns {Object|Array}
 */
export function updateDataFigure(document, figure, change) {
  return editDataItems(document, (items) => {
    for (const { index } of figure.points) {
      if (!isMapping(items[index])) continue
      items[index] = buildDataItem({ ...readDataItem(items[index]), ...change, original: items[index] })
    }
  })
}

/**
 * Removes a figure's points.
 *
 * @param {Object|Array} document
 * @param {{points: Array<{index: number}>}} figure
 * @returns {Object|Array}
 */
export const removeDataFigure = (document, figure) =>
  editDataItems(document, (items) => {
    for (const index of figure.points.map((point) => point.index).sort((a, b) => b - a)) items.splice(index, 1)
  })

/**
 * Names every item in a document, data and prediction items alike: names must be unique across them both.
 *
 * @param {Object|Array} document
 * @returns {Set<string>}
 */
function collectItemNames(document) {
  const lists = Array.isArray(document) ? [document] : isMapping(document) ? [document.data_items ?? document.data_item, document.prediction_items] : []
  return new Set(lists.flatMap((items) => (Array.isArray(items) ? items : [])).flatMap((item) => (isMapping(item) && (item.data_item_name ?? item.variable) != null ? [String(item.data_item_name ?? item.variable)] : [])))
}

/**
 * The stem a figure's new points are named from: its first point's name without the place a name was given for it.
 *
 * @param {Object} figure
 * @returns {string}
 */
function findNameStem(figure) {
  const name = figure.points[0]?.name || (figure.name ?? '').replace(/\W+/g, '_').replace(/^_+|_+$/g, '') || 'data'
  return name.replace(/_e\d+(s\d+)?(_\d+)?$/, '') || name
}

/**
 * Sets a figure's points: those given with an `index` change that item, those without one become items after the
 * figure's last, copying its first point's item but for its own keys, and the figure's items not given are removed.
 * A new point left unnamed, or a point given a `name` of null, is named from the figure's stem and its place,
 * `<stem>_e<experiment>` (and `s<sub>` when the points are in several sub-experiments of an experiment), apart from
 * every other item.
 *
 * @param {Object|Array} document
 * @param {Object} figure - From listDataFigures, with a point at least.
 * @param {Array<{index?: number, name?: string, experiment: number, subexperiment: number, value: number|null, std:
 *   number|null}>} points
 * @returns {Object|Array}
 */
export function setFigurePoints(document, figure, points) {
  const template = figure.points[0]?.original
  if (!isMapping(template)) return document
  const kept = new Set(points.filter((point) => point.index != null).map((point) => point.index))
  const isPerSub = new Set(points.map((point) => point.experiment)).size < points.length
  const taken = collectItemNames(document)
  for (const { index, name } of figure.points) if (!kept.has(index)) taken.delete(name)
  const stem = findNameStem(figure)
  /**
   * Names a new point apart from every other item.
   *
   * @param {{name?: string, experiment: number, subexperiment: number}} point
   * @returns {string}
   */
  function nameNewPoint(point) {
    const base = point.name || `${stem}_e${point.experiment + 1}${isPerSub ? `s${point.subexperiment + 1}` : ''}`
    let name = base
    for (let suffix = 2; taken.has(name); suffix++) name = `${base}_${suffix}`
    taken.add(name)
    return name
  }
  const base = Object.fromEntries(Object.entries(copy(template)).filter(([key]) => !POINT_KEYS.includes(key)))
  return editDataItems(document, (items) => {
    for (const point of points) {
      if (point.index == null || !isMapping(items[point.index])) continue
      const { experiment, subexperiment, value, std } = point
      if (point.name === null) taken.delete(readDataItem(items[point.index]).name)
      const name = point.name === null ? nameNewPoint({ experiment, subexperiment }) : point.name
      items[point.index] = buildDataItem({ ...readDataItem(items[point.index]), ...(name ? { name } : {}), experiment, subexperiment, value, std, original: items[point.index] })
    }
    const added = points
      .filter((point) => point.index == null)
      .map((point) => {
        const row = { ...readDataItem(base), name: nameNewPoint(point), experiment: point.experiment, subexperiment: point.subexperiment, value: point.value, std: point.std }
        // Written as the template is, its name first.
        return buildDataItem({ ...row, original: { data_item_name: '', ...base } })
      })
    const last = Math.max(...figure.points.map((point) => point.index))
    items.splice(last + 1, 0, ...added)
    // A point whose group CA would name otherwise, as one of no operands takes its own name as its trace's, is named
    // the figure's, so the points stay one figure.
    const figureName = figure.name ?? nameDataItemForPlotting(template)
    const name = figureName.trim() || stem
    const members = [...figure.points.filter((point) => kept.has(point.index)).map((point) => items[point.index]), ...added]
    if (figure.isNamed || members.some((item) => nameDataItemForPlotting(item) !== figureName)) {
      for (const item of members) if (isMapping(item) && nameDataItemForPlotting(item) !== name) item.item_name_for_plotting = name
    }
    for (const index of figure.points.map((point) => point.index).sort((a, b) => b - a)) if (!kept.has(index)) items.splice(index, 1)
  })
}

/**
 * Gives a group's points a reference to divide by, or compare with, through one of their operation's kwargs: a data
 * item of weight 0, so it isn't scored, that reduces a variable over a sub-experiment of each point's experiment (one
 * item per experiment the points are in). Each is put before the group, as CA computes items in order, plotted under a
 * name of its own, and each point's kwarg names its experiment's. A reference already there is used, not made again.
 *
 * @param {Object|Array} document
 * @param {Object} figure - From listDataFigures.
 * @param {{kwarg: string, operation: string, operand: string, subexperiment: number}} reference
 * @returns {Object|Array}
 */
export function setFigureReference(document, figure, { kwarg, operation, operand, subexperiment }) {
  const experiments = [...new Set(figure.points.map((point) => point.experiment))].sort((a, b) => a - b)
  const taken = collectItemNames(document)
  const stem = findNameStem(figure)
  const groupName = `${figure.name} reference`
  /**
   * Finds a reference already made in an experiment: the same reduction of the same variable, there, of weight 0.
   *
   * @param {Array} items
   * @param {number} experiment
   * @returns {string|null} Its name.
   */
  function findReference(items, experiment) {
    const found = items.find((item) => {
      if (!isMapping(item)) return false
      const row = readDataItem(item)
      return row.weight === 0 && row.operation === operation && isSame(row.operands, [operand]) && row.experiment === experiment && row.subexperiment === subexperiment
    })
    return found ? readDataItem(found).name : null
  }
  return editDataItems(document, (items) => {
    const first = Math.min(...figure.points.map((point) => point.index))
    const unit = figure.shared.unit
    const made = []
    const names = new Map()
    for (const experiment of experiments) {
      const existing = findReference(items, experiment)
      if (existing) {
        names.set(experiment, existing)
        continue
      }
      let name = `${stem}_ref${experiments.length > 1 ? `_e${experiment + 1}` : ''}`
      for (let suffix = 2; taken.has(name); suffix++) name = `${stem}_ref${experiments.length > 1 ? `_e${experiment + 1}` : ''}_${suffix}`
      taken.add(name)
      names.set(experiment, name)
      made.push(
        buildDataItem({
          ...readDataItem(null),
          name,
          dataType: 'constant',
          operands: [operand],
          operation,
          unit,
          // CA needs a value and a std above 0 of every item, though one of weight 0 isn't scored.
          value: 1,
          std: 1,
          weight: 0,
          experiment,
          subexperiment,
          plotType: '',
          // CA labels every item's plots by its trace name, its operand by default, and refuses one of more than one
          // underscore: a reference's own name, of none, keeps it from stopping a calibration's figures.
          traceName: `${kwarg.replace(/_/g, ' ')} reference`,
          itemName: groupName,
          comment: `The reference ${figure.name} divides by (${kwarg}): not scored, as its weight is 0.`,
          original: null,
        })
      )
    }
    const shift = made.length
    items.splice(first, 0, ...made)
    for (const { index, experiment } of figure.points) {
      const item = items[index + (index >= first ? shift : 0)]
      if (isMapping(item)) item.operation_kwargs = { ...(isMapping(item.operation_kwargs) ? item.operation_kwargs : {}), [kwarg]: names.get(experiment) }
    }
  })
}
