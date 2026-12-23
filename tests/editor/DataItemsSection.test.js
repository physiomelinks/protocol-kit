import { mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import { afterEach, describe, expect, it } from 'vitest'

import { readObsDataOptions } from '../../src/core/dataItemVocabulary.js'
import { DATA_ITEM_COLUMN_PRESETS, DataItemsSection, resolveDataItemColumns } from '../../src/editor/index.js'
import VariableCell from '../../src/editor/VariableCell.vue'

const VARIABLES = [
  { name: 'membrane/V', label: 'Membrane voltage', unit: 'mV', kind: 'variable' },
  { name: 'i_Na/i_Na', unit: 'uA_per_cm2', kind: 'variable' },
]
const PEAK = { data_item_name: 'V_peak', data_type: 'constant', unit: 'mV', operands: ['membrane/V'], operation: 'max', value: 20, std: 1.5, experiment_idx: 1, subexperiment_idx: 0 }
const PERIOD = { data_item_name: 'period', data_type: 'constant', unit: 's', operands: ['time', 'membrane/V'], operation: 'first_peak_time', value: 0.2, std: 0.01, experiment_idx: 0, subexperiment_idx: 1 }
// A series read from files, which no row holds.
const SERIES = { data_item_name: 'V_series', data_type: 'series', unit: 'mV', operands: ['membrane/V'], value_path: 'V.npy', std: 0.5, obs_dt: 0.1, experiment_idx: 0, subexperiment_idx: 1 }
const DOCUMENT = {
  protocol_info: { pre_times: [0, 0], sim_times: [[1, 2], [3]], params_to_change: {} },
  data_items: [PEAK, SERIES, PERIOD],
}

let wrapper
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

/**
 * Mounts the section on a document.
 *
 * @param {Object|Array} obsData
 * @param {Object} [props]
 * @returns {import('@vue/test-utils').VueWrapper}
 */
function mountSection(obsData, props = {}) {
  wrapper = mount(DataItemsSection, { props: { document: obsData, variables: VARIABLES, ...props }, global: { plugins: [PrimeVue] }, attachTo: globalThis.document.body })
  return wrapper
}

const lastDocument = () => wrapper.emitted('update:document').at(-1)[0]
const rows = () => wrapper.findAll('[data-testid="od-data-row"]')

/**
 * Changes a native field of a row, by its label.
 *
 * @param {import('@vue/test-utils').DOMWrapper} row
 * @param {string} label
 * @param {string} value
 */
async function change(row, label, value) {
  const field = row.find(`[aria-label="${label}"]`)
  await field.setValue(value)
  // setValue fires a select's change itself; a second would read a value a re-render has put back.
  if (field.element.tagName !== 'SELECT') await field.trigger('change')
}

describe('resolveDataItemColumns', () => {
  it("reads a preset or a list of keys, in the editor's order", () => {
    expect(resolveDataItemColumns('cuflynx')).toEqual(DATA_ITEM_COLUMN_PRESETS.cuflynx.columns)
    expect(resolveDataItemColumns('phlynx')).not.toEqual(expect.arrayContaining(['weight']))
    expect(resolveDataItemColumns('phlynx').filter((key) => ['weight', 'cost', 'differentiable'].includes(key))).toEqual([])
    expect(resolveDataItemColumns(['unit', 'name', 'nonsense'])).toEqual(['name', 'unit'])
    expect(resolveDataItemColumns('unknown')).toEqual(DATA_ITEM_COLUMN_PRESETS.cuflynx.columns)
  })
})

describe("DataItemsSection, CUFLynx's preset", () => {
  it("heads its rows as CUFLynx does, each a constant's fields, and counts the items it keeps as they are", () => {
    mountSection(DOCUMENT)
    expect(wrapper.find('h3 .od-section-key').text()).toBe('data_items')
    expect(wrapper.findAll('.od-head span').map((head) => head.text())).toEqual(['name', 'value', 'std', 'operation', 'exp', 'sub', ''])
    expect(rows()).toHaveLength(2)
    const [peak] = rows()
    expect(peak.find('[aria-label="name"]').element.value).toBe('V_peak')
    expect(peak.find('[aria-label="value"]').element.value).toBe('20')
    expect(peak.find('[aria-label="operation"]').element.value).toBe('max')
    expect(peak.find('[aria-label="exp"]').element.value).toBe('1')
    expect(wrapper.find('[data-testid="od-preserved"]').text()).toBe('1 non-editable item(s) (frequency / custom operation / series read from files) will be preserved unchanged unless removed. V_series (series)')
  })

  it('removes an item it cannot edit, such as one with an operation the vocabulary has not, and keeps the rest', async () => {
    const custom = { ...PEAK, data_item_name: 'p50', operation: 'log10_p50' }
    mountSection({ ...DOCUMENT, data_items: [custom, PEAK, SERIES] }, { selected: 1 })
    const kept = wrapper.findAll('[data-testid="od-preserved-item"]')
    expect(kept.map((item) => item.text())).toEqual(['p50 (log10_p50)', 'V_series (series)'])
    await kept[0].find('[aria-label="remove p50"]').trigger('click')
    expect(lastDocument()).toEqual({ ...DOCUMENT, data_items: [PEAK, SERIES] })
    // the selected item is still the selected one, now a place earlier
    expect(wrapper.emitted('select').at(-1)).toEqual([0])
  })

  it('edits a field of a row in place, as its item', async () => {
    mountSection(DOCUMENT)
    await change(rows()[0], 'name', 'V_max')
    expect(lastDocument().data_items[0]).toEqual({ ...PEAK, data_item_name: 'V_max' })
    await change(rows()[0], 'std', '')
    expect(lastDocument().data_items[0]).not.toHaveProperty('std')
    // The items it doesn't show stay where they were.
    expect(lastDocument().data_items.slice(1)).toEqual([SERIES, PERIOD])
  })

  it("keeps the sub-experiment within the experiment's", async () => {
    mountSection(DOCUMENT)
    await change(rows()[1], 'exp', '1')
    expect(lastDocument().data_items[2]).toMatchObject({ experiment_idx: 1, subexperiment_idx: 0 })
  })

  it('tints and warns of an operation CA cannot differentiate, and tints what CA refuses, saying why', () => {
    mountSection({ ...DOCUMENT, data_items: [PEAK, { ...PERIOD, std: 0 }] })
    const [peak, period] = rows()
    expect(peak.classes()).not.toContain('od-non-diff')
    expect(period.classes()).toEqual(expect.arrayContaining(['od-non-diff', 'od-invalid']))
    expect(period.find('[data-testid="od-nondiff-warn"]').text()).toContain('Operation “first_peak_time” is not differentiable')
    expect(period.find('.od-error').exists()).toBe(true)
  })

  it('opens the details under the chevron, selecting the row, and closes them', async () => {
    mountSection(DOCUMENT)
    await rows()[1].find('[aria-label="details"]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([[2]])
    const labels = rows()[1].findAll('.od-detail > label, .od-detail > .od-field').map((label) => label.element.firstChild.textContent.trim())
    expect(labels.slice(0, 6)).toEqual(['operands', 'trace label', 'unit', 'weight', 'cost_type', 'plot_type'])
    expect(rows()[1].findAll('.od-operand-name').map((name) => name.text())).toEqual(['t', 'V'])
    expect(rows()[1].find('[aria-label="spike_min_thresh"]').exists()).toBe(true)
    expect(rows()[1].find('[aria-label="data_reference"]').exists()).toBe(true)
    await rows()[1].find('[aria-label="details"]').trigger('click')
    expect(rows()[1].find('.od-detail').exists()).toBe(false)
  })

  it('says whether the details under a chevron are open, and which they are', async () => {
    mountSection(DOCUMENT)
    const chevron = () => rows()[0].find('[aria-label="details"]')
    expect(chevron().attributes('aria-expanded')).toBe('false')
    expect(chevron().attributes('aria-controls')).toBeUndefined()
    await chevron().trigger('click')
    expect(chevron().attributes('aria-expanded')).toBe('true')
    expect(rows()[0].find('.od-detail').attributes('id')).toBe(chevron().attributes('aria-controls'))
  })

  it('adds an operand slot at the first click, for an operation that takes any number', async () => {
    mountSection({ ...DOCUMENT, data_items: [{ ...PEAK, operands: [], operation: '' }] })
    await rows()[0].find('[aria-label="details"]').trigger('click')
    expect(rows()[0].findAll('.od-operand')).toHaveLength(1)
    await rows()[0].findAll('button').find((button) => button.text() === 'operand').trigger('click')
    expect(rows()[0].findAll('.od-operand')).toHaveLength(2)
    wrapper.findAllComponents(VariableCell).at(1).vm.$emit('update:modelValue', 'i_Na/i_Na')
    expect(lastDocument().data_items[0].operands).toEqual(['i_Na/i_Na'])
  })

  it('keeps the selection on its item when a row above it is removed', async () => {
    mountSection(DOCUMENT, { selected: 2 })
    await rows()[0].find('[aria-label="remove"]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([[1]])
    await wrapper.setProps({ selected: 0 })
    await rows()[1].find('[aria-label="remove"]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([[1]])
    await rows()[0].find('[aria-label="remove"]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([[1], [null]])
  })

  it("selects a row when it is clicked, as the host's highlight follows", async () => {
    mountSection(DOCUMENT, { selected: 0 })
    expect(rows()[0].classes()).toContain('od-selected')
    await rows()[1].find('.od-main').trigger('click')
    expect(wrapper.emitted('select')).toEqual([[2]])
    expect(rows()[1].find('.od-detail').exists()).toBe(true)
  })

  it('changes the operation, fitting the operands to it and dropping kwargs it does not take', async () => {
    mountSection({ ...DOCUMENT, data_items: [{ ...PEAK, operation: 'max_in_range', operation_kwargs: { start_frac: 0.5 } }] })
    await change(rows()[0], 'operation', 'division')
    expect(lastDocument().data_items[0]).toMatchObject({ operation: 'division', operands: ['membrane/V'] })
    expect(lastDocument().data_items[0]).not.toHaveProperty('operation_kwargs')
  })

  it('picks an operand, naming an unnamed item after it, and edits kwargs and the cost', async () => {
    mountSection({ ...DOCUMENT, data_items: [{ ...PEAK, data_item_name: '', operands: [], operation: 'max_in_range' }] })
    await rows()[0].find('[aria-label="details"]').trigger('click')
    wrapper.findComponent(VariableCell).vm.$emit('update:modelValue', 'i_Na/i_Na')
    expect(lastDocument().data_items[0]).toMatchObject({ data_item_name: 'i_Na/i_Na', operands: ['i_Na/i_Na'] })
    await change(rows()[0], 'end_frac', '0.5')
    expect(lastDocument().data_items[0].operation_kwargs).toEqual({ end_frac: 0.5 })
    await change(rows()[0], 'cost_type', 'gaussian_MLE_robust')
    expect(lastDocument().data_items[0].cost_type).toBe('gaussian_MLE_robust')
  })

  it("names the default cost, and offers the host's vocabulary", async () => {
    const vocabulary = readObsDataOptions({ operations: ['', 'max', 'my_op'], default_cost_type: 'MSE', cost_types: ['MSE', 'AE'] })
    mountSection({ ...DOCUMENT, data_items: [PEAK, { ...PEAK, data_item_name: 'mine', operation: 'my_op' }] }, { vocabulary })
    expect(rows()).toHaveLength(2)
    expect(rows()[0].findAll('[aria-label="operation"] option').map((option) => option.text())).toEqual(['(none)', 'max', 'my_op'])
    await rows()[0].find('[aria-label="details"]').trigger('click')
    expect(rows()[0].findAll('[aria-label="cost_type"] option').map((option) => option.text())).toEqual(['(default — MSE)', 'MSE — AD', 'AE — AD'])
  })

  it('adds an item as CUFLynx begins one, and removes one', async () => {
    mountSection(DOCUMENT)
    await wrapper.findAll('button').find((button) => button.text() === 'Add data item').trigger('click')
    expect(lastDocument().data_items[3]).toMatchObject({ data_type: 'constant', operation: 'max', value: 0, std: 1 })
    // No plot_type: CA's default for a constant, so a later unit edit can choose one (defaultPlotType).
    expect(lastDocument().data_items[3]).not.toHaveProperty('plot_type')
    expect(wrapper.emitted('select').at(-1)).toEqual([3])
    await rows()[0].find('[aria-label="remove"]').trigger('click')
    expect(lastDocument().data_items).toEqual([SERIES, PERIOD])
  })

  it('names the default CA gives a constant whose unit is not its trace\'s, and writes none', async () => {
    const plotTypes = readObsDataOptions({ plot_types: ['horizontal', 'pooled'] }).plotTypes
    mountSection({ ...DOCUMENT, data_items: [{ ...PEAK, unit: 'ms', experiment_idx: 0 }, { ...SERIES, value_path: undefined, value: [1, 2] }] }, { vocabulary: { ...readObsDataOptions({}), plotTypes } })
    await rows()[0].find('[aria-label="details"]').trigger('click')
    expect(rows()[0].find('[aria-label="plot_type"] option').text()).toBe('(default: pooled)')
    await change(rows()[0], 'unit', 'mV')
    expect(lastDocument().data_items[0]).not.toHaveProperty('plot_type')
  })

  it('edits a list of plot_types with a tick box per type', async () => {
    const both = { ...PEAK, plot_type: ['pooled', 'horizontal'] }
    mountSection({ ...DOCUMENT, data_items: [both, { ...PEAK, data_item_name: 'one', operation: 'min', plot_type: 'vertical' }] })
    await rows()[0].find('[aria-label="details"]').trigger('click')
    expect(rows()[0].find('[aria-label="plot_type"]').element.value).toBe('several')
    const ticked = rows()[0].findAll('[data-testid="plot-types"] input').filter((box) => box.element.checked)
    expect(ticked.map((box) => box.attributes('aria-label'))).toEqual(['plot_type horizontal', 'plot_type pooled'])
    await rows()[0].find('[aria-label="plot_type horizontal"]').setValue(false)
    expect(lastDocument().data_items[0].plot_type).toEqual(['pooled'])
    await rows()[0].find('[aria-label="plot_type vertical"]').setValue(true)
    // Kept in the vocabulary's order.
    expect(lastDocument().data_items[0].plot_type).toEqual(['horizontal', 'vertical', 'pooled'])
    // Several types start from the one chosen before.
    await rows()[1].find('[aria-label="details"]').trigger('click')
    expect(rows()[1].find('[data-testid="plot-types"]').exists()).toBe(false)
    await change(rows()[1], 'plot_type', 'several')
    expect(lastDocument().data_items[1].plot_type).toEqual(['vertical'])
  })

  it('offers what a pooled figure is drawn against, and sets it on every point', async () => {
    const points = [PEAK, { ...PEAK, data_item_name: 'V_peak_2', experiment_idx: 0 }]
    const protocol = { ...DOCUMENT.protocol_info, params_to_change: { 'a/g': [[1, 2], [3]], 'a/k': [[1, 2], [3]] } }
    mountSection({ protocol_info: protocol, data_items: [...points, { ...PEAK, data_item_name: 'low', operation: 'min' }] })
    await rows()[0].find('[aria-label="details"]').trigger('click')
    expect(rows()[0].find('[aria-label="plot_type"] option').text()).toBe('(default: horizontal + pooled)')
    expect(rows()[0].findAll('[aria-label="plot_vs"] option').map((option) => option.text())).toEqual(['(automatic)', 'a/g', 'a/k'])
    await change(rows()[0], 'plot_vs', 'a/k')
    expect(lastDocument().data_items.map((item) => item.plot_vs)).toEqual(['a/k', 'a/k', undefined])
    // An item drawn on its trace alone has none to choose.
    await rows().at(-1).find('[aria-label="details"]').trigger('click')
    expect(rows().at(-1).find('[aria-label="plot_vs"]').exists()).toBe(false)
  })

  it('leaves a set plot_type, a matching unit, and a vocabulary without pooled alone', async () => {
    const plotTypes = readObsDataOptions({ plot_types: ['horizontal', 'pooled'] }).plotTypes
    mountSection({ ...DOCUMENT, data_items: [PEAK, { ...PEAK, data_item_name: 'set', operation: 'min', plot_type: 'vertical' }] }, { vocabulary: { ...readObsDataOptions({}), plotTypes } })
    await rows()[0].find('[aria-label="details"]').trigger('click')
    await change(rows()[0], 'unit', 'mV ')
    expect(lastDocument().data_items[0]).not.toHaveProperty('plot_type')
    await rows()[1].find('[aria-label="details"]').trigger('click')
    await change(rows()[1], 'unit', 'ms')
    expect(lastDocument().data_items[1].plot_type).toBe('vertical')
    wrapper.unmount()
    mountSection({ ...DOCUMENT, data_items: [PEAK] }, { vocabulary: readObsDataOptions({ plot_types: ['horizontal'] }) })
    await rows()[0].find('[aria-label="details"]').trigger('click')
    await change(rows()[0], 'unit', 'ms')
    expect(lastDocument().data_items[0]).not.toHaveProperty('plot_type')
  })

  it("says there are none, as CUFLynx's dialog does, and keeps a data-only list one", async () => {
    mountSection([])
    expect(wrapper.find('.od-empty').text()).toBe('No editable data_items. Add a measurement for the model to match, such as the peak membrane potential or a recorded pressure trace.')
    await wrapper.findAll('button').find((button) => button.text() === 'Add data item').trigger('click')
    expect(Array.isArray(lastDocument())).toBe(true)
  })
})

describe("DataItemsSection, PhLynx's preset", () => {
  it('lists the items read-only, without what a calibration needs of them', async () => {
    mountSection(DOCUMENT, { columns: 'phlynx' })
    expect(wrapper.find('input, select, textarea').exists()).toBe(false)
    expect(rows()[0].findAll('.od-cell').map((cell) => cell.text())).toEqual(['V_peak', '20', '1.5', 'max', 'Experiment 2', '1 · 0–3 s'])
    expect(wrapper.findAll('button').map((button) => button.attributes('aria-label') ?? button.text())).toEqual(['About data_items', 'details', 'details'])
    // first_peak_time is not differentiable, which a host that runs the protocol doesn't say.
    expect(rows()[1].classes()).not.toContain('od-non-diff')
    await rows()[1].find('[aria-label="details"]').trigger('click')
    const details = rows()[1].find('.od-detail').text()
    expect(details).toContain('operands')
    expect(details).toContain('time')
    expect(details).not.toContain('weight')
    expect(details).not.toContain('cost_type')
    expect(wrapper.find('[data-testid="od-preserved"]').exists()).toBe(true)
    expect(wrapper.emitted('update:document')).toBeUndefined()
  })

  it('tints the items CA refuses all the same, saying why, and names a plot_type of none', async () => {
    const pooled = { ...PEAK, plot_type: 'pooled' }
    mountSection({ ...DOCUMENT, data_items: [{ ...PEAK, std: 0, plot_type: 'None' }, { ...pooled, std: 0 }, { ...pooled, data_item_name: 'V_mean', value: null }, PERIOD] }, { columns: 'phlynx' })
    // The two pooled V_peak copies are one figure, which either point's error tints.
    expect(rows().map((row) => row.classes('od-invalid'))).toEqual([true, true, false])
    expect(rows()[1].find('.od-error').text()).toContain('2 of its 2 points have errors')
    await rows()[0].find('[aria-label="details"]').trigger('click')
    expect(rows()[0].find('.od-detail').text()).toMatch(/plot_type\s*\(none\)/)
  })

  it('edits when the host says so, and says there are none', () => {
    mountSection(DOCUMENT, { columns: 'phlynx', readOnly: false })
    expect(rows()[0].find('[aria-label="name"]').exists()).toBe(true)
    wrapper.unmount()
    mountSection({ protocol_info: DOCUMENT.protocol_info }, { columns: 'phlynx' })
    expect(wrapper.find('.od-empty').text()).toBe('No data_items.')
  })
})

describe('DataItemsSection, figures', () => {
  const point = (experiment, value) => ({ data_item_name: `I_e${experiment + 1}`, data_type: 'constant', unit: 'nA', operands: ['i_Na/i_Na'], operation: 'min', value, std: 0.1, experiment_idx: experiment, subexperiment_idx: 1 })
  const IV = {
    protocol_info: { pre_times: [0, 0, 0], sim_times: [[1, 2], [1, 2], [1, 2]], params_to_change: { 'm/V_step': [[-80, -40], [-80, -20], [-80, 0]] } },
    data_items: [point(0, -1.2), point(1, -2.5), PEAK],
  }

  /**
   * Pastes a CSV into a figure's import box.
   *
   * @param {import('@vue/test-utils').DOMWrapper} row
   * @param {string} text
   */
  async function paste(row, text) {
    await row.findAll('button').find((button) => button.text() === 'Paste').trigger('click')
    await row.find('[aria-label="pasted CSV"]').setValue(text)
  }

  it("lists a figure's points as one row, summed up, with a table of them in its details", async () => {
    mountSection(IV)
    expect(rows()).toHaveLength(2)
    expect(rows()[0].find('[aria-label="name"]').element.value).toBe('i_Na/i_Na (min)')
    expect(rows()[0].findAll('.od-cell').map((cell) => cell.text())).toEqual(['2 points', '', '2 experiments', 'sub 2'])
    await rows()[0].find('[aria-label="details"]').trigger('click')
    expect(rows()[0].find('[data-testid="od-figure-note"]').text()).toContain('2 data items plotted together')
    expect(rows()[0].findAll('[data-testid="od-point-row"]')).toHaveLength(2)
  })

  it('sets what the points share on each, and names the figure on each', async () => {
    mountSection(IV)
    await change(rows()[0], 'operation', 'max')
    expect(lastDocument().data_items.slice(0, 2).map((item) => item.operation)).toEqual(['max', 'max'])
    await change(rows()[0], 'name', 'I–V')
    expect(lastDocument().data_items.slice(0, 2).map((item) => item.item_name_for_plotting)).toEqual(['I–V', 'I–V'])
    expect(lastDocument().data_items[2]).toEqual(PEAK)
  })

  it("edits, adds and removes points, and selects a point's item", async () => {
    mountSection(IV)
    await rows()[0].find('[aria-label="details"]').trigger('click')
    const points = () => rows()[0].findAll('[data-testid="od-point-row"]')
    await change(points()[1], 'point value', '-2.4')
    expect(lastDocument().data_items[1].value).toBe(-2.4)
    await points()[1].trigger('click')
    expect(wrapper.emitted('select').at(-1)).toEqual([1])
    await rows()[0].findAll('button').find((button) => button.text() === 'Add point').trigger('click')
    expect(lastDocument().data_items[2]).toMatchObject({ data_item_name: 'I_e3', experiment_idx: 2, subexperiment_idx: 1, operation: 'min' })
    await points()[0].find('[aria-label="remove point"]').trigger('click')
    expect(lastDocument().data_items.map((item) => item.data_item_name)).toEqual(['I_e2', 'V_peak'])
  })

  it('places pasted points where the input is nearest their x, shows them, and applies them', async () => {
    mountSection(IV)
    await rows()[0].find('[aria-label="details"]').trigger('click')
    await paste(rows()[0], 'V,I\n-39.5,-1.1\n-20.2,-2.6\n0.4,-1.8\n30,-1')
    const preview = rows()[0].findAll('[data-testid="od-csv-preview"] tbody tr').map((row) => row.findAll('td').at(-1).text())
    expect(preview).toEqual(['Experiment 1, sub 2', 'Experiment 2, sub 2', 'Experiment 3, sub 2', 'no place where m/V_step is near 30'])
    await change(rows()[0], 'std of every point', '0.2')
    await rows()[0].findAll('button').find((button) => button.text() === 'Apply').trigger('click')
    const items = lastDocument().data_items
    expect(items.map((item) => [item.data_item_name, item.experiment_idx, item.value, item.std])).toEqual([
      ['I_e1', 0, -1.1, 0.2],
      ['I_e2', 1, -2.6, 0.2],
      ['I_e3', 2, -1.8, 0.2],
      ['V_peak', 1, 20, 1.5],
    ])
  })

  it('adds a time series and resamples a pasted one onto obs_dt', async () => {
    mountSection(IV)
    await wrapper.findAll('button').find((button) => button.text() === 'Add time series').trigger('click')
    expect(lastDocument().data_items[3]).toMatchObject({ data_type: 'series', value: [], plot_type: 'series' })
    await wrapper.setProps({ document: lastDocument() })
    const trace = rows()[2]
    expect(trace.find('[data-testid="od-series-summary"]').text()).toContain('No samples yet')
    await paste(trace, '0,0\n0.1,1\n0.2,4')
    expect(trace.find('[aria-label="obs_dt"]').element.value).toBe('0.1')
    await trace.findAll('button').find((button) => button.text() === 'Apply').trigger('click')
    expect(lastDocument().data_items[3]).toMatchObject({ value: [0, 1, 4], std: 1, obs_dt: 0.1 })
  })

  it('lists the points read-only, with no import', async () => {
    mountSection(IV, { columns: 'phlynx' })
    await rows()[0].find('[aria-label="details"]').trigger('click')
    expect(rows()[0].findAll('[data-testid="od-point-row"]')[1].text()).toContain('-2.5')
    expect(wrapper.find('input, select, textarea').exists()).toBe(false)
    expect(wrapper.findAll('button').some((button) => ['Paste', 'Add point'].includes(button.text()))).toBe(false)
  })
})

describe('DataItemsSection, data items from a CSV', () => {
  const IV = { protocol_info: { pre_times: [0, 0], sim_times: [[1, 2], [1, 2]], params_to_change: { 'm/V_step': [[-80, -40], [-80, 0]] } }, data_items: [PEAK] }

  it('adds a data item per row, sharing the variable, operation and unit chosen, where the input is nearest x', async () => {
    mountSection(IV)
    await wrapper.findAll('button').find((button) => button.text() === 'Import data items from CSV').trigger('click')
    const form = () => wrapper.find('[data-testid="od-new-figure"]')
    await form().findAll('button').find((button) => button.text() === 'Paste').trigger('click')
    await form().find('[aria-label="pasted CSV"]').setValue('V,I,sd\n-40,-1.2,0.1\n0.3,-0.4,0.05')
    await form().find('[aria-label="in sub-experiment"]').setValue('1')
    // Not before a variable is picked.
    expect(form().findAll('button').find((button) => button.text() === 'Add data items').attributes('disabled')).toBeDefined()
    wrapper.findAllComponents(VariableCell).at(-1).vm.$emit('update:modelValue', 'i_Na/i_Na')
    await wrapper.vm.$nextTick()
    await form().find('[aria-label="figure operation"]').setValue('min')
    await form().find('[aria-label="figure unit"]').setValue('nA')
    await form().findAll('button').find((button) => button.text() === 'Add data items').trigger('click')
    expect(lastDocument().data_items.slice(1)).toEqual([
      expect.objectContaining({ data_item_name: 'i_Na_min_e1', operands: ['i_Na/i_Na'], operation: 'min', unit: 'nA', value: -1.2, std: 0.1, experiment_idx: 0, subexperiment_idx: 1 }),
      expect.objectContaining({ data_item_name: 'i_Na_min_e2', value: -0.4, std: 0.05, experiment_idx: 1, subexperiment_idx: 1 }),
    ])
    expect(wrapper.find('[data-testid="od-new-figure"]').exists()).toBe(false)
  })
})

describe('DataItemsSection, rows placed in order', () => {
  it("puts rows in an experiment's sub-experiments when the protocol has no input to match and too few experiments", async () => {
    const document = { protocol_info: { pre_times: [0], sim_times: [[1, 1, 1]], params_to_change: {} }, data_items: [{ ...PEAK, experiment_idx: 0 }] }
    mountSection(document)
    await rows()[0].find('[aria-label="details"]').trigger('click')
    await rows()[0].findAll('button').find((button) => button.text() === 'Paste').trigger('click')
    await rows()[0].find('[aria-label="pasted CSV"]').setValue('1,10\n2,20\n3,30')
    const placed = () => rows()[0].findAll('[data-testid="od-csv-preview"] tbody tr').map((row) => row.findAll('td').at(-1).text())
    expect(placed()).toEqual(['Experiment 1, sub 1', 'Experiment 1, sub 2', 'Experiment 1, sub 3'])
    await rows()[0].find('[aria-label="in sub-experiment"]').setValue('0')
    expect(placed().at(-1)).toBe('no place left: these choices give 1 place for 3 rows')
  })
})

describe('DataItemsSection, a reference to divide by', () => {
  const vocabulary = readObsDataOptions({
    operations: ['mean', 'mean_over_reference'],
    operation_operands: { mean_over_reference: { names: ['x'], variadic: false } },
    operation_kwargs_schema: { mean_over_reference: [{ name: 'reference', default: null, type: 'string' }] },
  })
  const ratio = (sub, value) => ({ data_item_name: `I_rel_s${sub + 1}`, data_type: 'constant', unit: 'dimensionless', operands: ['i_Na/i_Na'], operation: 'mean_over_reference', value, std: 0.05, experiment_idx: 0, subexperiment_idx: sub })
  const RATIOS = { protocol_info: { pre_times: [0], sim_times: [[1, 1, 1]], params_to_change: {} }, data_items: [ratio(1, 0.8), ratio(2, 0.6)] }

  it("takes a number or an item's name in a kwarg of no default, operands or not", async () => {
    mountSection(RATIOS, { vocabulary })
    await rows()[0].find('[aria-label="details"]').trigger('click')
    const field = rows()[0].find('input[aria-label="reference"]')
    expect(field.attributes('list')).toBeDefined()
    await field.setValue('0.5')
    await field.trigger('change')
    expect(lastDocument().data_items.map((item) => item.operation_kwargs)).toEqual([{ reference: 0.5 }, { reference: 0.5 }])
  })

  it("shows and edits the item a user operation's number kwarg names", async () => {
    const ratioVocabulary = readObsDataOptions({
      operations: ['mean', 'ratio_to'],
      operation_operands: { ratio_to: { names: ['x'], variadic: false } },
      operation_kwargs_schema: { ratio_to: [{ name: 'denominator', default: 1, type: 'number' }] },
    })
    const post = { ...ratio(1, 1.5), operation: 'ratio_to', operation_kwargs: { denominator: 'mean pressure' } }
    mountSection({ ...RATIOS, data_items: [{ ...ratio(0, 12), data_item_name: 'mean pressure', operation: 'mean' }, post] }, { vocabulary: ratioVocabulary })
    await rows()[1].find('[aria-label="details"]').trigger('click')
    const field = rows()[1].find('input[aria-label="denominator"]')
    expect(field.element.value).toBe('mean pressure')
    expect(rows()[1].findAll('button').some((button) => button.text().startsWith('Make a reference for denominator'))).toBe(true)
    await field.setValue('other item')
    await field.trigger('change')
    expect(lastDocument().data_items[1].operation_kwargs).toEqual({ denominator: 'other item' })
    await field.setValue('2')
    await field.trigger('change')
    expect(lastDocument().data_items[1].operation_kwargs).toEqual({ denominator: 2 })
  })

  it("shows a name set in a number kwarg of CA's own operation, where a number box would be empty", async () => {
    const item = { ...ratio(1, 1), operation: 'max_in_range', operation_kwargs: { start_frac: 'mean pressure' } }
    mountSection({ ...RATIOS, data_items: [item] })
    await rows()[0].find('[aria-label="details"]').trigger('click')
    expect(rows()[0].find('input[aria-label="start_frac"]').element.value).toBe('mean pressure')
    expect(rows()[0].find('input[aria-label="end_frac"]').attributes('type')).toBe('number')
  })

  it('makes a reference of weight 0 and sets every point to it', async () => {
    mountSection(RATIOS, { vocabulary })
    await rows()[0].find('[aria-label="details"]').trigger('click')
    await rows()[0].findAll('button').find((button) => button.text().startsWith('Make a reference for reference')).trigger('click')
    expect(rows()[0].find('[aria-label="reference operation"]').element.value).toBe('mean')
    await rows()[0].findAll('button').find((button) => button.text() === 'Add reference').trigger('click')
    expect(lastDocument().data_items.map((item) => [item.data_item_name, item.weight, item.operation_kwargs])).toEqual([
      ['I_rel_s2_ref', 0, undefined],
      ['I_rel_s2', undefined, { reference: 'I_rel_s2_ref' }],
      ['I_rel_s3', undefined, { reference: 'I_rel_s2_ref' }],
    ])
  })
})

describe('DataItemsSection, a reference for one of several kwargs', () => {
  it('names the kwarg in the button when there is one, else picks it in the form', async () => {
    const vocabulary = readObsDataOptions({
      operations: ['mean', 'ratio'],
      operation_operands: { ratio: { names: ['x'], variadic: false } },
      operation_kwargs_schema: { ratio: [{ name: 'numerator', default: null, type: 'string' }, { name: 'denominator', default: null, type: 'string' }] },
    })
    const item = { data_item_name: 'r', data_type: 'constant', unit: 'dimensionless', operands: ['i_Na/i_Na'], operation: 'ratio', value: 1, std: 1 }
    mountSection({ protocol_info: { pre_times: [0], sim_times: [[1, 1]], params_to_change: {} }, data_items: [item] }, { vocabulary })
    await rows()[0].find('[aria-label="details"]').trigger('click')
    const button = rows()[0].findAll('button').find((entry) => entry.text().startsWith('Make a reference'))
    expect(button.text()).toBe('Make a reference…')
    await button.trigger('click')
    expect(rows()[0].findAll('[aria-label="reference kwarg"] option').map((option) => option.text())).toEqual(['numerator', 'denominator'])
  })
})
