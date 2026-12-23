import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { listDataFigures, listItemsInNoFigure, removeDataFigure, setFigurePoints, setFigureReference, updateDataFigure } from '../../src/core/dataFigures.js'
import { DATA_ITEM_VOCABULARY } from '../../src/core/dataItemVocabulary.js'
import { findPlotLabelProblem, validateDataItems } from '../../src/core/dataItemValidation.js'

const RESOURCES = join(__dirname, '../resources')
const readFixture = (fileName) => JSON.parse(readFileSync(join(RESOURCES, fileName), 'utf8'))

const point = (experiment, value, extra = {}) => ({
  data_item_name: `I_peak_e${experiment + 1}`,
  data_type: 'constant',
  unit: 'nA',
  operands: ['i_Na/i_Na'],
  operation: 'min',
  value,
  std: 0.1,
  experiment_idx: experiment,
  subexperiment_idx: 1,
  data_reference: 'Fig. 3B',
  ...extra,
})
const PEAK = { data_item_name: 'V_peak', data_type: 'constant', unit: 'mV', operands: ['membrane/V'], operation: 'max', value: 20, std: 1.5, experiment_idx: 0, subexperiment_idx: 0 }
const SERIES = { data_item_name: 'V_series', data_type: 'series', unit: 'mV', operands: ['membrane/V'], value: [1, 2, 3], std: 0.5, obs_dt: 0.1, experiment_idx: 0, subexperiment_idx: 0 }
const DOCUMENT = {
  protocol_info: { pre_times: [0, 0, 0], sim_times: [[1, 2], [1, 2], [1, 2]], params_to_change: { 'm/V_step': [[-80, -40], [-80, -20], [-80, 0]] } },
  data_items: [point(0, -1.2), PEAK, point(1, -2.5), SERIES, point(2, -1.9, { cost_type: 'AE' })],
}

describe('listDataFigures', () => {
  it("groups the items CA plots together, by their default name, and makes each series a figure", () => {
    const figures = listDataFigures(DOCUMENT)
    expect(figures.map(({ name, kind, points }) => [name, kind, points.map((p) => p.index)])).toEqual([
      ['i_Na/i_Na (min)', 'points', [0, 2, 4]],
      ['membrane/V (max)', 'points', [1]],
      ['membrane/V', 'series', [3]],
    ])
    expect(figures[0].shared).toMatchObject({ operands: ['i_Na/i_Na'], operation: 'min', unit: 'nA', dataReference: 'Fig. 3B' })
    expect(figures[0].mixed).toEqual(['costType'])
    expect(figures[0].isNamed).toBe(false)
    expect(listItemsInNoFigure(DOCUMENT)).toEqual([])
    const custom = { data_item_name: 'p50', data_type: 'constant', operands: ['m/x'], operation: 'log10_p50', value: 1 }
    expect(listItemsInNoFigure({ ...DOCUMENT, data_items: [custom, ...DOCUMENT.data_items] }).map((row) => [row.index, row.name])).toEqual([[0, 'p50']])
  })

  it('groups by an item_name_for_plotting set, whatever the operands', () => {
    const items = [point(0, 1, { item_name_for_plotting: 'IV' }), point(1, 2, { item_name_for_plotting: 'IV', operands: ['other/x'] })]
    const [figure] = listDataFigures({ data_items: items })
    expect(figure).toMatchObject({ name: 'IV', isNamed: true, mixed: ['operands'] })
    expect(figure.points).toHaveLength(2)
  })

  it('groups only the items drawn pooled: one drawn on its trace alone is a figure of its own', () => {
    const groupsOf = (...plotTypes) =>
      listDataFigures({ data_items: plotTypes.map((plotType, index) => point(index, 1, plotType === undefined ? {} : { plot_type: plotType })) }).map(({ points }) => points.map((p) => p.index))
    expect(groupsOf('horizontal', undefined)).toEqual([[0], [1]])
    expect(groupsOf('horizontal', 'horizontal')).toEqual([[0], [1]])
    expect(groupsOf('None', undefined, ['horizontal', 'pooled'])).toEqual([[0], [1, 2]])
    expect(groupsOf('pooled', 'pooled_vs_exp_name')).toEqual([[0, 1]])
    // Named alike but drawn on their traces, they are apart too.
    const named = { item_name_for_plotting: 'IV', plot_type: 'horizontal' }
    expect(listDataFigures({ data_items: [point(0, 1, named), point(1, 2, named)] })).toHaveLength(2)
  })

  it('splits a figure set to horizontal, and a point added to an item drawn so', () => {
    const [figure] = listDataFigures(DOCUMENT)
    expect(listDataFigures(updateDataFigure(DOCUMENT, figure, { plotType: 'horizontal' })).filter(({ shared }) => shared.operation === 'min')).toHaveLength(3)
    const document = { data_items: [point(0, 1, { plot_type: 'horizontal' })] }
    const [lone] = listDataFigures(document)
    const edited = setFigurePoints(document, lone, [...lone.points, { experiment: 1, subexperiment: 1, value: 2, std: 1 }])
    expect(listDataFigures(edited).map(({ points }) => points.map(({ name }) => name))).toEqual([['I_peak_e1'], ['I_peak_e2']])
  })

  it.each(['3compartment_obs_data.json', 'Lotka_Volterra_forced_multi_trace_obs_data.json', 'NKE_pump_obs_data.json', 'SN_simple_obs_data.json', 'br-1977_obs_data.json'])(
    'leaves %s as it was when each figure is written back unchanged',
    (fileName) => {
      const document = readFixture(fileName)
      let edited = document
      for (const figure of listDataFigures(document)) {
        edited = updateDataFigure(edited, figure, {})
        edited = setFigurePoints(edited, figure, figure.points)
      }
      expect(edited).toEqual(document)
    }
  )
})

