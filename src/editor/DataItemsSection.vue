<template>
  <section class="data-items-section" aria-label="data_items" :style="{ '--od-columns': gridColumns }">
    <SectionHeading section-key="data_items"><slot name="actions"></slot></SectionHeading>
    <div class="od-head" aria-hidden="true">
      <span v-for="column in rowColumns" :key="column.key" class="od-has-help" v-tooltip.top="DATA_ITEM_HELP[column.key]">{{ column.label }}</span>
      <span></span>
    </div>
    <ul class="od-list" data-testid="od-data-items">
      <li
        v-for="row in rows"
        :key="row.index"
        :class="{ 'od-invalid': isInvalid(row), 'od-selected': isSelected(row), 'od-non-diff': isNonDifferentiable(row), 'od-many': !isOnePoint(row) }"
        data-testid="od-data-row"
      >
        <div class="od-main" @click="select(row)">
          <template v-for="column in rowColumns" :key="column.key">
            <template v-if="!isEditable">
              <span
                class="od-cell"
                :class="{ 'od-muted': cellText(row, column.key) === '(none)' }"
                :title="column.key === 'operation' ? null : cellText(row, column.key)"
                v-tooltip.top="column.key === 'operation' ? describeOperation(row.operation) : null"
                >{{ cellText(row, column.key) }}</span
              >
            </template>
            <input
              v-else-if="column.key === 'name'"
              type="text"
              :value="isOnePoint(row) ? row.name : row.figure.name"
              aria-label="name"
              v-tooltip.top="isOnePoint(row) ? null : FIGURE_HELP.figure"
              @click.stop
              @change="(event) => editName(row, event.target.value)"
            />
            <span v-else-if="!isPointRow(row) && ['value', 'std', 'experiment', 'subexperiment'].includes(column.key)" class="od-cell od-muted" :title="cellText(row, column.key)">{{
              cellText(row, column.key)
            }}</span>
            <input
              v-else-if="column.key === 'value' || column.key === 'std'"
              type="number"
              step="any"
              :value="row[column.key]"
              :aria-label="column.key"
              @change="(event) => edit(row, { [column.key]: readNumber(event.target.value) })"
            />
            <select
              v-else-if="column.key === 'operation'"
              :value="row.operation"
              aria-label="operation"
              v-tooltip.top="describeOperation(row.operation)"
              @change="(event) => changeOperation(row, event.target.value)"
            >
              <option v-for="option in operationOptions(row)" :key="option" :value="option" :title="describeOperation(option)" :class="{ 'od-non-diff-option': isNonDifferentiableOperation(option) }">{{ option || '(none)' }}</option>
            </select>
            <select v-else-if="column.key === 'experiment'" :value="row.experiment" aria-label="exp" @change="(event) => changeExperiment(row, Number(event.target.value))">
              <option v-for="experiment in experimentOptions(row)" :key="experiment" :value="experiment">{{ labelExperiment(document, experiment) }}</option>
            </select>
            <select v-else-if="column.key === 'subexperiment'" :value="row.subexperiment" aria-label="sub" @change="(event) => edit(row, { subexperiment: Number(event.target.value) })">
              <option v-for="sub in subOptions(row)" :key="sub" :value="sub">{{ labelSubexperiment(document, row.experiment, sub) }}</option>
            </select>
          </template>
          <span class="od-rowbtns">
            <Button
              :icon="expanded.has(row.index) ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"
              text
              rounded
              size="small"
              aria-label="details"
              :aria-expanded="expanded.has(row.index)"
              :aria-controls="expanded.has(row.index) ? detailId(row) : undefined"
              @click.stop="toggle(row)"
            />
            <Button v-if="isEditable" icon="pi pi-times" text rounded size="small" severity="danger" aria-label="remove" @click.stop="remove(row.figure.points)" />
          </span>
        </div>

        <p v-if="isNonDifferentiable(row)" class="od-warn" data-testid="od-nondiff-warn">
          <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
          Operation “{{ row.operation }}” is not differentiable — automatic differentiation (AD) gradients are unavailable; gradient-based
          calibration/sensitivity falls back to finite differences.
        </p>
        <p v-if="labelProblemOf(row)" class="od-warn" data-testid="od-label-warn">
          <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
          {{ labelProblemOf(row) }}
        </p>
        <p v-for="message in problemsOf(row)" :key="message" class="od-error">
          <i class="pi pi-times-circle" aria-hidden="true"></i>
          {{ message }}
        </p>

        <div v-if="expanded.has(row.index)" :id="detailId(row)" class="od-detail">
          <p v-if="row.operation && describeOperation(row.operation) !== row.operation" class="od-wide od-operation-help" data-testid="od-operation-help"><code>{{ row.operation }}</code> {{ describeOperation(row.operation) }}</p>
          <p v-if="!isOnePoint(row)" class="od-wide od-figure-note" data-testid="od-figure-note">
            {{ row.figure.points.length }} data items plotted together (one item_name_for_plotting). What they share is set on every one here<template v-if="row.figure.mixed.length">; they differ in {{ row.figure.mixed.join(', ') }}, shown as the first point's</template>.
          </p>
          <!-- The points of several first: they are what the row stands for. -->
          <DataFigurePoints
            v-if="!isOnePoint(row)"
            :document="document"
            :figure="row.figure"
            :is-editable="isEditable"
            :problems="pointProblems"
            :selected="selected"
            @select="(index) => emit('select', index)"
            @update:document="emitDocument"
          />
          <template v-for="column in detailColumns" :key="column.key">
            <div v-if="column.key === 'operands'" class="od-field">
              <span class="od-has-help" v-tooltip.top="DATA_ITEM_HELP.operands">operands</span>
              <span class="od-operands">
                <span v-for="(operand, position) in operandSlots(row)" :key="position" class="od-operand">
                  <span v-if="operandLabel(row, position)" class="od-operand-name">{{ operandLabel(row, position) }}</span>
                  <VariableName v-if="!isEditable && operand" :name="operand" class="od-text" />
                  <span v-else-if="!isEditable" class="od-text">—</span>
                  <VariableCell
                    v-else
                    :model-value="operand"
                    :variables="variablesWithTime"
                    :aria-label="`operand ${operandLabel(row, position) || position + 1}`"
                    @update:model-value="(name) => changeOperand(row, position, name)"
                  />
                </span>
                <Button v-if="isEditable && !operandsAreFixed(row)" icon="pi pi-plus" label="operand" text size="small" @click="addOperand(row)" />
              </span>
            </div>
            <template v-else-if="column.key === 'cost'">
              <label>
                <span class="od-has-help" v-tooltip.top="DATA_ITEM_HELP.cost">cost_type</span>
                <span v-if="!isEditable" class="od-text">{{ row.costType || describeDefaultCost() }}</span>
                <select v-else :value="row.costType" aria-label="cost_type" @change="(event) => changeCostType(row, event.target.value)">
                  <option value="">{{ describeDefaultCost() }}</option>
                  <option v-for="cost in costOptions(row)" :key="cost.name" :value="cost.name">{{ describeCost(cost) }}</option>
                </select>
              </label>
              <KwargField
                v-for="field in kwargFields(costSpec(row), row.costKwargs)"
                :key="`cost-${field.name}`"
                :field="field"
                :model-value="row.costKwargs[field.name]"
                title="cost_kwargs"
                :read-only="!isEditable"
                @update:model-value="(value) => setKwarg(row, 'costKwargs', field.name, value)"
              />
            </template>
            <template v-else-if="column.key === 'operationKwargs'">
              <KwargField
                v-for="field in row.operation ? kwargFields(operationSpec(row), row.operationKwargs) : []"
                :key="field.name"
                :field="field"
                :model-value="row.operationKwargs[field.name]"
                :references="referenceNames(row)"
                :read-only="!isEditable"
                @update:model-value="(value) => setKwarg(row, 'operationKwargs', field.name, value)"
              />
              <ReferenceMaker
                v-if="isEditable && referenceKwargs(row).length"
                :document="document"
                :figure="row.figure"
                :kwargs="referenceKwargs(row)"
                :operations="referenceOperations"
                :variables="variablesWithTime"
                @update:document="(edited) => addReference(row, edited)"
              />
            </template>
            <template v-else-if="column.key === 'plot'">
              <div class="od-field">
                <span class="od-has-help" v-tooltip.top="DATA_ITEM_HELP.plot">plot_type</span>
                <span v-if="!isEditable" class="od-text">{{ plotLabel(row) }}</span>
                <select v-else :value="plotChoice(row)" aria-label="plot_type" @change="(event) => choosePlot(row, event.target.value)">
                  <option :value="DEFAULT_PLOT">{{ defaultPlotLabel(row) }}</option>
                  <option v-for="plotType in ['', ...vocabulary.plotTypes]" :key="plotType" :value="plotType">{{ plotType || '(none)' }}</option>
                  <option :value="SEVERAL_PLOTS">several types</option>
                </select>
                <span v-if="isEditable && Array.isArray(row.plotType)" class="od-plot-types" data-testid="plot-types">
                  <label v-for="plotType in vocabulary.plotTypes" :key="plotType" class="od-check">
                    <input type="checkbox" :checked="row.plotType.includes(plotType)" :aria-label="`plot_type ${plotType}`" @change="(event) => togglePlot(row, plotType, event.target.checked)" />
                    {{ plotType }}
                  </label>
                </span>
              </div>
              <label v-if="row.plotVs || drawsPooled(row)">
                <span class="od-has-help" v-tooltip.top="DATA_ITEM_HELP.plotVs">plot_vs</span>
                <span v-if="!isEditable" class="od-text">{{ row.plotVs || '(automatic)' }}</span>
                <select v-else :value="row.plotVs" aria-label="plot_vs" @change="(event) => edit(row, { plotVs: event.target.value })">
                  <option value="">(automatic)</option>
                  <option v-for="name in plotVsChoices(row)" :key="name" :value="name">{{ name }}</option>
                </select>
              </label>
            </template>
            <label v-else-if="column.key === 'weight'">
              <span class="od-has-help" v-tooltip.top="DATA_ITEM_HELP.weight">weight</span>
              <span v-if="!isEditable" class="od-text">{{ row.weight }}</span>
              <input v-else type="number" step="any" :value="row.weight" aria-label="weight" @change="(event) => edit(row, { weight: readNumber(event.target.value) })" />
            </label>
            <label v-else-if="column.key === 'dataReference' || column.key === 'comment'" class="od-wide">
              <span class="od-has-help" v-tooltip.top="DATA_ITEM_HELP[column.key]">{{ column.label }}</span>
              <span v-if="!isEditable" class="od-text">{{ row[column.key] || '—' }}</span>
              <textarea v-else rows="2" :value="row[column.key]" :aria-label="column.label" @change="(event) => edit(row, { [column.key]: event.target.value })"></textarea>
            </label>
            <label v-else>
              <span class="od-has-help" v-tooltip.top="DATA_ITEM_HELP[column.key]">{{ column.label }}</span>
              <span v-if="!isEditable" class="od-text">{{ row[column.key] || '—' }}</span>
              <input v-else type="text" :value="row[column.key]" :aria-label="column.label" @change="(event) => edit(row, { [column.key]: event.target.value })" />
            </label>
          </template>
          <DataFigurePoints
            v-if="isOnePoint(row)"
            :document="document"
            :figure="row.figure"
            :is-editable="isEditable"
            :problems="pointProblems"
            :selected="selected"
            @select="(index) => emit('select', index)"
            @update:document="emitDocument"
          />
        </div>
      </li>
      <li v-if="!rows.length" class="od-empty">{{ isEditable ? 'No editable data_items. Add a measurement for the model to match, such as the peak membrane potential or a recorded pressure trace.' : 'No data_items.' }}</li>
    </ul>
    <div v-if="isEditable" class="od-add-row">
      <Button label="Add data item" icon="pi pi-plus" size="small" text @click="add" />
      <Button v-if="!newFigure" label="Import data items from CSV" icon="pi pi-upload" size="small" text v-tooltip.top="FIGURE_HELP.newFigure" @click="startNewFigure" />
      <Button label="Add time series" icon="pi pi-chart-line" size="small" text v-tooltip.top="FIGURE_HELP.seriesCsv" @click="addTimeSeries" />
    </div>
    <div v-if="newFigure" class="od-new-figure" data-testid="od-new-figure">
      <p class="od-new-figure-title">Data items from a CSV, one per row: first what they share, then the rows.</p>
      <div class="od-new-figure-fields">
        <label>
          variable
          <VariableCell v-model="newFigure.operand" :variables="variablesWithTime" aria-label="figure variable" />
        </label>
        <label>
          operation
          <select v-model="newFigure.operation" aria-label="figure operation">
            <option v-for="option in ['', ...operationNames]" :key="option" :value="option" :title="describeOperation(option)">{{ option || '(none)' }}</option>
          </select>
        </label>
        <label>
          unit
          <input v-model="newFigure.unit" type="text" aria-label="figure unit" />
        </label>
        <label>
          name
          <input v-model="newFigure.name" type="text" :placeholder="suggestFigureName()" aria-label="figure name" />
        </label>
      </div>
      <FigureCsvImport
        :document="document"
        kind="points"
        :defaults="{ sub: 0, std: 1 }"
        :blocked="newFigure.operand ? '' : 'Pick the variable the data items are of.'"
        apply-label="Add data items"
        @apply="addFigure"
        @cancel="newFigure = null"
      >
        <template #after><Button label="Cancel" text size="small" severity="secondary" @click="newFigure = null" /></template>
      </FigureCsvImport>
    </div>
    <div v-if="preserved.length" class="od-note" data-testid="od-preserved">
      {{ preserved.length }} non-editable item(s) (frequency / custom operation / series read from files) will be preserved unchanged{{ isEditable ? ' unless removed' : '' }}.
      <ul class="od-preserved-items">
        <li v-for="row in preserved" :key="row.index" data-testid="od-preserved-item">
          <span>{{ row.name || '(no name)' }} ({{ row.operation || row.dataType }})</span>
          <Button v-if="isEditable" icon="pi pi-times" text rounded size="small" severity="danger" :aria-label="`remove ${row.name}`" @click="remove([row])" />
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup>
/**
 * The data_items of an obs_data document as CUFLynx's dialog lists them: a row each (name, value, std, operation,
 * experiment, sub-experiment) and its details under a chevron, the columns the host chooses (`columns`, a preset of
 * DATA_ITEM_COLUMN_PRESETS or a list of keys). Rows CA would refuse are tinted and say why; an item a row can't hold (a
 * series, a frequency, an operation CA has not, a distribution) is kept as it is, and counted below.
 */
