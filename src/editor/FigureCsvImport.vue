<template>
  <div class="od-csv-reader">
    <div class="od-figure-actions">
      <slot></slot>
      <Button v-if="!importing" label="Import CSV" icon="pi pi-upload" text size="small" v-tooltip.top="columnsHelp" @click="fileInput.click()" />
      <Button v-if="!importing" label="Paste" icon="pi pi-clipboard" text size="small" v-tooltip.top="columnsHelp" @click="beginImport('', true)" />
      <slot v-if="!importing" name="after"></slot>
      <input ref="fileInput" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" class="od-visually-hidden" aria-label="CSV file" tabindex="-1" @change="readFile" />
    </div>

    <div v-if="importing" class="od-csv" data-testid="od-csv">
      <label v-if="importing.isPasting">
        Paste {{ columnsText }}, a row per line
        <textarea rows="5" :value="importing.text" aria-label="pasted CSV" @input="(event) => readText(event.target.value)"></textarea>
      </label>
      <p v-else class="od-csv-file">{{ importing.fileName }}: {{ parsed.rows.length }} rows</p>
      <p v-if="parsed.problem" class="od-error"><i class="pi pi-times-circle" aria-hidden="true"></i> {{ parsed.problem }}</p>

      <template v-if="kind === 'points' && parsed.rows.length">
        <div class="od-csv-options">
          <label>
            <span class="od-has-help" v-tooltip.top="FIGURE_HELP.input">x is</span>
            <select :value="importing.input" aria-label="x is" @change="(event) => changeInput(event.target.value)">
              <option v-for="key in inputs" :key="key" :value="key">{{ key }}</option>
              <option :value="BY_ORDER">(none: place rows in order)</option>
            </select>
          </label>
          <label v-if="importing.input === BY_ORDER">
            in experiment
            <select :value="importing.experiment" aria-label="in experiment" @change="(event) => placeByOrder({ experiment: readChoice(event.target.value) })">
              <option value="any">each in turn</option>
              <option v-for="(_, experiment) in simTimes" :key="experiment" :value="experiment">{{ labelExperiment(document, experiment) }}</option>
            </select>
          </label>
          <label>
            in sub-experiment
            <select :value="importing.sub" aria-label="in sub-experiment" @change="(event) => placeByOrder({ sub: readChoice(event.target.value) })">
              <option value="any">{{ importing.input === BY_ORDER ? 'each in turn' : 'any' }}</option>
              <option v-for="sub in maxSubs" :key="sub - 1" :value="sub - 1">{{ sub }}</option>
            </select>
          </label>
          <label v-if="!parsed.hasStd">
            std of every point
            <input type="number" step="any" v-model.number="importing.std" aria-label="std of every point" />
          </label>
          <label v-if="hasPoints">
            the points
            <select v-model="importing.mode" aria-label="the points">
              <option value="replace">replace those there</option>
              <option value="merge">add to those there</option>
            </select>
          </label>
        </div>
        <table class="od-points" data-testid="od-csv-preview">
          <thead>
            <tr>
              <th>x</th>
              <th>value</th>
              <th>std</th>
              <th>placed in</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(entry, position) in preview" :key="position" :class="{ 'od-unplaced': !entry.place }">
              <td>{{ entry.row.x }}</td>
              <td>{{ entry.row.value }}</td>
              <td>{{ entry.row.std ?? importing.std }}</td>
              <td>{{ entry.place ? `${labelExperiment(document, entry.place.experiment)}, sub ${entry.place.subexperiment + 1}` : entry.reason }}</td>
            </tr>
          </tbody>
        </table>
      </template>

      <template v-if="kind === 'series' && parsed.rows.length">
        <div class="od-csv-options">
          <label>
            obs_dt (s)
            <input type="number" step="any" v-model.number="importing.obsDt" aria-label="obs_dt" />
          </label>
          <label v-if="!parsed.hasStd">
            std of every sample
            <input type="number" step="any" v-model.number="importing.std" aria-label="std of every sample" />
          </label>
          <label class="od-check">
            <input type="checkbox" v-model="importing.shift" aria-label="shift to start at 0" />
            start it at the sub-experiment's start
          </label>
        </div>
        <p v-if="resampled.problem" class="od-error"><i class="pi pi-times-circle" aria-hidden="true"></i> {{ resampled.problem }}</p>
        <p v-else class="od-csv-file">{{ parsed.rows.length }} rows resampled to {{ resampled.value.length }} samples every {{ importing.obsDt }} s.</p>
      </template>

      <p v-if="blocked" class="od-csv-file">{{ blocked }}</p>
      <div class="od-figure-actions">
        <Button :label="applyLabel" icon="pi pi-check" size="small" :disabled="!canApply" @click="apply" />
        <Button label="Cancel" text size="small" @click="cancel" />
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * Imports a figure's points from a CSV, a file or pasted: `x, value[, std]` rows, each put where a protocol input is
 * nearest its x (or in experiments by row order), shown before they are applied; or, for a time series, `t, value[,
 * std]` resampled to obs_dt. It emits what was read for its host to write: `{placed, std, mode}` for points, `{value,
 * std, obsDt}` for a time series.
 */
