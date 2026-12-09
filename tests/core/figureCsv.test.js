import { describe, expect, it } from 'vitest'

import { chooseOrderedPlaces, findMedianStep, listInputPlaces, listOrderedPlaces, listProtocolInputs, matchRowsToInput, parseFigureCsv, resampleSeries } from '../../src/core/figureCsv.js'

const DOCUMENT = {
  protocol_info: {
    pre_times: [0, 0, 0],
    sim_times: [[1, 2], [1, 2], [1, 2]],
    params_to_change: { 'm/V_step': [[-80, -40], [-80, -20], [-80, 0]], 'm/trace': [['a.csv', 'b.csv'], ['a.csv', 'b.csv'], ['a.csv', 'b.csv']] },
  },
}

describe('parseFigureCsv', () => {
  it('reads two or three columns, with or without a header, by any separator', () => {
    expect(parseFigureCsv('V,I\n-40,-1.2\n-20,-2.5')).toEqual({ rows: [{ x: -40, value: -1.2, std: null }, { x: -20, value: -2.5, std: null }], hasStd: false, problem: null })
    expect(parseFigureCsv('-40\t-1.2\t0.1\n-20\t-2.5\t0.2').rows[1]).toEqual({ x: -20, value: -2.5, std: 0.2 })
  })

  it('says what is wrong', () => {
    expect(parseFigureCsv('a,b').problem).toMatch(/No rows/)
    expect(parseFigureCsv('1,2,0.1\n2,3').problem).toMatch(/Some rows have a std/)
    expect(parseFigureCsv('1,2,0').problem).toMatch(/above 0/)
  })
})

describe('matchRowsToInput', () => {
  it('lists the inputs, and their numbers in a sub-experiment or in any', () => {
    expect(listProtocolInputs(DOCUMENT)).toEqual(['m/V_step', 'm/trace'])
    expect(listInputPlaces(DOCUMENT, 'm/V_step', 1).map((place) => place.input)).toEqual([-40, -20, 0])
    expect(listInputPlaces(DOCUMENT, 'm/trace', 1)).toEqual([])
    expect(listInputPlaces(DOCUMENT, 'm/V_step', 'any')).toHaveLength(6)
  })

  it('puts digitised rows at the nearest step, reporting those far from any, taken twice, or in several places', () => {
    const { rows } = parseFigureCsv('-39.6,-1.2\n-20.3,-2.5\n0.2,-1.9\n15,-1\n-19.9,-2.4')
    const result = matchRowsToInput(DOCUMENT, rows, { key: 'm/V_step', sub: 1 })
    expect(result.matched.map(({ experiment, subexperiment, input }) => [experiment, subexperiment, input])).toEqual([[0, 1, -40], [1, 1, -20], [2, 1, 0]])
    expect(result.unmatched.map((row) => row.x)).toEqual([15])
    expect(result.duplicates.map(({ row }) => row.x)).toEqual([-19.9])
    const any = matchRowsToInput(DOCUMENT, parseFigureCsv('-80,1\n-40,2').rows, { key: 'm/V_step', sub: 'any' })
    expect(any.ambiguous[0].places).toHaveLength(3)
    expect(any.matched.map(({ experiment, subexperiment }) => [experiment, subexperiment])).toEqual([[0, 1]])
  })
})

describe('resampleSeries', () => {
  it('resamples a trace onto even steps from the start of the sub-experiment', () => {
    const { rows } = parseFigureCsv('0,0\n0.15,1.5\n0.4,2')
    expect(findMedianStep(rows.map((row) => row.x))).toBe(0.2)
    const series = resampleSeries(rows, 0.1)
    expect(series.problem).toBeNull()
    expect(series.value.map((value) => Number(value.toFixed(6)))).toEqual([0, 1, 1.6, 1.8, 2])
    expect(series.std).toBeNull()
  })

  it('shifts a late trace when asked, and says why it cannot otherwise', () => {
    const { rows } = parseFigureCsv('1,0,0.1\n1.2,2,0.3')
    expect(resampleSeries(rows, 0.1).problem).toMatch(/starts at 1/)
    const shifted = resampleSeries(rows, 0.1, { shift: true })
    expect(shifted.value.map((value) => Number(value.toFixed(6)))).toEqual([0, 1, 2])
    expect(shifted.std.map((value) => Number(value.toFixed(6)))).toEqual([0.1, 0.2, 0.3])
  })
})

describe('listOrderedPlaces and chooseOrderedPlaces', () => {
  const STEPS = { protocol_info: { pre_times: [0, 0], sim_times: [[1, 1, 1, 1], [1, 1]], params_to_change: {} } }

  it('lists the places rows go in by order: every sub-experiment in turn, or one experiment, or one sub-experiment', () => {
    expect(listOrderedPlaces(STEPS)).toHaveLength(6)
    expect(listOrderedPlaces(STEPS, { experiment: 0 }).map((place) => place.subexperiment)).toEqual([0, 1, 2, 3])
    expect(listOrderedPlaces(STEPS, { sub: 2 })).toEqual([{ experiment: 0, subexperiment: 2 }])
    expect(listOrderedPlaces(null)).toEqual([{ experiment: 0, subexperiment: 0 }])
  })

  it('puts rows an experiment each when there are enough, else in the sub-experiments of one with enough, else in all', () => {
    expect(chooseOrderedPlaces(STEPS, 2, 1)).toEqual({ experiment: 'any', sub: 1 })
    expect(chooseOrderedPlaces(STEPS, 4, 1)).toEqual({ experiment: 0, sub: 'any' })
    expect(chooseOrderedPlaces(STEPS, 5)).toEqual({ experiment: 'any', sub: 'any' })
  })
})
