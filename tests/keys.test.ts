import { describe, expect, it } from 'vitest'
import { isExerciseKey } from '../src/lib/keys'

const doc = (helperOpen = false, modal = false) => ({ body: { classList: { contains: () => helperOpen } }, querySelector: () => (modal ? {} : null) }) as unknown as Document
const key = (inside: string | null = null, extra: object = {}) =>
  ({ key: 'Enter', target: { closest: (sel: string) => (inside && sel.includes(inside) ? {} : null) }, ...extra }) as unknown as KeyboardEvent

describe('exercise shortcuts', () => {
  it('accepts a plain key on the exercise', () => {
    expect(isExerciseKey(key(), doc())).toBe(true)
  })
  it('ignores keys meant for the robot, a dialog or the browser', () => {
    expect(isExerciseKey(key(), doc(true))).toBe(false)
    expect(isExerciseKey(key(), doc(false, true))).toBe(false)
    for (const where of ['[role="dialog"]', '.ex-corner', '.mascot']) expect(isExerciseKey(key(where), doc())).toBe(false)
    for (const mod of ['ctrlKey', 'metaKey', 'altKey']) expect(isExerciseKey(key(null, { [mod]: true }), doc())).toBe(false)
  })
})