import { computed, ref, watch } from 'vue'

import Button from 'primevue/button'
import Tooltip from 'primevue/tooltip'

import { FIGURE_HELP } from './fieldHelp.js'
import { labelExperiment } from './itemPlaces.js'
import { chooseOrderedPlaces, findMedianStep, listOrderedPlaces, listProtocolInputs, matchRowsToInput, parseFigureCsv, resampleSeries } from '../core/figureCsv.js'
import { isMapping } from '../core/protocolShapes.js'

// The x choice that puts rows in experiments by their order rather than by an input.
const BY_ORDER = ''
const vTooltip = Tooltip

const props = defineProps({
  // The obs_data document.
  document: { type: [Object, Array], required: true },
  // 'points' for `x, value[, std]` rows placed by an input, 'series' for a time series.
  kind: { type: String, default: 'points' },
  // Whether there are points to replace or add to, which the import asks which.
  hasPoints: { type: Boolean, default: false },
  // What an import starts with: the sub-experiment, std and obs_dt.
  defaults: { type: Object, default: () => ({}) },
  // Why it can't be applied yet, for a host that needs more first.
  blocked: { type: String, default: '' },
  applyLabel: { type: String, default: 'Apply' },
})
const emit = defineEmits(['apply', 'cancel'])

const simTimes = computed(() => (isMapping(props.document) && Array.isArray(props.document.protocol_info?.sim_times) ? props.document.protocol_info.sim_times : []))
const inputs = computed(() => listProtocolInputs(props.document))
const maxSubs = computed(() => Math.max(1, ...simTimes.value.map((subs) => (Array.isArray(subs) ? subs.length : 1))))
const columnsText = computed(() => (props.kind === 'points' ? 'x, value[, std]' : 't, value[, std]'))
const columnsHelp = computed(() => (props.kind === 'points' ? FIGURE_HELP.csv : FIGURE_HELP.seriesCsv))

const fileInput = ref(null)
// The import under way: its text, and how its rows are read.
const importing = ref(null)

/**
 * Begins an import, with the host's defaults.
 *
 * @param {string} text
 * @param {boolean} isPasting
 * @param {string} [fileName]
 */
function beginImport(text, isPasting, fileName = '') {
  const { sub = 0, std, obsDt } = props.defaults
  importing.value = {
    text,
    isPasting,
    fileName,
    input: inputs.value[0] ?? BY_ORDER,
    sub,
    experiment: 'any',
    // Whether row order's places follow the rows, until the user picks them.
    isPlacedByDefault: true,
    std: typeof std === 'number' && std > 0 ? std : 1,
    mode: 'replace',
    obsDt: obsDt ?? findMedianStep(parseFigureCsv(text).rows.map((row) => row.x)) ?? 0.1,
    shift: false,
  }
}

/**
 * Reads pasted text.
 *
 * @param {string} text
 */
function readText(text) {
  const wasEmpty = !importing.value.text.trim()
  importing.value.text = text
  // The first paste of a time series sets obs_dt from its own steps.
  if (wasEmpty && props.kind === 'series' && props.defaults.obsDt == null) importing.value.obsDt = findMedianStep(parseFigureCsv(text).rows.map((row) => row.x)) ?? importing.value.obsDt
}

/**
 * Reads a CSV file.
 *
 * @param {Event} event
 */
async function readFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (file) beginImport(await file.text(), false, file.name)
}

const parsed = computed(() => (importing.value ? parseFigureCsv(importing.value.text) : { rows: [], hasStd: false, problem: null }))

/**
 * Reads a place choice: 'any', or an index.
 *
 * @param {string} value
 * @returns {number|'any'}
 */
const readChoice = (value) => (value === 'any' ? 'any' : Number(value))

