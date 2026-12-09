<template>
  <div class="od-section-row">
    <h3 class="od-section">
      <span class="od-section-key">{{ sectionKey }}</span>
      <span class="od-section-summary">{{ help.summary }}</span>
      <button type="button" class="od-help-button" :aria-label="`About ${sectionKey}`" :aria-description="help.detail" v-tooltip.top="help.detail">
        <i class="pi pi-info-circle" aria-hidden="true"></i>
      </button>
    </h3>
    <slot></slot>
  </div>
</template>

<script setup>
/**
 * A section's heading in the obs_data editor: its raw key, as obs_data.json has it, what it holds in plain words, and
 * more in a tooltip. Its slot holds the section's actions, at the right.
 */
import { computed } from 'vue'

import Tooltip from 'primevue/tooltip'

import { SECTION_HELP } from './fieldHelp.js'

const props = defineProps({
  // One of SECTION_HELP's keys.
  sectionKey: { type: String, required: true },
})

const vTooltip = Tooltip
const help = computed(() => SECTION_HELP[props.sectionKey])
</script>