import { computed, ref, useId } from 'vue'

import Button from 'primevue/button'
import Tooltip from 'primevue/tooltip'

import DataFigurePoints from './DataFigurePoints.vue'
import FigureCsvImport from './FigureCsvImport.vue'
import KwargField from './KwargField.vue'
import ReferenceMaker from './ReferenceMaker.vue'
import SectionHeading from './SectionHeading.vue'
import VariableCell from './VariableCell.vue'
import VariableName from './VariableName.vue'
import { DATA_ITEM_HELP, FIGURE_HELP, describeOperation } from './fieldHelp.js'
import { labelExperiment, labelSubexperiment } from './itemPlaces.js'
import { DATA_ITEM_COLUMNS, isReadOnlyPreset, resolveDataItemColumns } from './dataItemColumns.js'
import './obsDataRows.css'
import { defaultPlotType, listDataFigures, listItemsInNoFigure, removeDataFigure, setFigurePoints, updateDataFigure } from '../core/dataFigures.js'
import { addDataItem, createDataItem, listDataItems, updateDataItem } from '../core/dataItems.js'
import { findPlotLabelProblem, validateDataItems } from '../core/dataItemValidation.js'
import { DATA_ITEM_COST_TYPES, DATA_ITEM_VOCABULARY, POOLED } from '../core/dataItemVocabulary.js'
import { findFreeItemName } from '../core/predictionItems.js'
import { isMapping } from '../core/protocolShapes.js'

