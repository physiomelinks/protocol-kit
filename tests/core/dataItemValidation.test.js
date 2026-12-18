import { describe, expect, it } from 'vitest'

import { checkDataItemReferences, findCloseMatches, findPlotLabelProblem, readDataItemsAsCircAutogen, validateDataItems } from '../../src/core/dataItemValidation.js'
import { DATA_ITEM_OPERATIONS, DATA_ITEM_VOCABULARY, readObsDataOptions } from '../../src/core/dataItemVocabulary.js'

const PROTOCOL_INFO = { pre_times: [0, 0], sim_times: [[1, 2], [3]], params_to_change: {} }
const PEAK = { data_item_name: 'V_peak', data_type: 'constant', unit: 'mV', operands: ['membrane/V'], operation: 'max', value: 20, std: 1.5 }

/**
 * Checks data items in a document with the protocol_info above.
 *
 * @param {Array<Object>} dataItems
 * @param {Object} [rest] - Other keys of the document.
 * @returns {Object} As validateDataItems gives.
 */
const check = (dataItems, rest = {}) => validateDataItems({ protocol_info: PROTOCOL_INFO, ...rest, data_items: dataItems })

describe('validateDataItems', () => {
  it('finds nothing wrong with good items, or with none', () => {
    expect(check([PEAK, { ...PEAK, data_item_name: 'V_min', operation: 'min' }]).errors).toEqual([])
    expect(validateDataItems({ protocol_info: PROTOCOL_INFO })).toEqual({ errors: [], warnings: [], itemErrors: [], itemWarnings: [], sharedErrors: [] })
  })

  it('takes a plot_type list, as circulatory_autogen #804 does', () => {
    expect(check([{ ...PEAK, plot_type: ['horizontal', 'pooled'] }]).errors).toEqual([])
    expect(check([{ ...PEAK, plot_type: 'pooled_vs_exp_name' }]).errors).toEqual([])
    expect(check([{ ...PEAK, plot_type: [] }]).itemErrors[0]).toEqual([
      "Invalid data_item value types:\nrow 0, column 'plot_type': expected (<class 'str'>,), got <class 'list'>",
    ])
  })

  it('refuses the older plot types and unknown ones, as circulatory_autogen #890 does', () => {
    const older = (types) => `obs_data has items with the older plot_type ${types}, which libcuflynx no longer reads. Change to the new name "pooled".`
    const { itemErrors } = check([{ ...PEAK, plot_type: 'separate_vs_subexp' }, { ...PEAK, data_item_name: 'b', plot_type: ['horizontal', 'separate_vs_params_to_change'] }, { ...PEAK, data_item_name: 'c' }])
    expect(itemErrors).toEqual([[older('separate_vs_subexp')], [older('separate_vs_params_to_change')], []])
    expect(readDataItemsAsCircAutogen({ data_items: [{ ...PEAK, plot_type: ['separate_vs_subexp', 'separate_vs_params_to_change'] }] }).error).toBe(older('separate_vs_params_to_change, separate_vs_subexp'))
    // Only data_items, after the checks CA's obs_data schema makes, as check_older_plot_types runs.
    const predictions = { prediction_items: [{ data_item_name: 'p', plot_type: 'separate_vs_subexp' }], input_items: [{ plot_type: 'separate_vs_subexp' }] }
    expect(check([PEAK], predictions).errors).not.toContain(older('separate_vs_subexp'))
    expect(readDataItemsAsCircAutogen({ protocol_info: PROTOCOL_INFO, data_items: [PEAK], ...predictions }).error).toBe("Unknown keys in prediction_items[0] not in schema: ['plot_type']")
    expect(readDataItemsAsCircAutogen({ data_items: [{ ...PEAK, plot_type: 'separate_vs_subexp', std: 'wide' }] }).error).toMatch(/^Invalid data_item value types:\nrow 0, column 'std'/)
    expect(check([{ ...PEAK, plot_type: 'separate_vs_subexp', colour: 'red' }]).itemErrors[0]).toEqual(["Unknown data_item keys not in schema: ['colour']"])
    expect(check([{ ...PEAK, plot_type: 'separate_vs_subexp', data_type: 'scalar' }]).itemErrors[0][0]).toMatch(/^Unknown data_item data_type/)
    // A constant's ground truth is CA's to check after its schema, so after the older plot types.
    expect(readDataItemsAsCircAutogen({ data_items: [{ ...PEAK, plot_type: 'separate_vs_subexp', value: null }] }).error).toBe(older('separate_vs_subexp'))
    expect(check([{ ...PEAK, plot_type: ['horizontal', 'sideways'] }]).errors).toEqual([
      "data_item 'V_peak' has plot_type 'sideways', which is not one of horizontal, vertical, vertical_from_subexp_start, horizontal_from_min, series, frequency, pooled, pooled_vs_exp_name.",
    ])
    for (const plot_type of ['vertical_from_subexp_start', 'None', null]) expect(check([{ ...PEAK, plot_type }]).errors).toEqual([])
  })

  it('refuses a plot_vs that is no params_to_change entry, or two in one pooled figure, as circulatory_autogen #817 does', () => {
    const protocol = { protocol_info: { ...PROTOCOL_INFO, params_to_change: { 'b/k': [[1, 2], [3]], 'a/g': [[1, 2], [3]] } } }
    const first = { ...PEAK, experiment_idx: 0 }
    const other = { ...PEAK, data_item_name: 'V_peak_2', experiment_idx: 1 }
    expect(check([{ ...first, plot_vs: 'a/g' }, { ...other, plot_vs: null }], protocol).errors).toEqual([])
    expect(check([{ ...PEAK, plot_vs: 'a/x' }], protocol).errors).toEqual([
      "data_item 'V_peak' has plot_vs 'a/x', which is not a params_to_change entry of protocol_info (a/g, b/k).",
    ])
    expect(check([{ ...PEAK, plot_vs: 'a/x' }]).errors).toEqual([
      "data_item 'V_peak' has plot_vs 'a/x', which is not a params_to_change entry of protocol_info (it has none).",
    ])
    expect(check([{ ...first, plot_vs: 'a/g' }, { ...other, plot_vs: 'b/k' }], protocol).sharedErrors).toEqual([
      "data_items 'V_peak' and 'V_peak_2' share the label 'membrane/V (max)', so they are drawn on one pooled figure, but name different " +
        "plot_vs ('a/g', 'b/k'); give them the same one.",
    ])
    expect(check([{ ...first, plot_vs: 'a/g' }, { ...other, operation: 'min', plot_vs: 'b/k' }], protocol).errors).toEqual([])
  })

  it("gives each item CA's own error, and goes on to the next", () => {
    const { itemErrors, errors } = check([{ ...PEAK, unit: 1 }, { ...PEAK, data_item_name: 'b', data_type: 'scalar' }])
    expect(itemErrors[0]).toEqual(["Invalid data_item value types:\nrow 0, column 'unit': expected (<class 'str'>,), got <class 'int'>"])
    expect(itemErrors[1]).toEqual(["Unknown data_item data_type(s) ['scalar']. Valid data_types: ['constant', 'series', 'frequency']."])
    expect(errors).toHaveLength(2)
  })

  it('refuses an experiment or sub-experiment the protocol has not', () => {
    const { itemErrors } = check([
      { ...PEAK, experiment_idx: 2, subexperiment_idx: 0 },
      { ...PEAK, data_item_name: 'b', experiment_idx: 1, subexperiment_idx: 1 },
    ])
    expect(itemErrors).toEqual([
      ["data_items[0] ('V_peak'): experiment_idx 2 is not an experiment of protocol_info, which has 2."],
      ["data_items[1] ('b'): subexperiment_idx 1 is not a sub-experiment of experiment 1, which has 1."],
    ])
  })

  it("checks operation_kwargs and cost_kwargs against CA's funcs", () => {
    const { itemErrors } = check([
      { ...PEAK, operation: 'max_in_range', operation_kwargs: { star_frac: 0.1 } },
      { ...PEAK, data_item_name: 'b', cost_type: 'gaussian_MLE_robust', cost_kwargs: { std: 1 } },
    ])
    expect(itemErrors[0][0]).toMatch(/^Invalid 'operation_kwargs' key 'star_frac' in data_item 'V_peak'.* Did you mean 'start_frac'\?/)
    expect(itemErrors[1]).toEqual([
      "Invalid 'cost_kwargs' key 'std' in data_item 'b': 'std' is supplied by circulatory_autogen from the obs data and must not be set here. Set the data_item's own 'std' field instead.",
    ])
  })

  it('checks cost_kwargs against the default cost when an item names none', () => {
    expect(check([{ ...PEAK, cost_kwargs: { tolerance: 1 } }]).itemErrors[0][0]).toMatch(/cost func 'gaussian_MLE' has no parameter 'tolerance'/)
  })

  it('warns of an operation or cost func CA has not, and of kwargs with no operation', () => {
    const { itemWarnings, errors } = check([
      { ...PEAK, operation: 'mine', cost_type: 'yours' },
      { ...PEAK, data_item_name: 'b', operation: 'None', operation_kwargs: { a: 1 } },
    ])
    expect(errors).toEqual([])
    expect(itemWarnings).toEqual([
      [
        "data_items[0] ('V_peak'): circulatory_autogen has no operation 'mine' of its own; it needs an operation func of that name.",
        "data_items[0] ('V_peak'): circulatory_autogen has no cost func 'yours' of its own; it needs a cost func of that name.",
      ],
      ["data_items[1] ('b') has operation_kwargs but no operation, so circulatory_autogen doesn't use them. Name the operation, or drop operation_kwargs."],
    ])
  })

  it("takes the host's vocabulary, its own funcs included", () => {
    const vocabulary = readObsDataOptions({ operations: ['max', 'mine'], operation_operands: { mine: { names: ['x'], variadic: false } } })
    expect(validateDataItems({ protocol_info: PROTOCOL_INFO, data_items: [{ ...PEAK, operation: 'mine' }] }, { vocabulary }).warnings).toEqual([])
  })

  it("refuses a constant's std of 0, but not one scored against a distribution", () => {
    expect(check([{ ...PEAK, std: 0 }]).itemErrors[0]).toEqual(["data_items[0] ('V_peak'): every 'std' entry must be finite and > 0, got 0."])
    expect(check([{ ...PEAK, std: 0, cost_type: 'kernel_density_estimation', prob_dist_params: { samples: [1] } }]).errors).toEqual([])
  })

  it('refuses names repeated across data and prediction items, once for all', () => {
    const { sharedErrors, itemErrors } = check([PEAK, PEAK], { prediction_items: [{ data_item_name: 'V_peak', operands: ['membrane/V'], unit: 'mV' }] })
    expect(itemErrors).toEqual([[], []])
    expect(sharedErrors).toHaveLength(1)
    expect(sharedErrors[0]).toMatch(/^Duplicate 'data_item_name' in obs_data: 'V_peak' x3 \(in data_items, prediction_items\)/)
  })

  it('refuses what CA refuses of the items together: an index on some items only', () => {
    expect(check([{ ...PEAK, experiment_idx: 1 }, { ...PEAK, data_item_name: 'b' }]).sharedErrors[0]).toMatch(/^Invalid data_item value types:\nrow 0, column 'experiment_idx'/)
  })

  it('refuses data_items that are not a list', () => {
    expect(validateDataItems({ data_items: {} }).sharedErrors).toEqual(["data_items must be a list of dict entries, got <class 'dict'>"])
  })
})

