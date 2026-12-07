import { describe, expect, it } from 'vitest'
import { looksLikeImage, numbersIn, parseLabel } from './label.mjs'

const NOTHING = { appliance: null, watts: null, amps: null, volts: null, quote: null }

describe('parseLabel', () => {
  it('takes a clean answer', () => {
    expect(parseLabel('{"is_label": true, "appliance": "Kettle", "watts": 2200, "amps": null, "volts": 220, "printed": "220-240V~ 50/60Hz 1850-2200W"}')).toEqual({
      appliance: 'Kettle',
      watts: 2200,
      amps: null,
      volts: 220,
      quote: '220-240V~ 50/60Hz 1850-2200W',
    })
  })
  it('finds the object inside extra words or a code fence', () => {
    expect(parseLabel('Here it is:\n```json\n{"is_label":true,"appliance":null,"watts":900,"amps":4.0,"volts":230,"printed":"900 W 4,0 A"}\n```')).toMatchObject({ watts: 900, amps: 4 })
  })
  it('accepts numbers written as text, with a decimal comma', () => {
    expect(parseLabel('{"watts":"1500","amps":"6,5","volts":"230","printed":"1500 W / 6,5 A"}')).toMatchObject({ watts: 1500, amps: 6.5, volts: 230 })
  })
  it('rounds watts and volts to whole numbers and amps to two decimals', () => {
    expect(parseLabel('{"watts":1500.4,"amps":6.519,"volts":229.7,"printed":"1500 W 6.52 A"}')).toMatchObject({ watts: 1500, amps: 6.52, volts: 230 })
  })
  it('drops numbers outside what an appliance can be', () => {
    expect(parseLabel('{"watts":500000,"amps":0,"volts":12,"printed":"500000 W 0 A"}')).toEqual(NOTHING)
    expect(parseLabel('{"watts":-5,"amps":300,"volts":400,"printed":"-5 W 300 A"}')).toEqual(NOTHING)
  })
  it('returns only nulls when the model says it is not a label', () => {
    expect(parseLabel('{"is_label": false, "appliance": "Cat", "watts": 100, "printed": "100 meows"}')).toEqual(NOTHING)
  })
  it('returns no name or quote when no number was read', () => {
    expect(parseLabel('{"is_label": true, "appliance": "Fridge", "watts": null, "amps": null, "volts": 230, "printed": "230 V"}')).toEqual(NOTHING)
  })
  it('cuts long text and removes control characters', () => {
    const answer = parseLabel(JSON.stringify({ watts: 100, appliance: 'A'.repeat(100), printed: 'line one\nline\ttwo 100 W ' + 'x'.repeat(200) }))
    expect(answer?.appliance).toHaveLength(40)
    expect(answer?.quote).toHaveLength(120)
    expect(answer?.quote?.startsWith('line one line two 100 W')).toBe(true)
  })
  it('refuses a reply that is not a JSON object', () => {
    expect(parseLabel('I cannot read this.')).toBeNull()
    expect(parseLabel('{"watts": 100')).toBeNull()
    expect(parseLabel('[1,2,3]')).toBeNull()
    expect(parseLabel(undefined)).toBeNull()
  })
  it('ignores fields it did not ask for', () => {
    expect(parseLabel('{"watts": 800, "printed": "800W", "home_id": "x", "is_on": true}')).toEqual({ appliance: null, watts: 800, amps: null, volts: null, quote: '800W' })
  })
})