// The value of plot_type's option for the data type's default, which a row holds as null.
const DEFAULT_PLOT = 'default'
// The value of plot_type's option for a list of types, which a row holds as an array.
const SEVERAL_PLOTS = 'several'
const vTooltip = Tooltip
// The width of each column of the row.
const WIDTHS = { name: '1.4fr', value: '0.7fr', std: '0.7fr', operation: '1.2fr', experiment: '0.9fr', subexperiment: '0.9fr' }

const props = defineProps({
  // The obs_data document, or a bare list of data items.
  document: { type: [Object, Array], required: true },
  // The model's variables, as the editor's `variables` prop, for the operands.
  variables: { type: Array, default: () => [] },
  // The columns shown: 'cuflynx', 'phlynx', or a list of keys (DATA_ITEM_COLUMNS).
  columns: { type: [String, Array], default: 'cuflynx' },
  // Whether the items are only listed; by default as the preset says, and editable for a list of keys.
  readOnly: { type: Boolean, default: null },
  // The operations, cost funcs, data and plot types offered, as DATA_ITEM_VOCABULARY.
  vocabulary: { type: Object, default: () => DATA_ITEM_VOCABULARY },
  // The place in data_items of the item selected.
  selected: { type: Number, default: null },
})
const emit = defineEmits(['update:document', 'select'])

