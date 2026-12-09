import { describe, expect, it } from 'vitest'

import { DATA_ITEM_OPERATIONS } from '../../src/core/dataItemVocabulary.js'
import { DATA_ITEM_COLUMNS } from '../../src/editor/dataItemColumns.js'
import { DATA_ITEM_HELP, OPERATION_HELP, PREDICTION_ITEM_HELP, describeOperation } from '../../src/editor/fieldHelp.js'
import { PREDICTION_ITEM_COLUMNS } from '../../src/editor/predictionItemColumns.js'

describe('fieldHelp', () => {
  it('explains every column of both kinds of item', () => {
    const shown = DATA_ITEM_COLUMNS.filter(({ place }) => place !== 'flag')
    expect(shown.filter(({ key }) => !DATA_ITEM_HELP[key])).toEqual([])
    expect(PREDICTION_ITEM_COLUMNS.filter(({ key }) => !PREDICTION_ITEM_HELP[key])).toEqual([])
  })

  it('describes every operation the kit offers, and exactly those', () => {
    expect(Object.keys(OPERATION_HELP).sort()).toEqual(DATA_ITEM_OPERATIONS.map(({ name }) => name).sort())
  })

  it('describes no operation as it is told, and a host’s own by its name', () => {
    expect(describeOperation('max_in_range')).toMatch(/^The largest value in a window/)
    expect(describeOperation('')).toBe('The variable as it is.')
    expect(describeOperation('', 'The whole trace.')).toBe('The whole trace.')
    expect(describeOperation('my_own_func')).toBe('my_own_func')
  })
})