describe('parseLabel passes on only a number that is in the words copied from the plate', () => {
  it('drops watts with no copied words at all', () => {
    expect(parseLabel('{"watts": 800}')).toEqual(NOTHING)
  })
  it('drops watts the model added up: a 2 kW heater and a 370 W motor are not "2370 W"', () => {
    expect(parseLabel('{"is_label":true,"appliance":null,"watts":2370,"amps":null,"volts":220,"printed":"Heizung kW 2"}')).toEqual(NOTHING)
  })
  it('drops watts taken from a current: 13.9 A is not 13,900 W', () => {
    expect(parseLabel('{"is_label":true,"appliance":"air conditioner","watts":13900,"amps":null,"volts":230,"printed":"230V ~"}')).toEqual(NOTHING)
    expect(parseLabel('{"is_label":true,"appliance":"air conditioner","watts":13900,"amps":null,"volts":230,"printed":"CURRENT 9.3 A (13.9 A)"}')).toEqual(NOTHING)
  })
  it('keeps kilowatts turned into watts when the quote says kW', () => {
    expect(parseLabel('{"watts":3170,"volts":230,"printed":"INPUT 2.12 kW (3.17 kW)"}')).toMatchObject({ watts: 3170 })
    expect(parseLabel('{"watts":2000,"volts":220,"printed":"Heizung kW 2"}')).toMatchObject({ watts: 2000 })
    expect(parseLabel('{"watts":1500,"volts":220,"printed":"1,5 кВт"}')).toMatchObject({ watts: 1500 })
  })
  it('does not read a plain number as kilowatts', () => {
    expect(parseLabel('{"watts":2000,"printed":"Type 2 220 V"}')).toEqual(NOTHING)
  })
  it('keeps the watts and drops amps that are not in the quote', () => {
    expect(parseLabel('{"watts":110,"amps":0.9,"volts":220,"printed":"Puissance nom. 110W"}')).toMatchObject({ watts: 110, amps: null, volts: 220 })
  })
  it('keeps amps alone when they are in the quote', () => {
    expect(parseLabel('{"watts":null,"amps":0.7,"volts":230,"printed":"230 V ~ 50 Hz 0,7 A"}')).toMatchObject({ watts: null, amps: 0.7, volts: 230 })
  })
  it('reads thousands written with a comma, a dot or a space', () => {
    expect(parseLabel('{"watts":1400,"printed":"1,400 WATTS"}')).toMatchObject({ watts: 1400 })
    expect(parseLabel('{"watts":2200,"printed":"2.200 W"}')).toMatchObject({ watts: 2200 })
    expect(parseLabel('{"watts":2200,"printed":"2 200 W"}')).toMatchObject({ watts: 2200 })
  })
  it('reads Arabic-Indic and full-width digits', () => {
    expect(parseLabel('{"watts":1500,"printed":"١٥٠٠ واط"}')).toMatchObject({ watts: 1500 })
    expect(parseLabel('{"watts":750,"printed":"７５０Ｗ"}')).toMatchObject({ watts: 750 })
  })
})

describe('parseLabel drops watts and amps that cannot both be true', () => {
  it('drops both when the watts are more than volts times amps', () => {
    expect(parseLabel('{"printed":"230V / 13.9 kW / 13.9 A","watts":13900,"amps":13.9,"volts":230}')).toEqual(NOTHING)
    expect(parseLabel('{"printed":"220 V / 300 W / 1 A","watts":300,"amps":1,"volts":220}')).toEqual(NOTHING)
  })
  it('keeps both when they agree, also for a motor that draws more current than its watts suggest', () => {
    expect(parseLabel('{"printed":"110V/60Hz 1300W 12A","watts":1300,"amps":12,"volts":110}')).toMatchObject({ watts: 1300, amps: 12 })
    expect(parseLabel('{"printed":"220V~ / 110W / 0,9A","watts":110,"amps":0.9,"volts":220}')).toMatchObject({ watts: 110, amps: 0.9 })
    expect(parseLabel('{"printed":"220-240V 2400W 10A","watts":2400,"amps":10,"volts":220}')).toMatchObject({ watts: 2400, amps: 10 })
  })
  it('cannot compare without the volts, and keeps what it has', () => {
    expect(parseLabel('{"printed":"300 W 1 A","watts":300,"amps":1,"volts":null}')).toMatchObject({ watts: 300, amps: 1 })
  })
})

describe('numbersIn', () => {
  it('lists the numbers in label text', () => {
    expect(numbersIn('AC220-240V~50/60Hz 64W').sort((a, b) => a - b)).toEqual([50, 60, 64, 220, 240])
    expect(numbersIn('0,7 A')).toEqual([0.7])
    expect(numbersIn('no numbers')).toEqual([])
  })
})

describe('looksLikeImage', () => {
  it('knows JPEG, PNG and WebP by their first bytes', () => {
    expect(looksLikeImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('image/jpeg')
    expect(looksLikeImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]))).toBe('image/png')
    expect(looksLikeImage(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1'))).toBe('image/webp')
  })
  it('refuses anything else', () => {
    expect(looksLikeImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull()
    expect(looksLikeImage(Buffer.from('hello'))).toBeNull()
    expect(looksLikeImage(Buffer.alloc(0))).toBeNull()
  })
})