const shownKeys = computed(() => resolveDataItemColumns(props.columns))
const isEditable = computed(() => !(props.readOnly ?? isReadOnlyPreset(props.columns)))
const rowColumns = computed(() => DATA_ITEM_COLUMNS.filter(({ key, place }) => place === 'row' && shownKeys.value.includes(key)))
const detailColumns = computed(() => DATA_ITEM_COLUMNS.filter(({ key, place }) => place === 'detail' && shownKeys.value.includes(key)))
const gridColumns = computed(() => [...rowColumns.value.map(({ key }) => WIDTHS[key]), isEditable.value ? '4rem' : '2rem'].join(' '))
const isShown = (key) => shownKeys.value.includes(key)

const simTimes = computed(() => (isMapping(props.document) && Array.isArray(props.document.protocol_info?.sim_times) ? props.document.protocol_info.sim_times : []))
const items = computed(() => listDataItems(props.document))
const operationNames = computed(() => props.vocabulary.operations.map(({ name }) => name))
// The time, which an operation such as a period takes, and the model's variables.
const variablesWithTime = computed(() => [{ name: 'time', kind: 'variable' }, ...props.variables])

// A row per figure: its first point's, with what the points share, keyed by that point's place.
const rows = computed(() => listDataFigures(props.document, props.vocabulary).map((figure) => ({ ...figure.points[0], ...figure.shared, index: figure.key, figure })))
const preserved = computed(() => listItemsInNoFigure(props.document, props.vocabulary))

/**
 * Whether a row is one item: a figure of one point, or a series.
 *
 * @param {Object} row
 * @returns {boolean}
 */
const isOnePoint = (row) => row.figure.points.length === 1
// Whether a row holds one constant's own value, std and place.
const isPointRow = (row) => isOnePoint(row) && row.figure.kind === 'points'
const isSelected = (row) => props.selected != null && row.figure.points.some((point) => point.index === props.selected)
// Checked read-only too, as CA refuses the file all the same.
const checked = computed(() => validateDataItems(props.document, { vocabulary: props.vocabulary }))

