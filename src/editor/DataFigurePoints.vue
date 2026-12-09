<template>
  <div class="od-wide od-figure" data-testid="od-figure-points">
    <template v-if="figure.kind === 'points'">
      <span class="od-has-help od-figure-heading" v-tooltip.top="FIGURE_HELP.points">points ({{ figure.points.length }})</span>
      <table class="od-points">
        <thead>
          <tr>
            <th>exp</th>
            <th>sub</th>
            <th>value</th>
            <th>std</th>
            <th>name</th>
            <th v-if="isEditable"></th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(point, position) in figure.points"
            :key="point.index"
            :class="{ 'od-invalid': problemsOf(point).length > 0, 'od-point-selected': point.index === selected }"
            data-testid="od-point-row"
            @click="emit('select', point.index)"
          >
            <template v-if="!isEditable">
              <td>{{ labelExperiment(document, point.experiment) }}</td>
              <td>{{ labelSubexperiment(document, point.experiment, point.subexperiment) }}</td>
              <td>{{ point.value ?? '—' }}</td>
              <td>{{ point.std ?? '—' }}</td>
              <td>{{ point.name || '—' }}</td>
            </template>
            <template v-else>
              <td>
                <select :value="point.experiment" aria-label="point exp" @change="(event) => changePoint(position, { experiment: Number(event.target.value) })">
                  <option v-for="experiment in experimentOptions(point)" :key="experiment" :value="experiment">{{ labelExperiment(document, experiment) }}</option>
                </select>
              </td>
              <td>
                <select :value="point.subexperiment" aria-label="point sub" @change="(event) => changePoint(position, { subexperiment: Number(event.target.value) })">
                  <option v-for="sub in subOptions(point)" :key="sub" :value="sub">{{ labelSubexperiment(document, point.experiment, sub) }}</option>
                </select>
              </td>
              <td><input type="number" step="any" :value="point.value" aria-label="point value" @change="(event) => changePoint(position, { value: readNumber(event.target.value) })" /></td>
              <td><input type="number" step="any" :value="point.std" aria-label="point std" @change="(event) => changePoint(position, { std: readNumber(event.target.value) })" /></td>
              <td><input type="text" :value="point.name" aria-label="point name" @change="(event) => changePoint(position, { name: event.target.value })" /></td>
              <td>
                <Button v-if="figure.points.length > 1" icon="pi pi-times" text rounded size="small" severity="danger" aria-label="remove point" @click="removePoint(position)" />
              </td>
            </template>
          </tr>
          <tr v-for="message in pointMessages" :key="message" class="od-point-error">
            <td colspan="6" class="od-error"><i class="pi pi-times-circle" aria-hidden="true"></i> {{ message }}</td>
          </tr>
        </tbody>
      </table>
    </template>
    <p v-else class="od-text" data-testid="od-series-summary">
      {{ describeSeries() }}
    </p>

    <FigureCsvImport
      v-if="isEditable"
      :document="document"
      :kind="figure.kind"
      :has-points="figure.kind === 'points'"
      :defaults="{ sub: figure.points[0].subexperiment, std: typeof figure.points[0].std === 'number' ? figure.points[0].std : undefined, obsDt: figure.points[0].obsDt ?? undefined }"
      @apply="apply"
    >
      <Button v-if="figure.kind === 'points'" label="Add point" icon="pi pi-plus" text size="small" @click="addPoint" />
    </FigureCsvImport>
  </div>
</template>

<script setup>
/**
 * A figure's points, under its details: a table of each point's place, value, std and name, and an import from a CSV
 * (FigureCsvImport) that replaces or adds to them. A time series is summed up, and imported as its samples.
 */
import { computed } from 'vue'

import Button from 'primevue/button'
import Tooltip from 'primevue/tooltip'

import FigureCsvImport from './FigureCsvImport.vue'
import { FIGURE_HELP } from './fieldHelp.js'
import { labelExperiment, labelSubexperiment } from './itemPlaces.js'
import { setFigurePoints, updateDataFigure } from '../core/dataFigures.js'
import { isMapping } from '../core/protocolShapes.js'

const vTooltip = Tooltip

const props = defineProps({
  // The obs_data document.
  document: { type: [Object, Array], required: true },
  // The figure, from listDataFigures.
  figure: { type: Object, required: true },
  // Whether its points can be changed.
  isEditable: { type: Boolean, default: true },
  // The messages CA gives an item, by its place in data_items.
  problems: { type: Function, default: () => [] },
  // The place in data_items of the item selected.
  selected: { type: Number, default: null },
})
const emit = defineEmits(['update:document', 'select'])

const simTimes = computed(() => (isMapping(props.document) && Array.isArray(props.document.protocol_info?.sim_times) ? props.document.protocol_info.sim_times : []))