describe('checkDataItemReferences', () => {
  const difference = (name, from, to, rest = {}) => ({ ...PEAK, data_item_name: name, operands: [], operation: 'calculate_two_observable_difference', operation_kwargs: { subtract_from: from, subtract_this: to }, ...rest })

  it('passes references to items computed earlier, in an earlier segment or before it in the same', () => {
    expect(checkDataItemReferences([PEAK, { ...PEAK, data_item_name: 'V_min', operation: 'min' }, difference('d', 'V_peak', 'V_min')])).toEqual([])
    expect(checkDataItemReferences([difference('d', 'V_peak', 'V_peak', { experiment_idx: 1 }), { ...PEAK, experiment_idx: 0 }])).toEqual([])
  })

  it('refuses one to an item computed later, or not computed at all', () => {
    const errors = checkDataItemReferences([difference('d', 'V_peak', 'V_peak'), PEAK, { ...PEAK, data_item_name: 'raw', operation: null }, difference('e', 'raw', 'raw')])
    expect(errors.map(({ index }) => index)).toEqual([0, 3])
    expect(errors[0].error).toMatch(/^data_item 'd': 'operation_kwargs' key 'subtract_from' references data_item 'V_peak', which has not been computed yet\..* Move 'V_peak' before 'd'\.$/)
  })

  it('leaves alone a string naming no item', () => {
    expect(checkDataItemReferences([{ ...PEAK, operation: 'max_in_range', operation_kwargs: { start_frac: '0.5' } }])).toEqual([])
  })
})

