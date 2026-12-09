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
  experiment: 'experiment_idx: the experiment it was measured in, counting from 0.',
  subexperiment: 'subexperiment_idx: the sub-experiment of that experiment, counting from 0. The operation looks only within it.',
  operands: 'The model variables the operation reads, as component/variable.',
  traceName: 'trace_name_for_plotting: the label of its line on plots.',
  unit: 'The unit of the value and std.',
  weight: 'How much the item counts in the calibration cost, relative to the others.',
  cost: 'cost_type: how the difference between the model and the value is scored in calibration.',
  plot: 'plot_type: how CUFLynx draws the item next to the model.',
  operationKwargs: "Settings for the operation, such as the window it looks in.",
  dataReference: 'Where the data came from: a citation, DOI or dataset.',
  comment: 'A note about the item. Not used in a run.',
}

// A prediction item's fields, by their column key (PREDICTION_ITEM_COLUMNS).
export const PREDICTION_ITEM_HELP = {
  variable: 'The model variable to record (operands), as component/variable.',
  unit: 'The unit to show its values in.',
  traceName: 'trace_name_for_plotting: the label of its line on plots.',
  experiment: 'experiment_idx: the experiment to record it in, counting from 0.',
  subexperiment: 'subexperiment_idx: the sub-experiment to record it over, counting from 0. (last) is the experiment’s last.',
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
  subexperiment: 'The sub-experiment to read the input’s value in, counting from 0.',
  series: 'Splits the points into one line for each value of this input. (none) joins them in one line.',
  input: 'The parameter, as protocol_info sets it, to plot.',
  output: 'The model variable to plot with it.',
  experiments: 'The experiments to draw it for.',
}