/**
 * Words an item's message for its row: without CA's `data_items[i] ('name')`.
 *
 * @param {string} message
 * @returns {string}
 */
const describeItemMessage = (message) => message.replace(/^data_items\[\d+\] \('.*?'\)(: | )/, (_, separator) => (separator === ': ' ? '' : 'It '))

/**
 * Lists the errors CA gives an item.
 *
 * @param {Object} row
 * @returns {string[]}
 */
/**
 * Says why CA can't label a row's plots, from its first point that it can't.
 *
 * @param {Object} row
 * @returns {string|null}
 */
const labelProblemOf = (row) => row.figure.points.map((point) => findPlotLabelProblem(point.original)).find(Boolean) ?? null

const pointProblems = (index) => (checked.value.itemErrors[index] ?? []).map(describeItemMessage)

/**
 * Lists a row's errors: its item's, or for a figure of several points, how many of them have errors while its points
 * are out of sight (they say so in its table).
 *
 * @param {Object} row
 * @returns {string[]}
 */
function problemsOf(row) {
  if (isOnePoint(row)) return pointProblems(row.index)
  const count = row.figure.points.filter((point) => pointProblems(point.index).length).length
  return count && !expanded.value.has(row.index) ? [`${count} of its ${row.figure.points.length} points ${count === 1 ? 'has errors' : 'have errors'}: open it to see them.`] : []
}

/**
 * Whether a row is one CA would refuse, as CUFLynx's rowInvalid says: a value and a std above 0 that are numbers, and
 * an operand or kwargs to read; or one CA's checks refuse.
 *
 * @param {Object} row
 * @returns {boolean}
 */
function isInvalid(row) {
  const hasInputs = row.operands.some(Boolean) || (!!row.operation && Object.keys(row.operationKwargs).length > 0)
  if (!hasInputs) return true
  if (row.figure.kind === 'series') return !row.value.length || pointProblems(row.index).length > 0
  return row.figure.points.some((point) => !Number.isFinite(point.value) || !Number.isFinite(point.std) || !(point.std > 0) || pointProblems(point.index).length > 0)
}

const operationSpec = (row) => props.vocabulary.operations.find(({ name }) => name === row.operation) ?? null

/**
 * Whether CA can't differentiate an operation, so gradients fall back to finite differences.
 *
 * @param {string} operation
 * @returns {boolean}
 */
const isNonDifferentiableOperation = (operation) => isShown('differentiable') && !!operation && props.vocabulary.operations.find(({ name }) => name === operation)?.differentiable === false
const isNonDifferentiable = (row) => isNonDifferentiableOperation(row.operation)

/**
 * Writes a cell as a read-only row shows it.
 *
 * @param {Object} row
 * @param {string} key
 * @returns {string}
 */
function cellText(row, key) {
  if (key === 'operation') return row.operation || '(none)'
  if (key === 'name' && !isOnePoint(row)) return row.figure.name
  if (!isPointRow(row) && ['value', 'std', 'experiment', 'subexperiment'].includes(key)) return describeFigureCell(row, key)
  if (key === 'experiment' && row.experiment != null) return labelExperiment(props.document, row.experiment)
  if (key === 'subexperiment' && row.subexperiment != null) return labelSubexperiment(props.document, row.experiment ?? 0, row.subexperiment)
  return row[key] == null || row[key] === '' ? '—' : String(row[key])
}

/**
 * Sums up a figure's points in a cell: their count, and the places they are in; or a series' samples.
 *
 * @param {Object} row
 * @param {'value'|'std'|'experiment'|'subexperiment'} key
 * @returns {string}
 */
function describeFigureCell(row, key) {
  const { points, kind } = row.figure
  if (kind === 'series') {
    if (key === 'value') return `${row.value.length} samples`
    if (key === 'std') return Array.isArray(row.std) ? 'per sample' : String(row.std ?? '—')
    return key === 'experiment' ? labelExperiment(props.document, row.experiment) : labelSubexperiment(props.document, row.experiment, row.subexperiment)
  }
  if (key === 'value') return `${points.length} points`
  if (key === 'std') return ''
  const experiments = [...new Set(points.map((point) => point.experiment))]
  if (key === 'experiment') return experiments.length === 1 ? labelExperiment(props.document, experiments[0]) : `${experiments.length} experiments`
  const subs = [...new Set(points.map((point) => point.subexperiment))]
  return subs.length === 1 ? (experiments.length === 1 ? labelSubexperiment(props.document, experiments[0], subs[0]) : `sub ${subs[0] + 1}`) : `${subs.length} subs`
}

/**
 * Reads a number field: none for no text.
 *
 * @param {string} text
 * @returns {number|null}
 */
const readNumber = (text) => (text.trim() === '' || !Number.isFinite(Number(text)) ? null : Number(text))

/** Passes an edited document on. */
const emitDocument = (document) => emit('update:document', document)

