/**
 * What each section and field of the obs_data editor means, in plain words, for its headings and tooltips. The raw
 * keys stay as the headings and column names, as they are what obs_data.json and circulatory_autogen call them.
 */

// Each section's key: a short line shown under its heading, and more in its tooltip.
export const SECTION_HELP = {
  protocol_info: {
    summary: 'How the model is run',
    detail:
      'The experiments to run the model through. Each is a series of sub-experiments of set lengths, after an optional warm-up, and sets parameters (params_to_change) to a value or a shape in each sub-experiment.',
  },
  data_items: {
    summary: 'Measured data to compare the model with',
    detail:
      'Measurements from the lab: each a value and its std, of a model variable or a feature of it (operation) over one sub-experiment of one experiment. Calibration (CUFLynx) fits the parameters so the model matches them.',
  },
  prediction_items: {
    summary: 'Model outputs to record after a run',
    detail:
      "What to take from each run: a variable's trace, or a feature of it (operation), such as its peak, over one sub-experiment. Nothing is fitted to them; they are the model's predictions to plot. Items marked obs also carry held-out data to validate against.",
  },
  prediction_plots: {
    summary: 'Figures drawn from the prediction items',
    detail:
      'Plots across experiments, such as an I–V curve: a group of prediction items (by item label) against another group or an input. Or a model output with an input, over time or against it, in each experiment.',
  },
}

// A data item's fields, by their column key (DATA_ITEM_COLUMNS).
export const DATA_ITEM_HELP = {
  name: 'data_item_name: what the item is called. Unique across data and prediction items.',
  value: 'The measured value.',
  std: 'The standard deviation of the measurement: how far from the value the model may be. A smaller std makes the item count for more.',
  operation: 'How the model output becomes one number to compare with the value, such as its max or mean over the sub-experiment. (none) compares the variable as it is.',
  experiment: 'experiment_idx: the experiment it was measured in, as the timeline names it.',
  subexperiment: 'subexperiment_idx: the sub-experiment of that experiment, numbered from 1 as on the timeline, with its window after the warm-up. The operation looks only within it.',
  operands: 'The model variables the operation reads, as component/variable.',
  traceName: 'trace_name_for_plotting: the label of its line on plots.',
  unit: 'The unit of the value and std.',
  weight: 'How much the item counts in the calibration cost, relative to the others.',
  cost: 'cost_type: how the difference between the model and the value is scored in calibration.',
  plot: 'plot_type: how CUFLynx draws the item next to the model: on its trace (horizontal, vertical), or pooled, on one figure with every item of its label, whatever its experiment.',
  plotVs: 'plot_vs: the protocol input (params_to_change) on the x axis of the pooled figure. (automatic) takes the first one that varies between its points. Items of one label share it.',
  operationKwargs: "Settings for the operation, such as the window it looks in.",
  dataReference: 'Where the data came from: a citation, DOI or dataset.',
  comment: 'A note about the item. Not used in a run.',
}

// A figure of data items: the points read from one plot, which CA draws together (those sharing an
// item_name_for_plotting). Each point is a data item of its own in obs_data.
export const FIGURE_HELP = {
  figure: 'The data items read from one figure, which CA plots together: the pooled ones sharing an item_name_for_plotting. What they share is edited once here; each point is still its own data item in obs_data.',
  points: "Each point's place (experiment and sub-experiment), value and std. Each is a data item of its own in obs_data, named for its place unless you name it.",
  csv: 'A CSV of x, value and optionally std, a row per point, with or without a header: x is the value of a protocol input, such as the step voltage, and each row goes where that input is nearest to it.',
  seriesCsv: "A CSV of t, value and optionally std, with t from the start of the sub-experiment: it is resampled to even steps of obs_dt, as CA compares sample k with the model at k·obs_dt.",
  newFigure: 'Add many data items at once, such as the points of an I–V curve: pick the variable and operation they share, then give a CSV of x, value[, std], one data item per row.',
  reference:
    "Add a data item the points' operation reads through this kwarg, such as the mean of the output in a reference sub-experiment to divide by: weight 0, so it isn't scored, and set on every point at once. One is made per experiment the points are in.",
  input: "The protocol input (params_to_change) that the CSV's x is the value of. Each row goes in the experiment, and sub-experiment, where that input is nearest to x. Or put rows in experiments by their order.",
}

// A prediction item's fields, by their column key (PREDICTION_ITEM_COLUMNS).
export const PREDICTION_ITEM_HELP = {
  variable: 'The model variable to record (operands), as component/variable.',
  unit: 'The unit to show its values in.',
  traceName: 'trace_name_for_plotting: the label of its line on plots.',
  experiment: 'experiment_idx: the experiment to record it in, as the timeline names it.',
  subexperiment: 'subexperiment_idx: the sub-experiment to record it over, numbered from 1 as on the timeline, with its window after the warm-up. (last) is the experiment’s last.',
  operation: "(none) records the variable's whole trace. An operation makes it one number over the sub-experiment, such as its peak, to plot across experiments.",
  name: 'data_item_name: what the item is called. Left empty, it is named after its variable.',
  itemName: 'item_name_for_plotting: a group name. Items sharing it are plotted together, and prediction plots name groups by it.',
  operationKwargs: 'Settings for the operation, such as the window it looks in.',
}

