import { describe, expect, it } from 'vitest'
import { bulgeAt, bulgeOf, spineArc } from '../opening/spineArc.ts'
import { stepAt, timesOf } from './times.ts'

describe('the times of a cover that is being made', () => {
  it.each([0, 1, 5])('are one after the other with %i shapes', (shapes) => {
    const { firstCut, secondCut, spread, roll, stamps, label, join, flip, glue, lower, close, show, ready, end } = timesOf(shapes)
    const all = [firstCut, secondCut, spread, roll, stamps, label, join, flip, glue, lower, close, show, ready, end]
    expect(all).toEqual([...all].sort((a, b) => a - b))
  })

  it('take about 8 seconds for a full cover', () => {
    expect(timesOf(5).ready).toBeCloseTo(8, 1)
  })

  it('say what is happening', () => {
    const times = timesOf(2)
    const moments = [0, times.roll, times.stamps, times.label, times.join, times.glue, times.close, times.show, times.end]
    expect(moments.map((moment) => stepAt(times, moment))).toEqual([
      'Cutting the boards',
      'Rolling on the colors',
      'Stamping your design',
      'Stamping your design',
      'Joining the cover',
      'Gluing in the pages',
      'Gluing in the pages',
      '',
      '',
    ])
  })
})

it('bends the spine along the same arc as on the shelf', () => {
  for (const { x, z } of spineArc(40)) expect(bulgeAt(x - 20, 40)).toBeCloseTo(z)
  expect(bulgeAt(0, 40)).toBeCloseTo(bulgeOf(40))
})