/**
 * What the plot_type box's "(default)" says for a row of none set: the plot_types circulatory_autogen's parser gives
 * it (`defaultPlotType`), or just "(default)" when that is the data type's own.
 *
 * @param {Object} row
 * @returns {string}
 */
function defaultPlotLabel(row) {
  const types = defaultPlotType(row, props.document, props.vocabulary.plotTypes)
  return types ? `(default: ${types.join(' + ')})` : '(default)'
}

/**
 * A row's plot_type as read-only text.
 *
 * @param {Object} row
 * @returns {string}
 */
function plotLabel(row) {
  if (row.plotType == null) return defaultPlotLabel(row)
  return [row.plotType].flat().join(' + ') || '(none)'
}

/**
 * Whether a row is drawn on a pooled figure against a params_to_change value, which its plot_vs chooses.
 *
 * @param {Object} row
 * @returns {boolean}
 */
const drawsPooled = (row) => [row.plotType ?? defaultPlotType(row, props.document, props.vocabulary.plotTypes)].flat().includes(POOLED)

/**
 * The params_to_change entries a row's pooled figure can be drawn against, and its own when it is none of them.
 *
 * @param {Object} row
 * @returns {string[]}
 */
const plotVsChoices = (row) => [...new Set([...Object.keys(props.document?.protocol_info?.params_to_change ?? {}), row.plotVs])].filter(Boolean)

/**
 * Changes an item.
 *
 * @param {Object} row
 * @param {Object} change - Any of a row's fields.
 */
const edit = (row, change) => {
  emitDocument(isOnePoint(row) ? updateDataItem(props.document, row.index, change) : updateDataFigure(props.document, row.figure, change))
}

/**
 * The plot_type box's choice: (default), (none), one type, or SEVERAL_PLOTS for a list, whose types are ticked below it.
 *
 * @param {Object} row
 * @returns {string}
 */
const plotChoice = (row) => (row.plotType == null ? DEFAULT_PLOT : Array.isArray(row.plotType) ? SEVERAL_PLOTS : row.plotType)

/**
 * Sets a row's plot_type from its box: several types start as a list of the one chosen before (or of the default's).
 *
 * @param {Object} row
 * @param {string} choice
 */
function choosePlot(row, choice) {
  if (choice === DEFAULT_PLOT) return edit(row, { plotType: null })
  if (choice !== SEVERAL_PLOTS) return edit(row, { plotType: choice })
  const current = row.plotType || defaultPlotType(row, props.document, props.vocabulary.plotTypes) || []
  edit(row, { plotType: [current].flat() })
}

/**
 * Ticks or unticks one type of a row's list of plot_types, keeping the vocabulary's order.
 *
 * @param {Object} row
 * @param {string} type
 * @param {boolean} on
 */
function togglePlot(row, type, on) {
  const chosen = new Set(row.plotType)
  if (on) chosen.add(type)
  else chosen.delete(type)
  edit(row, { plotType: props.vocabulary.plotTypes.filter((each) => chosen.has(each)).concat([...chosen].filter((each) => !props.vocabulary.plotTypes.includes(each))) })
}

/**
 * Renames a row: its item, or a figure of several points, which names it on each (item_name_for_plotting).
 *
 * @param {Object} row
 * @param {string} name
 */
const editName = (row, name) => (isOnePoint(row) ? edit(row, { name }) : edit(row, { itemName: name }))

// The items whose details are open, by place.
const expanded = ref(new Set())
// The operand slots shown of the items the user added slots to, by place.
const addedSlots = ref(new Map())
const idPrefix = useId()
const detailId = (row) => `${idPrefix}-detail-${row.index}`

/**
 * Selects an item, and opens its details, as clicking anywhere on its row does in CUFLynx.
 *
 * @param {Object} row
 */
function select(row) {
  expanded.value = new Set([...expanded.value, row.index])
  emit('select', row.index)
}

/**
 * Opens an item's details and selects it, or closes them, leaving the selection.
 *
 * @param {Object} row
 */
function toggle(row) {
  if (!expanded.value.has(row.index)) return select(row)
  const open = new Set(expanded.value)
  open.delete(row.index)
  expanded.value = open
}

/** Adds an item, as CUFLynx's editor begins one, and opens it. */
function add() {
  const index = items.value.length
  emitDocument(addDataItem(props.document, createDataItem()))
  expanded.value = new Set([...expanded.value, index])
  emit('select', index)
}

// The new figure being imported from a CSV: what its points share.
const newFigure = ref(null)

/** Opens the form for a new figure from a CSV. */
const startNewFigure = () => (newFigure.value = { operand: '', operation: 'max', unit: 'dimensionless', name: '' })

/**
 * Names a new figure's points by default: its variable's name and its operation, apart from every item.
 *
 * @returns {string}
 */
const suggestFigureName = () =>
  newFigure.value?.operand ? findFreeItemName(props.document, [newFigure.value.operand.split('/').pop(), newFigure.value.operation].filter(Boolean).join('_')) : 'from the variable'

