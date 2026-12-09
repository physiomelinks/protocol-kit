<template>
  <div class="od-wide od-reference" data-testid="od-reference">
    <Button
      v-if="!form"
      :label="kwargs.length === 1 ? `Make a reference for ${kwargs[0].name}…` : 'Make a reference…'"
      icon="pi pi-link"
      text
      size="small"
      v-tooltip.top="FIGURE_HELP.reference"
      @click="start"
    />
    <div v-else class="od-reference-form">
      <div class="od-reference-fields">
        <label v-if="kwargs.length > 1">
          for
          <select v-model="form.kwarg" aria-label="reference kwarg">
            <option v-for="kwarg in kwargs" :key="kwarg.name" :value="kwarg.name">{{ kwarg.name }}</option>
          </select>
        </label>
        <label>
          operation
          <select v-model="form.operation" aria-label="reference operation">
            <option v-for="operation in operations" :key="operation" :value="operation" :title="describeOperation(operation)">{{ operation }}</option>
          </select>
        </label>
        <label>
          of
          <VariableCell v-model="form.operand" :variables="variables" aria-label="reference variable" />
        </label>
        <label>
          over sub-experiment
          <select v-model.number="form.subexperiment" aria-label="reference sub-experiment">
            <option v-for="sub in subOptions" :key="sub" :value="sub">{{ labelSubexperiment(document, experiments[0], sub) }}</option>
          </select>
        </label>
      </div>
      <p class="od-reference-summary">{{ summary }}</p>
      <div class="od-reference-actions">
        <Button label="Add reference" icon="pi pi-check" size="small" :disabled="!form.operand" @click="apply" />
        <Button label="Cancel" text size="small" severity="secondary" @click="form = null" />
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * Makes a reference a group's points divide by, or compare with, through a kwarg of their operation that names
 * another item: a data item of weight 0, not scored, that reduces a variable over a sub-experiment of each point's
 * experiment, and sets the kwarg of every point to it (setFigureReference).
 */
import { computed, ref } from 'vue'

import Button from 'primevue/button'
import Tooltip from 'primevue/tooltip'

import VariableCell from './VariableCell.vue'
import { FIGURE_HELP, describeOperation } from './fieldHelp.js'
import { labelSubexperiment } from './itemPlaces.js'
import { setFigureReference } from '../core/dataFigures.js'
import { isMapping } from '../core/protocolShapes.js'

const vTooltip = Tooltip

const props = defineProps({
  // The obs_data document.
  document: { type: [Object, Array], required: true },
  // The group, from listDataFigures.
  figure: { type: Object, required: true },
  // The kwargs of its operation that may name another item.
  kwargs: { type: Array, required: true },
  // The operations a reference may take: those of one operand.
  operations: { type: Array, required: true },
  // The variables, time among them.
  variables: { type: Array, default: () => [] },
})
const emit = defineEmits(['update:document'])

const experiments = computed(() => [...new Set(props.figure.points.map((point) => point.experiment))].sort((a, b) => a - b))
// The sub-experiments of the points' experiments.
const subOptions = computed(() => {
  const simTimes = isMapping(props.document) && Array.isArray(props.document.protocol_info?.sim_times) ? props.document.protocol_info.sim_times : []
  const count = Math.max(1, ...experiments.value.map((experiment) => (Array.isArray(simTimes[experiment]) ? simTimes[experiment].length : 1)))
  return Array.from({ length: count }, (_, sub) => sub)
})

const form = ref(null)

/** Opens the form: the mean of the points' variable over the first sub-experiment, by default. */
function start() {
  form.value = {
    kwarg: props.kwargs[0].name,
    operation: props.operations.includes('mean') ? 'mean' : props.operations[0],
    operand: props.figure.shared.operands[0] ?? '',
    subexperiment: 0,
  }
}

const summary = computed(() => {
  if (!form.value) return ''
  const count = experiments.value.length
  const where = count === 1 ? 'one data item' : `a data item in each of the points' ${count} experiments`
  return `Adds ${where}, the ${form.value.operation} of ${form.value.operand || '…'} over sub-experiment ${form.value.subexperiment + 1}, of weight 0 so it isn't scored, and sets ${form.value.kwarg} of every point to it.`
})

/** Makes the reference. */
function apply() {
  emit('update:document', setFigureReference(props.document, props.figure, form.value))
  form.value = null
}
</script>

<style scoped>
.od-reference-form {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.5rem;
  border: 1px dashed var(--p-content-border-color, #e2e8f0);
  border-radius: 6px;
}

.od-reference-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
  gap: 0.4rem;
}

.od-reference-summary {
  margin: 0;
  font-size: 0.75rem;
  color: var(--p-text-muted-color, #64748b);
}

.od-reference-actions {
  display: flex;
  gap: 0.25rem;
}
</style>
