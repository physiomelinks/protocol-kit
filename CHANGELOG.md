# Changelog

## Unreleased

## 0.6.8 (2026-12-23)

- The data items an editor can't edit (a frequency, an operation the vocabulary hasn't, a series read from files) are
  listed by name with a remove button; they were only counted. `listItemsInNoFigure` replaces `countItemsInNoFigure`.

## 0.6.7 (2026-12-18)

- The older plot types are refused where circulatory_autogen #890 refuses them: after the checks its obs_data schema
  makes (unknown keys, missing keys, value types, data types) and before a missing ground truth, in data_items only:
  an item's schema errors show before this one, and a prediction item's plot_type is refused as a key CA's schema has
  not.

## 0.6.6 (2026-12-18)

- A user operation's number kwarg, such as a ratio's `denominator` of default 1, takes another data item's name too, as
  circulatory_autogen resolves one: the editor shows the name, and offers to make a reference. A name set in a number
  kwarg of circulatory_autogen's own operation shows as well; both boxes were empty (CUFLynx #604).
- `listDataFigures` groups only the constants drawn pooled. Others sharing a name, such as a pre and a post value
  drawn on their own traces, each have a row (CUFLynx #604).

## 0.6.5 (2026-12-18)

- `pooled` and `pooled_vs_exp_name` (circulatory_autogen #817) replace the plot types `separate_vs_subexp` and
  `separate_vs_params_to_change`, which no CA release read: one figure of every constant of a label, whatever its
  experiment, against an input that varies or against the experiment. `POOLED` and `POOLED_VS_EXP_NAME` replace
  `SEPARATE_VS_SUBEXP` and `SEPARATE_VS_PARAMS_TO_CHANGE`, and `subexpInput` is gone.
- `separate_vs_subexp` and `separate_vs_params_to_change` are refused with circulatory_autogen #890's message, naming
  `pooled`, and any other unknown plot_type with the valid ones. `vertical_from_subexp_start` is one.
- A data item's `plot_vs` names the `params_to_change` entry its pooled figure is drawn against. Rows read and write it
  (`plotVs`), the editor offers it where an item is pooled and sets it on every point of the figure, and one that is no
  `params_to_change` entry, or two in one figure, get CA's own errors.
- A data item's `plot_type` may be a list of types (circulatory_autogen #804): CA draws the item once per type, so a
  constant can sit on its trace and on a pooled figure. Rows read and write a list (`readPlotType`), and the editor's
  plot_type box offers "several types" with a tick box per type.
- An explicit null `plot_type` is read as no marker, as CA reads it, not as the default.
- `resolvePlotTypes(document)` gives every data item's plot types at once, as CA's parser does.
- `defaultPlotType(row, document, plotTypes)` gives the plot types CA's parser gives an item with none set
  (`resolved_plot_types`, Q-0383), and the editor shows them in the box's "(default)" option rather than writing them.
  A constant's unit is its trace's when it is that of a series item on the same first operand, else when its
  operation keeps its operand's units (`SAME_SCALE_OPERATIONS`) or it has none. In another unit it is pooled only; in
  its trace's unit it is on the trace, and pooled too when another constant has its label. It no longer reads model
  units: its second argument was the model's variables, and is now the obs_data document.

## 0.6.4 (2026-12-15)

- A series whose values are in files (`t_path` and `value_path`) has its ground truth: circulatory_autogen loads its
  `value` from them before checking, so the port no longer reports it as missing `value`.

## 0.6.3 (2026-12-10)

- `separate_vs_params_to_change` is a plot type (circulatory_autogen #793): the separate figure against the value a
  `params_to_change` entry sets in each sub-experiment (`subexpInput`, CA's rule). `defaultPlotType` takes the
  document's `protocol_info` and chooses it over `separate_vs_subexp` when the item's experiment has such an entry.
- An empty data_items, prediction_items or prediction_plots section gives a short example of what goes there, such as
  "Record a variable, such as the membrane potential, to see it after a run."
- `separate_vs_subexp` is a plot type (circulatory_autogen #784): a constant drawn on a figure of its own, one point
  per sub-experiment. A constant with no plot_type takes it when its unit or variable is edited so its unit differs
  from its variable's, if the host's vocabulary offers it (`defaultPlotType`, the rule CUFLynx fills a document by).
  A new data item has no plot_type (CA's default, horizontal), so the rule can apply to it.

## 0.6.2 (2026-12-10)

- Each section's heading says what it holds in plain words after its raw key, with more in an info button's tooltip
  (`SECTION_HELP`). Each column and field name has a tooltip saying what it means (`DATA_ITEM_HELP`,
  `PREDICTION_ITEM_HELP`, `PREDICTION_PLOT_HELP`).
- A variable's `component/variable` name, in a cell, a read-only operand or the search list, is cut from its component
  first, so the variable's own name stays in view (`VariableName`). The search list is at least 26rem wide, and a
  variable's search box shows its own name, not its full one, as placeholder.
- The exp and sub of data and prediction items are labelled as the timeline names them: an experiment by its label,
  a sub-experiment by its number from 1 and its window ("2 · 50–250 s"). The items keep their indices from 0.
- Each operation is described (`OPERATION_HELP`, `describeOperation`): in its dropdown's tooltip, and atop an item's
  details, which open when an operation with settings is chosen.
- "Add prediction plot", disabled while there is nothing to plot, says why.
- Prediction items no longer warn that an operation or a sub-experiment needs circulatory_autogen #536: libcuflynx
  0.8.0, which CUFLynx requires, takes them. `findPredictionItemLimits` is gone.

- Data items plotted together (those sharing an `item_name_for_plotting`, by default the trace name and operation)
  are one row in the editor, such as the points of an I–V curve: what they share is edited once, for each of them, and
  their details open on a table of their points (place, value, std, name), with Add point. obs_data is unchanged:
  each point is its own data item. A lone item is the row it was.
- Points come from a CSV, a file or pasted: `x, value[, std]` rows, each put in the experiment and sub-experiment
  where a protocol input is nearest its x, or, with no input, in order through the experiments or one experiment's
  sub-experiments. A preview shows where each row goes, and why a row goes nowhere. "Import data items from CSV", under
  the list, makes a whole set at once from the variable, operation and unit they share.
- A series with its values in the file is a row too, no longer kept as it is: "Add time series" starts one, and a
  CSV of `t, value[, std]` gives its samples, resampled to obs_dt from the start of the sub-experiment.
- A kwarg of no default (None) takes a number or another data item's name, whatever the operation's operands, as CA
  resolves a name in any kwarg: a func that reduces its operand and divides by a reference item
  (`f(x, denominator=None)`) is one data item a point. Such a kwarg's type is `number_or_data_item`.
- "Make a reference…", in a group's details, adds the data item such a kwarg names, of weight 0 so it isn't scored, one
  per experiment the points are in, before them, and sets the kwarg on every point (`setFigureReference`).
- Points added to an item of no operands stay one group: CA names such an item's group from its own name, so the
  points are given the group's `item_name_for_plotting`.
- A row warns when circulatory_autogen can't label its plots, a trace name of more than one underscore, which leaves a
  calibration's figures unwritten (`findPlotLabelProblem`; a warning of `validateDataItems`).
- Core: `listDataFigures`, `updateDataFigure`, `setFigurePoints`, `removeDataFigure`, `countItemsInNoFigure`;
  `parseFigureCsv`, `matchRowsToInput`, `listInputPlaces`, `listOrderedPlaces`, `chooseOrderedPlaces`,
  `findMedianStep`, `resampleSeries`, `setFigureReference`; `nameDataItemForPlotting`, `findPlotLabelProblem`, `editDataItems` and `readInputValue` are exported.

## 0.6.1 (2026-12-04)

A host that reads data-item rows (`listDataItems`, `createDataItem`) reads `dataReference` where it read `source`.

- Data items and prediction items take `data_reference`, where the datum comes from (a citation, DOI or dataset), as
  circulatory_autogen #618 does: text, default none. An item's `source`, which it replaced, is read as its
  `data_reference` (an item with both keeps its `data_reference`), with CA's warning to rename the key
  (`readSourceAsDataReference`, `findSourceKeys`; a data item's warning is its own, in `itemWarnings`). A `source` dict
  of files is refused, as CA refuses it. The prediction info has the items' `data_references`, as CA's does.
- The data-item row field and the data items' column `source` are `dataReference`, labelled data_reference, and writes `data_reference`, removing the
  item's `source`; a host's column list naming `source` gets it. Editing a prediction item writes its `source` as
  `data_reference` too.

## 0.6.0 (2026-10-28)

Breaking: the segment editor, `ProtocolCellEditor`, no longer takes the `canAlign` prop or emits the `align` event,
and its "Start it with the sub-experiment" button is gone: the editor writes an input's times from the start of its
sub-experiment itself. A host passing `canAlign` or listening for `align` drops them.

- The editor writes an input's times from the start of its sub-experiment, the first one's too, without asking.
  `setInputFromSubExperimentStart` writes an input as `setInput` does and, in an experiment's first sub-experiment
  after a warm-up, moves it to start with the sub-experiment, holding its first value through the warm-up
  (`alignWithWarmUp`). `readFromSubExperimentStart` reads such an input back with the times it was given, for the
  segment editor. The segment editor's "Start it with the sub-experiment" button and its `canAlign` prop and `align`
  event are gone; it takes `early` for an input the file has that changes during the warm-up, which it marks.
- Prediction plots take the kinds and options circulatory_autogen #591 draws. `input_and_output` draws an input and a
  model output over time on twin y axes, a figure per experiment; `output_vs_input` draws the output against the
  input's value, a line per experiment. Both are `{name, kind, input: {params_to_change}, output, experiments}`,
  `experiments` left out for all. A `feature_vs_input` plot's x and series take an optional `reduce`, how a trace
  becomes one number: `'final'`, `'mean'`, `'max'`, `'min'` or `{at: <seconds from the start of the sub-experiment>}`;
  a number ignores it, and an `at` after the end of a sub-experiment where the input is a trace is an error, as in CA.
  An input that is a trace is now valid there: without a reduce, CA leaves out its points, which
  `validatePredictionPlots` gives as `plotWarnings` and `computePlotSeries` as skipped. `computePlotSeries` gives the
  new kinds no points, but their `input`, `output` and `experiments` (`listPlotExperiments`), for a host to draw from
  its traces. Each kind is checked for its own keys and no others (`PREDICTION_PLOT_KIND_KEYS`), and
  `updatePredictionPlot` drops the old kind's keys when a plot changes kind, keeping its name and keys no kind takes.
  Removing or moving an experiment renumbers the experiments a plot names, and removes one left with none.
- `PredictionPlotsSection` has a row per plot, `name | kind | settings`: the kind a dropdown of the four, and only the
  chosen kind's settings. `feature_vs_feature`: y, x and series. `feature_vs_input`: y, x as an input, its
  sub-experiment and a reduce (a time for "at a time"), and series, with its own reduce (the same control as
  x's), kept as the series' input or sub-experiment changes. `input_and_output` and `output_vs_input`: the input,
  the output (picked from the host's `variables`, which `ObsDataEditor` passes on, else typed) and a box per
  experiment, all ticked leaving `experiments` out. A plot's warnings show under it, in orange.

## 0.5.0 (2026-10-11)

Breaking: the editor edits an obs_data document as CUFLynx's "Edit obs_data" dialog does, one row per item, and the
Outputs and their feature plots form are gone.

- Prediction items are edited one at a time, as rows (`listPredictionItems`, `readPredictionItemRow`,
  `buildPredictionItem`, `createPredictionItem`, `addPredictionItem`, `updatePredictionItem`, `removePredictionItem`),
  replacing the Outputs (`listOutputs`, `addOutput`, `updateOutput`, `removeOutput`, `findOutputKey`,
  `OUTPUT_OPERATIONS`) and the names they made up. An item left unnamed is named after its variable, apart from every
  other item (`findFreeItemName`), as CA #536 requires names unique. A renamed item is renamed in the other prediction
  items' operation_kwargs, and prediction plots follow a group renamed in its last item. An item read and written back
  is the same, held-out data (`value`, `std`, `data_type`, `obs_dt`) and keys unknown included, legacy keys written as
  their replacements; held-out items are edited like the others, their data kept (`isValidationData` marks them). A
  document the Outputs of 0.2 to 0.4 wrote reads as one row per item and saves back unchanged.
- Data items' features, computed as CA #536's cost loop does (`computeDataItemFeatures`): each constant item with an
  operation over its sub-experiment (the first by default), the sub-experiments in order and each one's items in the
  order of data_items, so an operation_kwargs value may name an item computed before it, there or in an earlier
  sub-experiment. `sliceRangeBounds(count, kwargs)` gives the samples an `*_in_range` operation takes, for a host to
  draw a feature over them; `computeFeatures` and `computeDataItemFeatures` give each feature its `kwargs`, those naming
  an earlier feature as its value. Golden vectors from CA 7e9fdb55's own get_obs_output_dict and range funcs
  (`scripts/generate_operation_vectors.py`) check both.
- `first_peak_time` is computed (`applyOperation`, `computeFeatures`, `computeDataItemFeatures`): over the operands
  `[t, V]`, the time of V's first peak as scipy's `find_peaks` finds it, at least `spike_min_thresh` high when given,
  or the last time when there is none, as CA's own. An operation now reads as many operands as CA's func names, and
  its kwargs are checked against those it fills. Vectors from CA 7e9fdb55's func check it.
- The editor: `ObsDataEditor`, the top level, a section per key of the document as CUFLynx's dialog has them, headed by
  the raw key: `protocol_info`, `data_items`, `prediction_items` and `prediction_plots`. It holds the experiment shown,
  and the row selected, whose experiment it shows and whose sub-experiment it tints. A data-only document shows
  `protocol_info`, with "Add protocol_info", and its data items. `preset` chooses the host's app: `'cuflynx'` edits
  every column; `'phlynx'` shows the data items read-only, without weight, cost and differentiability.
  - `ProtocolInfoEditor` is the timeline `ProtocolEditor` was, without the outputs and data items, and takes
    `v-model:activeExp`, `highlightExp` and `highlightSubexp`. It no longer takes `dt`, `showDataItems`,
    `dataItemColumns`, `dataItemsReadOnly` or `dataItemVocabulary`, which `ObsDataEditor` takes.
  - `DataItemsSection`: CUFLynx's rows (`name | value | std | operation | exp | sub`), and under a chevron the
    operands, trace label, unit, weight, cost type and its kwargs, plot type, operation kwargs, source and comment.
    Rows CA refuses, and rows whose operation it can't differentiate, are tinted and say why; items a row can't hold
    are kept, and counted ("N non-editable item(s)… will be preserved unchanged"). Its presets
    (`DATA_ITEM_COLUMN_PRESETS`: `cuflynx`, `phlynx`, replacing `all` and `summary`) and `readOnly` say what it shows
    and edits; `isSummaryColumns` is gone (`isReadOnlyPreset`). `isRowDataItem` says which items it lists as rows, for
    a host to count them.
  - `PredictionItemsSection`: `variable | unit | trace label | exp | sub | operation`, the sub-experiment "(last)" or
    an index and the operation "(none)" or one of CA's; under a chevron the name, item label and operation kwargs
    (`start_frac` and `end_frac` for a range). Held-out items are marked `obs`. `predictionItemColumns.js` holds its
    columns and presets.
  - `PredictionPlotsSection`: `name | kind | y | x | series`, over the feature groups and the inputs in each
    sub-experiment, with `validatePredictionPlots`' errors under each row.
  - `ProtocolOutputsEditor`, `ProtocolFeaturePlotsEditor` and the form of `ProtocolDataItemsEditor` are removed.
- CA's messages say "prediction item" where they said "output".

## 0.4.0 (2026-10-10)

- Features, computed as circulatory_autogen #536 computes them (`computeFeatures`): each prediction item with an
  operation that gives one number, over its own sub-experiment's samples (the first included, as CA records them),
  in the order of prediction_items, an operation_kwargs value naming an earlier feature taking its value. `max`,
  `min`, `mean`, `max_minus_min` and their `*_in_range` forms are ported from CA's funcs (`applyOperation`): Python's
  slicing (a string fraction repeated n - 1 times and read as an integer, as Python multiplies one), numpy's NaNs and
  errors, and means summed in numpy's pairwise order (`sumPairwise`), so each value is CA's to the bit. Golden vectors
  from CA's own funcs and features_from_segments (`scripts/generate_operation_vectors.py`,
  `tests/resources/operation-vectors.json`) check it.
- Feature plots: an obs_data's top-level `prediction_plots`, as proposed to circulatory_autogen, each a group of
  features (`item_name_for_plotting`) across experiments against another group or an input's value in a
  sub-experiment, optionally a line per value of an input.
  `addPredictionPlot`, `updatePredictionPlot`, `removePredictionPlot`, `validatePredictionPlots` (the proposal's
  checks), `listFeatureGroups`, and `computePlotSeries`, which pairs computed features into each plot's points.
- Removing a sub-experiment keeps each plot reading its input in the same sub-experiment, or removes a plot that
  can't (`findPlotsLosingInput`), which `findObservationsAt` names. Renaming an output renames it in the plots.
- The editor: a Feature plots section below the outputs (`ProtocolFeaturePlotsEditor`), to add, edit and remove
  plots, with their checks inline.
- Data items, which both apps edit alike: `listDataItems`, `addDataItem`, `updateDataItem` and `removeDataItem` read
  each item as a form's row and write it back as CUFLynx's obs_data editor did (`readDataItem`, `buildDataItem`):
  value and std or a series, weight, obs_dt, operation and kwargs, cost type and kwargs, plot type, colour and labels,
  source and comment, keys unknown kept and legacy keys written as their replacements. A renamed item is renamed in
  other items' operation_kwargs; protocol_info is never changed.
- `readDataItemsAsCircAutogen` reads data items as circulatory_autogen #536's parser does, with its messages, and
  `validateDataItems` checks each for an editor: kwargs against CA's funcs, references to items computed before it,
  experiments in the protocol, names unique across data and prediction items. `DATA_ITEM_VOCABULARY` holds CA's data
  types, plot types, default cost, operations and cost funcs; `readObsDataOptions` reads CUFLynx's, a kwarg it calls
  a string for its None default typed as CA's own are (a number, or an item's name). Golden vectors
  from CA 96ec5c63 (`scripts/generate_data_item_vectors.py`, `tests/resources/data-item-vectors.json`) check them.
- The editor: a Data items section below the feature plots (`ProtocolDataItemsEditor`), with the columns the host
  chooses (`dataItemColumns`): `'all'` edits every field, as CUFLynx does; `'summary'` lists each item's name,
  variable, experiment and sub-experiment read-only, as PhLynx does, and shows nothing when there are none.
  `showDataItems` hides it, `dataItemsReadOnly` and `dataItemVocabulary` pass on. While one item is edited the others
  can't be, and an edit keeps what it leaves alone: a series' gaps and nesting, a constant's list, a missing unit
  (which it asks for, as CA refuses an item without one). An error the item had stays allowed when it is renamed.

## 0.3.0 (2026-10-09)

- The editor tucks away the parameters a protocol sets to their value in the model, as a plain number, in every
  experiment and sub-experiment (`findParametersAtModelValues`, from the host's `getValue`, else `variables`). A line
  below the others counts them and shows or hides them; the document keeps them. One whose model value is unknown, one
  added or edited while the editor is open, and one an error or warning names stay shown.
- `readPredictionItem` checks a prediction item's held-out `std` as circulatory_autogen #536's head (7e9fdb55) does
  (`_held_out_std`): finite and above 0, one number for a constant, one or one per point for a series, which it
  expands. The prediction vectors now come from that commit, which PhLynx's exported scripts install.
- Outputs are grouped as CA names them for plotting (`nameItemForPlotting`): `item_name_for_plotting`, else
  `trace_name_for_plotting`, else the first operand, else `data_item_name`, legacy keys migrated. Before, an item
  without `item_name_for_plotting` was an output of its own.
- `listOutputs` marks an output with two items in one experiment (`hasRepeatedExperiment`); `updateOutput` leaves it
  as it is, as writing one item per experiment dropped the rest, and the editor won't edit it.
- The editor: clicking the Variable caption no longer clears the variable; an error all of an output's items have
  shows once; parameters are always offered, for their mean; a range field that reads as no number is refused.
  `NumberInput` emits `invalid`. The Sub-experiment field shows "The last of each experiment" when chosen, not blank,
  and a new output's form shows no problem until it has a variable or a name.

## 0.2.0 (2026-10-09)

- Outputs: `prediction_items` as a run's outputs, each a variable's trace or a feature of it (`max`, `min`, `mean`,
  `max_minus_min`, and their `*_in_range` forms over `start_frac` to `end_frac`), in the experiments and
  sub-experiment chosen. `addOutput`, `updateOutput` and `removeOutput` write one item per experiment, sharing
  `item_name_for_plotting`; `listOutputs` groups them back. Items with measured data (`value`, `std`, `data_type`,
  `obs_dt`) are validation data, listed but never changed; nothing here writes those keys.
- `readPredictionItemsAsCircAutogen`: prediction items read as circulatory_autogen #536 reads them, with its messages
  (closed keys, required keys and types, experiment and sub-experiment in range, data shapes, `operation_kwargs`
  without an operation, names unique across data and prediction items, references in `operation_kwargs`). Golden
  vectors from #536's own parser (`scripts/generate_prediction_vectors.py`, `tests/resources/prediction-vectors.json`)
  check it.
- `validatePredictionItems` checks each item on its own for the editor, and that each `*_in_range` window takes a
  sample at the run's `dt` (CA leaves its end out). `findPredictionItemLimits` warns that items with an operation or a
  sub-experiment need circulatory_autogen #536: released libcuflynx 0.7.3 and current CUFLynx reject them.
- The editor: an Outputs section (`ProtocolOutputsEditor`) below the protocol, to add, edit and remove outputs, with
  the host's variables (parameters only for a mean). `ProtocolEditor` takes `dt`.
- Publishing builds and tests the package first, and authenticates with an npm token. 0.1.1, which set this up, was
  never published.

## 0.1.0 (2026-10-09)

- The protocol core, extracted from PhLynx (`src/services/protocol/`): reading and writing obs_data, validation as
  circulatory_autogen does it, shape expansion, editing and preview.
- `resolveExperimentColour` moves here from PhLynx's chart series, and takes the palette to fall back on.
- Removing a sub-experiment renumbers prediction items that name one (`subexperiment_idx`), as it did data items, and
  removes those in it. `findObservationsAt` lists them too.
- `validateProtocolInfo` no longer warns that PhLynx ignores `offline_pre_time`: what a host ignores is its own
  warning (the editor's `warn`).
- The protocol editor, extracted from PhLynx (`ProtocolEditor`, `ProtocolCellEditor`, `InlineNumber`, `NumberInput`),
  independent of its host: it takes the model's variables as a plain list (`variables`), and optionally `getValue`,
  `confirm`, `palette` and `warn`. `VariablePicker` and `searchVariables` replace PhLynx's variable index for it.