const problemsOf = (point) => props.problems(point.index)
// The points' messages, each saying whose.
const pointMessages = computed(() => props.figure.points.flatMap((point) => problemsOf(point).map((message) => `${point.name || `point ${point.index + 1}`}: ${message}`)))

/**
 * Reads a number field: none for no text.
 *
 * @param {string} text
 * @returns {number|null}
 */
const readNumber = (text) => (text.trim() === '' || !Number.isFinite(Number(text)) ? null : Number(text))

const experimentOptions = (point) => [...new Set([...Array.from({ length: Math.max(1, simTimes.value.length) }, (_, experiment) => experiment), point.experiment])]
const subOptions = (point) => {
  const subs = simTimes.value[point.experiment]
  return [...new Set([...Array.from({ length: Math.max(1, Array.isArray(subs) ? subs.length : 0) }, (_, sub) => sub), point.subexperiment])]
}

/**
 * Sets the figure's points.
 *
 * @param {Array<Object>} points
 */
const emitPoints = (points) => emit('update:document', setFigurePoints(props.document, props.figure, points))

/**
 * Changes a point, keeping its sub-experiment within its experiment's.
 *
 * @param {number} position
 * @param {Object} change
 */
function changePoint(position, change) {
  const points = props.figure.points.map((point) => ({ ...point }))
  Object.assign(points[position], change)
  if ('experiment' in change) {
    const subs = simTimes.value[change.experiment]
    points[position].subexperiment = Math.min(points[position].subexperiment, Math.max(0, (Array.isArray(subs) ? subs.length : 1) - 1))
  }
  emitPoints(points)
}

/** Adds a point in the next experiment the figure hasn't, as its last point is in that experiment. */
function addPoint() {
  const last = props.figure.points.at(-1)
  const used = new Set(props.figure.points.map((point) => point.experiment))
  const free = Array.from({ length: simTimes.value.length }, (_, experiment) => experiment).find((experiment) => !used.has(experiment))
  emitPoints([...props.figure.points, { experiment: free ?? last.experiment, subexperiment: last.subexperiment, value: last.value, std: last.std }])
}

/**
 * Removes a point.
 *
 * @param {number} position
 */
const removePoint = (position) => emitPoints(props.figure.points.filter((_, at) => at !== position))

/**
 * Describes a series' samples.
 *
 * @returns {string}
 */
function describeSeries() {
  const point = props.figure.points[0]
  const count = Array.isArray(point.value) ? point.value.length : 0
  if (!count) return 'No samples yet: import a time series of t, value[, std].'
  const std = Array.isArray(point.std) ? 'a std per sample' : `std ${point.std ?? '—'}`
  return `${count} samples every ${point.obsDt ?? '—'} s from the start of the sub-experiment, ${std}.`
}

/**
 * Writes an import: the points placed, kept with the items already in their places, or the time series' samples.
 *
 * @param {Object} result - From FigureCsvImport.
 */
function apply(result) {
  if (props.figure.kind === 'series') {
    emit('update:document', updateDataFigure(props.document, props.figure, result))
    return
  }
  const { placed, std, mode } = result
  const at = (point, place) => point.experiment === place.experiment && point.subexperiment === place.subexperiment
  const imported = placed.map(({ row, place }) => {
    const existing = props.figure.points.find((point) => at(point, place))
    return { ...(existing ?? {}), experiment: place.experiment, subexperiment: place.subexperiment, value: row.value, std: row.std ?? std }
  })
  const kept = mode === 'merge' ? props.figure.points.filter((point) => !placed.some(({ place }) => at(point, place))) : []
  // A figure keeps one point at least, whose item new points copy: an import that replaces them all reuses the first.
  if (mode === 'replace' && !imported.some((point) => point.index != null)) imported[0] = { ...imported[0], index: props.figure.points[0].index, name: null }
  emitPoints([...kept, ...imported].sort((a, b) => a.experiment - b.experiment || a.subexperiment - b.subexperiment))
}
</script>

<style scoped>
.od-figure {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  margin-top: 0.3rem;
  font-size: 0.7rem;
  color: var(--p-text-muted-color, #64748b);
}

.od-figure-heading {
  align-self: flex-start;
}

.od-points {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.78rem;
  color: var(--p-text-color, currentColor);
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

.od-points tr.od-invalid td {
  background: color-mix(in srgb, var(--p-red-500, #ef4444) 12%, transparent);
}

.od-points tr[data-testid='od-point-row'] {
  cursor: pointer;
}

.od-points tr.od-point-selected td {
  background: color-mix(in srgb, var(--p-primary-color, #10b981) 12%, transparent);
}
</style>