// A prediction plot's fields.
export const PREDICTION_PLOT_HELP = {
  name: 'The plot’s title.',
  kind: 'What it plots: a feature across experiments (against another feature or an input), or a model output with an input in each experiment.',
  settings: 'What goes on each axis, by kind.',
  y: 'The group of prediction items (their item label) on the y axis: one point for each experiment.',
  x: 'The group of prediction items (their item label) on the x axis.',
  xInput: 'The parameter, as protocol_info sets it, whose value in each experiment goes on the x axis.',
  subexperiment: 'The sub-experiment to read the input’s value in, numbered from 1 as on the timeline.',
  series: 'Splits the points into one line for each value of this input. (none) joins them in one line.',
  input: 'The parameter, as protocol_info sets it, to plot.',
  output: 'The model variable to plot with it.',
  experiments: 'The experiments to draw it for.',
}

// What a window is, for the operations that take one.
const WINDOW = 'in a window of the sub-experiment (start_frac to end_frac, as fractions of it)'

// What each of CA's operations gives, by name (its operation_funcs_user.py). A peak, spike or action potential is
// found by height (spike_min_thresh) and, where it takes one, spacing (distance).
export const OPERATION_HELP = {
  AHP_minus_steady_state_min: 'How much deeper the first afterhyperpolarisation trough is than the steady-state minimum.',
  E_A_ratio: 'The height of the first peak over the second’s (an E/A ratio), with T the cycle’s period.',
  V_plateau: 'The mean voltage of the plateau between action potentials, once the afterhyperpolarisation has recovered.',
  abs_diff_start_to_last_quarter: 'How far the mean of the last quarter is from the first value, as an absolute difference.',
  addition: 'x1 + x2.',
  calc_AHP_duration: 'How long the afterhyperpolarisation takes to recover by half, averaged over the action potentials.',
  calc_min_peak: 'The height of the lowest peak.',
  calc_min_to_max_period_diff: 'The longest interval between peaks minus the shortest.',
  calc_spike_count_windowed: `The number of spikes ${WINDOW}.`,
  calc_spike_frequency_windowed: `Spikes per second ${WINDOW}.`,
  calc_spike_period: 'The mean interval between peaks.',
  calculate_two_observable_difference: 'One item’s value minus another’s: subtract_from − subtract_this, each naming an item.',
  division: 'x1 / x2.',
  first_minus_second_over_third_in_range: '(first − second) / third.',
  first_peak_time: 'The time of the first peak, from the start of the warm-up.',
  first_peak_time_from_subexp_start: 'The time of the first peak, from the start of the sub-experiment.',
  first_period: 'The interval between the first two peaks.',
  max: 'The largest value.',
  max_first_half: 'Despite its name, the smallest value in the first half: CA’s function takes the minimum.',
  max_in_range: `The largest value ${WINDOW}.`,
  max_minus_mean_in_range: `The largest value minus the mean, ${WINDOW}.`,
  max_minus_min: 'The largest value minus the smallest.',
  max_minus_min_divided_by_mean_in_range: `(largest − smallest) / mean, ${WINDOW}.`,
  max_minus_min_in_range: `The largest value minus the smallest, ${WINDOW}.`,
  max_minus_min_over_mean_in_range: `(largest − smallest) / mean, ${WINDOW}.`,
  mean: 'The mean value.',
  mean_AP_threshold: 'The mean action-potential threshold: where dV/dt first exceeds dV_dt_thresh before each spike.',
  mean_in_range: `The mean value ${WINDOW}.`,
  mean_in_range_fraction_change_from_initial: `The change of the mean ${WINDOW} from the first value, as a fraction of it.`,
  mean_in_range_fraction_change_from_initial_range: `The change of the mean ${WINDOW} from the mean of the start (up to init_range_end_frac), as a fraction of it.`,
  mean_in_range_minus_initial: `The mean ${WINDOW}, minus the first value.`,
  mean_peak_to_trough_time: 'The mean time from each action potential’s peak to its trough.',
  min: 'The smallest value.',
  min_between_first_two_spikes: 'The trough between the first two spikes.',
  min_in_range: `The smallest value ${WINDOW}.`,
  min_period: 'The shortest interval between peaks.',
  multiplication: 'x1 × x2.',
  peak_times: 'The time of every peak.',
  second_period: 'The interval between the second and third peaks.',
  steady_state_avg: 'The mean of the second half, once the model has settled.',
  steady_state_min: 'The smallest value of the second half, once the model has settled.',
  subtraction: 'x1 − x2.',
}

/**
 * Describes an operation for its tooltip.
 *
 * @param {string} name - '' for none.
 * @param {string} [none] - What no operation does.
 * @returns {string} Its description, or its name alone for one OPERATION_HELP hasn't (a host's own).
 */
export const describeOperation = (name, none = 'The variable as it is.') => (!name ? none : (OPERATION_HELP[name] ?? name))
