import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import ShownStars from './ShownStars.vue'

const show = (stars: number) => {
  const { element } = mount(ShownStars, { props: { stars } })
  const parts = [...element.querySelectorAll('.part')]
  return {
    label: element.getAttribute('aria-label'),
    full: element.querySelectorAll('.full').length,
    partial: parts.map((part) => [...element.children].indexOf(part.closest('svg')!)),
    /** From the left of the star, which is 24 wide. */
    end: Number(element.querySelector('rect')?.getAttribute('width')),
    outlines: element.querySelectorAll('path:not(.part)').length,
  }
}

it.each([1, 3, 5])('fills whole stars: %i', (stars) => {
  expect(show(stars)).toMatchObject({ label: `${stars} of 5 stars`, full: stars, partial: [], outlines: 5 })
})

it('fills only a part of the last star of an average', () => {
  expect(show(4.3)).toMatchObject({ label: '4.3 of 5 stars', full: 4, partial: [4], outlines: 5 })
  expect(show(1.7)).toMatchObject({ label: '1.7 of 5 stars', full: 1, partial: [1], outlines: 5 })
  expect(show(0.5)).toMatchObject({ label: '0.5 of 5 stars', full: 0, partial: [0], outlines: 5 })
  // Exactly to the middle.
  for (const stars of [0.5, 3.5, 4.5]) expect(show(stars).end).toBeCloseTo(12)
  expect(show(3.1).end).toBeLessThan(show(3.2).end)
})