/**
 * Adds the new figure: an item for its first point, then the rest, each where the CSV put it, named for its place.
 *
 * @param {{placed: Array<{row: Object, place: Object}>, std: number}} result - From FigureCsvImport.
 */
function addFigure({ placed, std }) {
  const { operand, operation, unit, name } = newFigure.value
  const index = items.value.length
  const item = { ...createDataItem(), name: name.trim() || suggestFigureName(), operands: [operand], operation, unit }
  const withItem = addDataItem(props.document, item)
  const first = listDataItems(withItem)[index]
  const points = placed.map(({ row, place }, position) => ({
    ...(position === 0 ? { index, name: null } : {}),
    experiment: place.experiment,
    subexperiment: place.subexperiment,
    value: row.value,
    std: row.std ?? std,
  }))
  emitDocument(setFigurePoints(withItem, { points: [first] }, points))
  newFigure.value = null
  expanded.value = new Set([...expanded.value, index])
  emit('select', index)
}

/**
 * Takes a document with a group's reference added before it: the details open and the item selected move with the
 * items the reference pushed down.
 *
 * @param {Object} row - The group's.
 * @param {Object|Array} edited
 */
function addReference(row, edited) {
  const added = listDataItems(edited).length - items.value.length
  const first = Math.min(...row.figure.points.map((point) => point.index))
  const shift = (index) => (index >= first ? index + added : index)
  expanded.value = new Set([...expanded.value].map(shift))
  addedSlots.value = new Map([...addedSlots.value].map(([index, count]) => [shift(index), count]))
  emitDocument(edited)
  if (props.selected != null && shift(props.selected) !== props.selected) emit('select', shift(props.selected))
}

/** Adds a time series (a series item), whose samples a CSV then gives, and opens it. */
function addTimeSeries() {
  const index = items.value.length
  emitDocument(addDataItem(props.document, { ...createDataItem(), dataType: 'series', operation: '', plotType: 'series', value: [], std: 1, obsDt: null }))
  expanded.value = new Set([...expanded.value, index])
  emit('select', index)
}

/**
 * Removes items: all of a figure's points, or one no row holds. The details open after them stay open, and the item
 * selected stays selected.
 *
 * @param {Array<Object>} points - Their rows, as listDataItems gives.
 */
function remove(points) {
  const removed = points.map((point) => point.index)
  const shift = (index) => index - removed.filter((place) => place < index).length
  expanded.value = new Set([...expanded.value].filter((index) => !removed.includes(index)).map(shift))
  addedSlots.value = new Map([...addedSlots.value].filter(([index]) => !removed.includes(index)).map(([index, count]) => [shift(index), count]))
  emitDocument(removeDataFigure(props.document, { points }))
  if (removed.includes(props.selected)) emit('select', null)
  else if (props.selected != null && shift(props.selected) !== props.selected) emit('select', shift(props.selected))
}

// The experiments, or the one of a document with no protocol, and the item's own when it is out of range.
const experimentOptions = (row) => [...new Set([...Array.from({ length: Math.max(1, simTimes.value.length) }, (_, experiment) => experiment), row.experiment])]
const subOptions = (row) => {
  const subs = simTimes.value[row.experiment]
  return [...new Set([...Array.from({ length: Math.max(1, Array.isArray(subs) ? subs.length : 0) }, (_, sub) => sub), row.subexperiment])]
}

/**
 * Moves an item to an experiment, keeping its sub-experiment within the experiment's.
 *
 * @param {Object} row
 * @param {number} experiment
 */
function changeExperiment(row, experiment) {
  const subs = simTimes.value[experiment]
  const count = Array.isArray(subs) ? subs.length : 1
  edit(row, { experiment, subexperiment: Math.min(row.subexperiment, Math.max(0, count - 1)) })
}

// The operations offered, and the item's own.
const operationOptions = (row) => [...new Set(['', ...operationNames.value, row.operation])]

/**
 * The variables an operation reads, by place: those it names when it takes a fixed number, else as many as the item
 * has or the user added, one at least.
 *
 * @param {Object} row
 * @returns {string[]}
 */
function operandSlots(row) {
  const spec = operationSpec(row)
  const count = spec && !spec.acceptsAny ? Math.max(spec.operands.length, row.operands.length) : Math.max(row.operands.length, 1, addedSlots.value.get(row.index) ?? 0)
  return Array.from({ length: count }, (_, position) => row.operands[position] ?? '')
}
const operandsAreFixed = (row) => !!operationSpec(row) && !operationSpec(row).acceptsAny
const operandLabel = (row, position) => operationSpec(row)?.operands[position] ?? ''

/**
 * Sets an operand; the first names an unnamed item, apart from the others, as CUFLynx seeds it.
 *
 * @param {Object} row
 * @param {number} position
 * @param {string} name - '' to clear it.
 */