describe('findCloseMatches', () => {
  it("finds the words close to one, as difflib's get_close_matches does", () => {
    expect(findCloseMatches('star_frac', ['start_frac', 'end_frac', 'x'])).toEqual(['start_frac'])
    expect(findCloseMatches('apple', ['ape', 'apple', 'peach', 'puppy'])).toEqual(['apple', 'ape'])
    expect(findCloseMatches('zzz', ['start_frac'])).toEqual([])
  })
})

describe('readObsDataOptions', () => {
  it("reads CUFLynx's options, leaving out the combining cost funcs, and falls back on CA #536's", () => {
    const vocabulary = readObsDataOptions({
      operations: ['max', 'mine'],
      operation_operands: { mine: { names: ['t', 'V'], variadic: false } },
      operation_kwargs_schema: { mine: [{ name: 'threshold', default: 0, type: 'integer' }] },
      cost_types: ['MSE', 'additive', 'custom'],
      cost_func_metadata: { custom: { is_MLE: true } },
      default_cost_type: 'MSE',
      data_types: ['constant', 'series', 'frequency', 'prob_dist'],
    })
    expect(vocabulary.operations.map(({ name, operands }) => [name, operands])).toEqual([
      ['max', ['x']],
      ['mine', ['t', 'V']],
    ])
    // A user operation's number may be another item's name too.
    expect(vocabulary.operations[1].kwargs).toEqual([{ name: 'threshold', default: 0, type: 'number_or_data_item' }])
    expect(vocabulary.costTypes.map(({ name, isMLE, acceptsAny }) => [name, isMLE, acceptsAny])).toEqual([
      ['MSE', false, true],
      ['custom', true, true],
    ])
    expect(vocabulary.defaultCostType).toBe('MSE')
    expect(vocabulary.dataTypes).toEqual(['constant', 'series', 'frequency'])
    expect(readObsDataOptions(null)).toBe(DATA_ITEM_VOCABULARY)
  })

  it("keeps a number of CA's own operations a number", () => {
    const vocabulary = readObsDataOptions({ operations: ['max_in_range'], operation_kwargs_schema: { max_in_range: [{ name: 'start_frac', default: 0, type: 'number' }] } })
    expect(DATA_ITEM_OPERATIONS.some(({ name }) => name === 'max_in_range')).toBe(true)
    expect(vocabulary.operations[0].kwargs).toEqual([{ name: 'start_frac', default: 0, type: 'number' }])
  })

  it('reads a kwarg CUFLynx calls a string for its None default: a number or an item, or an item for no operands', () => {
    const vocabulary = readObsDataOptions({
      operations: ['AHP_minus_steady_state_min', 'difference', 'labelled'],
      operation_operands: { difference: { names: [], variadic: false } },
      operation_kwargs_schema: {
        AHP_minus_steady_state_min: [{ name: 'spike_min_thresh', default: null, type: 'string' }],
        difference: [{ name: 'subtract_from', default: null, type: 'data_item' }, { name: 'other', default: null, type: 'string' }],
        labelled: [{ name: 'label', default: 'peak', type: 'string' }, { name: 'is_on', default: true, type: 'boolean' }],
      },
    })
    expect(vocabulary.operations.map(({ kwargs }) => kwargs.map(({ name, type }) => [name, type]))).toEqual([
      [['spike_min_thresh', 'number_or_data_item']],
      [
        ['subtract_from', 'data_item'],
        ['other', 'data_item'],
      ],
      [
        ['label', 'string'],
        ['is_on', 'boolean'],
      ],
    ])
    expect(vocabulary.operations[0].kwargs).toEqual(DATA_ITEM_OPERATIONS.find(({ name }) => name === 'AHP_minus_steady_state_min').kwargs)
  })
})

describe('findPlotLabelProblem', () => {
  const item = { data_item_name: 'r', data_type: 'constant', unit: 'u', operands: ['Katp_SS/I_Katp'], operation: 'max', value: 1, std: 1 }

  it("says when CA can't label an item's plots, from its trace label or, without one, its first operand", () => {
    expect(findPlotLabelProblem(item)).toMatch(/labels its plots 'Katp_SS\/I_Katp'.*set its trace label \(in its details\)/)
    expect(findPlotLabelProblem({ ...item, trace_name_for_plotting: 'I_Katp rel' })).toBeNull()
    expect(findPlotLabelProblem({ ...item, trace_name_for_plotting: 'I_Katp_rel_x' })).toMatch(/^Its trace label 'I_Katp_rel_x' has more than one underscore/)
    expect(findPlotLabelProblem({ ...item, operands: [], data_item_name: 'a_b_c' })).toMatch(/'a_b_c'/)
    expect(validateDataItems({ data_items: [item] }).itemWarnings[0].some((message) => message.includes('trace label'))).toBe(true)
  })
})
