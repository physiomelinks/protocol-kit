import { describe, expect, it } from 'vitest'

import { labelExperiment, labelSubexperiment } from '../../src/editor/itemPlaces.js'

const DOCUMENT = { protocol_info: { pre_times: [100, 100], sim_times: [[50, 200], [50, 'x']], experiment_labels: ['V_step -20', ''] } }

describe('labelExperiment', () => {
  it('names an experiment by its label, else by its number from 1, as the timeline does', () => {
    expect(labelExperiment(DOCUMENT, 0)).toBe('V_step -20')
    expect(labelExperiment(DOCUMENT, 1)).toBe('Experiment 2')
    expect(labelExperiment(DOCUMENT, 5)).toBe('Experiment 6')
    expect(labelExperiment([], 0)).toBe('Experiment 1')
  })
})

describe('labelSubexperiment', () => {
  it('numbers a sub-experiment from 1, with its window after the warm-up', () => {
    expect(labelSubexperiment(DOCUMENT, 0, 0)).toBe('1 · 0–50 s')
    expect(labelSubexperiment(DOCUMENT, 0, 1)).toBe('2 · 50–250 s')
  })

  it('gives the number alone for a sub-experiment the protocol hasn’t, or whose lengths aren’t numbers', () => {
    expect(labelSubexperiment(DOCUMENT, 0, 2)).toBe('3')
    expect(labelSubexperiment(DOCUMENT, 1, 1)).toBe('2')
    expect(labelSubexperiment(DOCUMENT, 4, 0)).toBe('1')
    expect(labelSubexperiment([], 0, 0)).toBe('1')
  })
})
