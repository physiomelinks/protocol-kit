<template>
  <span class="variable-name" :title="name">
    <span v-if="parts.component" class="variable-name-component">{{ parts.component }}/</span><span class="variable-name-own">{{ parts.name }}</span>
  </span>
</template>

<script setup>
/**
 * A variable's `component/variable` name, which a narrow box cuts from the component first, so the variable's own name
 * is what stays in view (as PhLynx's pickers do). The full name is its title.
 */
import { computed } from 'vue'

import { splitVariableName } from './variableSearch.js'

const props = defineProps({
  // `component/variable`, or a name without a component.
  name: { type: String, required: true },
})

const parts = computed(() => splitVariableName(props.name))
</script>

<style scoped>
.variable-name {
  display: flex;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}

/* The component gives way, so the variable's own name stays whole. */
.variable-name-component {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--p-text-muted-color, #64748b);
}

/* It never shrinks, as even a fraction of a pixel ends it in an ellipsis; only a name wider than the box is cut. */
.variable-name-own {
  flex: 0 0 auto;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 600;
}
</style>
