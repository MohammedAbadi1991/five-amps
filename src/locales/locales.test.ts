import { describe, expect, it } from 'vitest'
import { CATALOG, PRESETS } from '../lib/catalog'
import { ar } from './ar'
import { en } from './en'

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('translations', () => {
  it('Arabic has every English key and no others', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort())
  })
  it('each Arabic text uses the same placeholders as the English one', () => {
    for (const key of Object.keys(en)) {
      expect(placeholders(ar[key] ?? ''), key).toEqual(placeholders(en[key]))
    }
  })
  it('no text is empty', () => {
    for (const table of [en, ar]) {
      for (const [key, text] of Object.entries(table)) expect(text.trim().length, key).toBeGreaterThan(0)
    }
  })
  it('every catalogue appliance and every preset has its texts', () => {
    for (const item of CATALOG) expect(en[`cat.${item.key}`], item.key).toBeTruthy()
    for (const preset of PRESETS) {
      for (const part of ['title', 'hint', 'label']) expect(en[`preset.${preset.key}.${part}`], preset.key).toBeTruthy()
    }
  })
})