describe('updateDataFigure', () => {
  it('changes what the points share on each of them, keeping the rest', () => {
    const [figure] = listDataFigures(DOCUMENT)
    const edited = updateDataFigure(DOCUMENT, figure, { unit: 'pA', costType: 'gaussian_MLE' })
    expect([0, 2, 4].map((index) => edited.data_items[index])).toEqual([point(0, -1.2, { unit: 'pA', cost_type: 'gaussian_MLE' }), point(1, -2.5, { unit: 'pA', cost_type: 'gaussian_MLE' }), point(2, -1.9, { unit: 'pA', cost_type: 'gaussian_MLE' })])
    expect(edited.data_items[1]).toEqual(PEAK)
  })

  it('names a figure on every point, which keeps them one figure', () => {
    const [figure] = listDataFigures(DOCUMENT)
    const named = updateDataFigure(DOCUMENT, figure, { itemName: 'I–V' })
    expect(listDataFigures(named)[0]).toMatchObject({ name: 'I–V', isNamed: true })
    expect(listDataFigures(named)[0].points).toHaveLength(3)
  })
})

describe('setFigurePoints', () => {
  it('changes, adds after the figure and removes points, naming the new ones apart from every item', () => {
    const [figure] = listDataFigures(DOCUMENT)
    const [first, second] = figure.points
    const edited = setFigurePoints(DOCUMENT, figure, [
      { ...first, value: -1.1 },
      { ...second },
      { experiment: 2, subexperiment: 1, value: -1.8, std: 0.2 },
      { experiment: 0, subexperiment: 1, value: -1.0, std: 0.2, name: 'V_peak' },
    ])
    expect(edited.data_items.map((item) => item.data_item_name)).toEqual(['I_peak_e1', 'V_peak', 'I_peak_e2', 'V_series', 'I_peak_e3s2', 'V_peak_2'])
    expect(edited.data_items[0].value).toBe(-1.1)
    // Two points share experiment 1, so new names say the sub-experiment. A new point copies the first's item but for
    // its own keys.
    expect(edited.data_items[4]).toEqual({ ...point(2, -1.8), data_item_name: 'I_peak_e3s2', std: 0.2 })
    expect(edited.data_items[5]).toMatchObject({ experiment_idx: 0, value: -1, data_reference: 'Fig. 3B', operation: 'min' })
    expect(validateDataItems(edited).itemErrors.flat()).toEqual([])
  })

  it('names points per sub-experiment when several share an experiment', () => {
    const document = { data_items: [point(0, 1)] }
    const [figure] = listDataFigures(document)
    const edited = setFigurePoints(document, figure, [{ experiment: 0, subexperiment: 0, value: 1, std: 1 }, { experiment: 0, subexperiment: 1, value: 2, std: 1 }])
    expect(edited.data_items.map((item) => item.data_item_name)).toEqual(['I_peak_e1s1', 'I_peak_e1s2'])
  })

  it('removes a figure', () => {
    const [figure] = listDataFigures(DOCUMENT)
    expect(removeDataFigure(DOCUMENT, figure).data_items).toEqual([PEAK, SERIES])
  })
})