function changeOperand(row, position, name) {
  const operands = operandSlots(row)
  operands[position] = name
  const change = { operands }
  if (isOnePoint(row) && !row.name && position === 0 && name) change.name = findFreeItemName(props.document, name)
  edit(row, change)
}

/**
 * Adds a slot for a variable to an operation that takes any number, after those shown. The document keeps no blank
 * operand, so the slot is the editor's until it is filled.
 *
 * @param {Object} row
 */
function addOperand(row) {
  addedSlots.value = new Map([...addedSlots.value, [row.index, operandSlots(row).length + 1]])
}

/**
 * Changes the operation, dropping the kwargs it doesn't take and the operands past those it reads, as CUFLynx does.
 *
 * @param {Object} row
 * @param {string} operation
 */
function changeOperation(row, operation) {
  const spec = props.vocabulary.operations.find(({ name }) => name === operation)
  const operationKwargs = spec && !spec.acceptsAny ? Object.fromEntries(Object.entries(row.operationKwargs).filter(([name]) => spec.kwargs.some((field) => field.name === name))) : row.operationKwargs
  const operands = spec && !spec.acceptsAny ? Array.from({ length: spec.operands.length }, (_, position) => row.operands[position] ?? '') : row.operands
  edit(row, { operation, operationKwargs, operands })
  // Its settings and operands are in the details: open them, so they are seen.
  if (spec && (spec.kwargs.length || spec.operands.length > 1)) expanded.value = new Set([...expanded.value, row.index])
}

/**
 * Lists the kwargs a func takes, then those the item has that it doesn't name.
 *
 * @param {Object|null} spec
 * @param {Object} kwargs
 * @returns {Array<{name: string, default: *, type: string}>}
 */
function kwargFields(spec, kwargs) {
  const fields = spec?.kwargs ?? []
  return [...fields, ...Object.keys(kwargs).filter((name) => !fields.some((field) => field.name === name)).map((name) => ({ name, default: null, type: 'any' }))]
}

/**
 * Sets or unsets a kwarg.
 *
 * @param {Object} row
 * @param {'operationKwargs'|'costKwargs'} group
 * @param {string} name
 * @param {*} value - Undefined to unset it.
 */
function setKwarg(row, group, name, value) {
  const kwargs = { ...row[group] }
  if (value === undefined) delete kwargs[name]
  else kwargs[name] = value
  edit(row, { [group]: kwargs })
}

/**
 * The other items an operation's argument may name.
 *
 * @param {Object} row
 * @returns {string[]}
 */
const referenceNames = (row) => items.value.filter((item) => !row.figure.points.some((point) => point.index === item.index) && item.name).map((item) => item.name)

// The kwargs of an item's operation that may name another item, which a reference is made for.
const referenceKwargs = (row) => (operationSpec(row)?.kwargs ?? []).filter(({ type }) => type === 'data_item' || type === 'number_or_data_item')
// The operations a reference may take: those of one operand, which it reduces.
const referenceOperations = computed(() => props.vocabulary.operations.filter(({ operands, acceptsAny }) => operands.length === 1 && !acceptsAny).map(({ name }) => name))

/**
 * Finds a cost func, among the host's or CA's own.
 *
 * @param {string} name
 * @returns {Object|undefined}
 */
const findCost = (name) => props.vocabulary.costTypes?.find((entry) => entry.name === name) ?? DATA_ITEM_COST_TYPES.find((entry) => entry.name === name)
const costSpec = (row) => findCost(row.costType || props.vocabulary.defaultCostType) ?? null
const costOptions = (row) => [...props.vocabulary.costTypes, ...(row.costType && !props.vocabulary.costTypes.some(({ name }) => name === row.costType) ? [{ name: row.costType }] : [])]

/**
 * Names the default cost, as CUFLynx does, so the items without one say what scores them.
 *
 * @returns {string}
 */
const describeDefaultCost = () => (props.vocabulary.defaultCostType ? `(default — ${props.vocabulary.defaultCostType})` : '(default)')

/**
 * Names a cost func with CA's flags: MLE, combiner, AD.
 *
 * @param {Object} cost
 * @returns {string}
 */
function describeCost(cost) {
  const tags = [cost.isMLE && 'MLE', cost.isCombiner && 'combiner', cost.differentiable && 'AD'].filter(Boolean)
  return tags.length ? `${cost.name} — ${tags.join(', ')}` : cost.name
}

/**
 * Changes the cost func, dropping the kwargs it doesn't take when it says what it takes.
 *
 * @param {Object} row
 * @param {string} costType
 */
function changeCostType(row, costType) {
  const spec = findCost(costType || props.vocabulary.defaultCostType)
  const costKwargs = spec && spec.acceptsAny === false ? Object.fromEntries(Object.entries(row.costKwargs).filter(([name]) => spec.kwargs.some((field) => field.name === name))) : row.costKwargs
  edit(row, { costType, costKwargs })
}
</script>