/**
 * Picks where rows go by their order, which they then keep.
 *
 * @param {{experiment?: number|'any', sub?: number|'any'}} choice
 */
function placeByOrder(choice) {
  Object.assign(importing.value, choice, { isPlacedByDefault: false })
}

/**
 * Picks the input x is, or none; with none, rows go in places enough for them.
 *
 * @param {string} input
 */
function changeInput(input) {
  importing.value.input = input
  if (input === BY_ORDER) Object.assign(importing.value, chooseOrderedPlaces(props.document, parsed.value.rows.length, numberOr(importing.value.sub)), { isPlacedByDefault: true })
  else importing.value.experiment = 'any'
}

const numberOr = (sub) => (sub === 'any' ? 0 : sub)

// Rows placed in order go where there is room for them all, until the user picks the places.
watch(
  () => parsed.value.rows.length,
  (count) => {
    if (importing.value?.input === BY_ORDER && importing.value.isPlacedByDefault) Object.assign(importing.value, chooseOrderedPlaces(props.document, count, numberOr(props.defaults.sub ?? 0)))
  },
  { immediate: true }
)

// Each row and the place it goes in, or why it goes in none.
const preview = computed(() => {
  if (!importing.value || props.kind !== 'points') return []
  const { input, sub } = importing.value
  if (input === BY_ORDER) {
    const places = listOrderedPlaces(props.document, { experiment: importing.value.experiment, sub })
    const reason = `no place left: these choices give ${places.length} place${places.length === 1 ? '' : 's'} for ${parsed.value.rows.length} rows`
    return parsed.value.rows.map((row, position) => ({ row, place: places[position] ?? null, reason }))
  }
  const result = matchRowsToInput(props.document, parsed.value.rows, { key: input, sub })
  return parsed.value.rows.map((row) => {
    const matched = result.matched.find((entry) => entry.row === row)
    if (matched) return { row, place: matched, reason: '' }
    if (result.ambiguous.some((entry) => entry.row === row)) return { row, place: null, reason: `${input} has this value in several places: pick its sub-experiment` }
    if (result.duplicates.some((entry) => entry.row === row)) return { row, place: null, reason: 'another row is already there' }
    return { row, place: null, reason: `no place where ${input} is near ${row.x}` }
  })
})

const resampled = computed(() =>
  importing.value && props.kind === 'series' ? resampleSeries(parsed.value.rows, importing.value.obsDt, { shift: importing.value.shift }) : { value: [], std: null, problem: null }
)

const canApply = computed(() => {
  if (!importing.value || props.blocked || parsed.value.problem) return false
  if (!parsed.value.hasStd && !(importing.value.std > 0)) return false
  if (props.kind === 'series') return !resampled.value.problem && resampled.value.value.length > 0
  return preview.value.some((entry) => entry.place)
})

/** Passes on what was read, and closes. */
function apply() {
  if (!canApply.value) return
  const { std, mode, obsDt } = importing.value
  if (props.kind === 'series') emit('apply', { value: resampled.value.value, std: resampled.value.std ?? std, obsDt })
  else emit('apply', { placed: preview.value.filter((entry) => entry.place), std, mode })
  importing.value = null
}

/** Drops the import. */
function cancel() {
  importing.value = null
  emit('cancel')
}

defineExpose({ beginImport })
</script>

<style scoped>
.od-csv-reader {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.78rem;
  color: var(--p-text-color, currentColor);
}

.od-figure-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
}

.od-visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}

.od-csv {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.5rem;
  border: 1px dashed var(--p-content-border-color, #e2e8f0);
  border-radius: 6px;
}

.od-csv-file {
  margin: 0;
  color: var(--p-text-muted-color, #64748b);
}

.od-csv-options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
  gap: 0.4rem;
}

/* Labels here stack their caption over the field, whatever the section around them does. */
.od-csv label {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  font-size: 0.7rem;
  color: var(--p-text-muted-color, #64748b);
}

.od-csv label.od-check {
  flex-direction: row;
  align-items: center;
  gap: 0.35rem;
}

.od-points {
  width: 100%;
  border-collapse: collapse;
}

.od-points th {
  padding: 0 0.25rem;
  font-size: 0.68rem;
  font-weight: normal;
  text-align: left;
  text-transform: uppercase;
  color: var(--p-text-muted-color, #64748b);
}

.od-points td {
  padding: 0.1rem 0.25rem;
}

.od-points tr.od-unplaced td {
  color: var(--p-text-muted-color, #64748b);
  font-style: italic;
}
</style>