describe('setFigureReference', () => {
  const ratio = (experiment, sub, value) => ({
    data_item_name: `I_rel_e${experiment + 1}s${sub + 1}`,
    data_type: 'constant',
    unit: 'dimensionless',
    operands: ['i_Na/i_Na'],
    operation: 'mean_over_reference',
    value,
    std: 0.05,
    experiment_idx: experiment,
    subexperiment_idx: sub,
  })
  const RATIOS = { protocol_info: { pre_times: [0], sim_times: [[1, 1, 1]], params_to_change: {} }, data_items: [PEAK, ratio(0, 1, 0.8), ratio(0, 2, 0.6)] }

  it('adds one reference of weight 0 before the group, and names it in every point', () => {
    const [, figure] = listDataFigures(RATIOS, { ...DATA_ITEM_VOCABULARY, operations: [...DATA_ITEM_VOCABULARY.operations, { name: 'mean_over_reference', operands: ['x'], kwargs: [], acceptsAny: false }] })
    const edited = setFigureReference(RATIOS, figure, { kwarg: 'reference', operation: 'mean', operand: 'i_Na/i_Na', subexperiment: 0 })
    expect(edited.data_items.map((item) => item.data_item_name)).toEqual(['V_peak', 'I_rel_ref', 'I_rel_e1s2', 'I_rel_e1s3'])
    // Labelled apart from its operand, whose underscores CA can't plot.
    expect(findPlotLabelProblem(edited.data_items[1])).toBeNull()
    expect(edited.data_items[1]).toMatchObject({ operation: 'mean', operands: ['i_Na/i_Na'], weight: 0, value: 1, std: 1, trace_name_for_plotting: 'reference reference', experiment_idx: 0, subexperiment_idx: 0, item_name_for_plotting: 'i_Na/i_Na (mean_over_reference) reference' })
    expect(edited.data_items.slice(2).map((item) => item.operation_kwargs)).toEqual([{ reference: 'I_rel_ref' }, { reference: 'I_rel_ref' }])
    // Made again, it uses the one there.
    const [, again] = listDataFigures(edited, { ...DATA_ITEM_VOCABULARY, operations: [...DATA_ITEM_VOCABULARY.operations, { name: 'mean_over_reference', operands: ['x'], kwargs: [], acceptsAny: false }] })
    expect(setFigureReference(edited, again, { kwarg: 'reference', operation: 'mean', operand: 'i_Na/i_Na', subexperiment: 0 }).data_items).toHaveLength(4)
  })

  it('adds a reference per experiment the points are in', () => {
    const [figure] = listDataFigures(DOCUMENT)
    const edited = setFigureReference(DOCUMENT, figure, { kwarg: 'reference', operation: 'mean', operand: 'i_Na/i_Na', subexperiment: 0 })
    expect(edited.data_items.slice(0, 3).map((item) => [item.data_item_name, item.experiment_idx])).toEqual([['I_peak_ref_e1', 0], ['I_peak_ref_e2', 1], ['I_peak_ref_e3', 2]])
    expect(edited.data_items.filter((item) => item.operation === 'min').map((item) => item.operation_kwargs.reference)).toEqual(['I_peak_ref_e1', 'I_peak_ref_e2', 'I_peak_ref_e3'])
  })
})

describe('setFigurePoints, an item of no operands', () => {
  it('keeps the points one figure, though CA names each by its own name, and names them from the figure', () => {
    const document = { protocol_info: { pre_times: [0], sim_times: [[1, 1, 1]], params_to_change: {} }, data_items: [{ data_item_name: '', data_type: 'constant', unit: 'dimensionless', operands: [], operation: 'max', value: 1, std: 1, experiment_idx: 0, subexperiment_idx: 0 }] }
    const [figure] = listDataFigures(document)
    const edited = setFigurePoints(document, figure, [
      { ...figure.points[0], value: 0.9 },
      { experiment: 0, subexperiment: 1, value: 0.8, std: 1 },
      { experiment: 0, subexperiment: 2, value: 0.7, std: 1 },
    ])
    expect(edited.data_items.map((item) => item.data_item_name)).toEqual(['', 'max_e1s2', 'max_e1s3'])
    const figures = listDataFigures(edited)
    expect(figures).toHaveLength(1)
    expect(figures[0].points).toHaveLength(3)
    // Its operands set later, they stay together.
    const withOperand = updateDataFigure(edited, figures[0], { operands: ['m/x'] })
    expect(listDataFigures(withOperand)[0].points).toHaveLength(3)
  })
})
