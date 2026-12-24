import { useState } from 'react'
import { isBarcode } from '../db/foodLookup'
import { saveFood, updateFood } from '../db/nutrition'
import type { FoodItem } from '../logic/commonFoods'
import { normalizeBarcode } from '../logic/barcode'
import { MACRO_FIELDS, macroText, parseAmount, perServing, readMacros, type MacroText } from '../logic/macros'
import { ScanButton } from './ScanButton'
import { Button, Label, TextInput } from './ui'
import { useOnce } from './useOnce'

export function MacroInputs({ value, onChange }: { value: MacroText; onChange: (t: MacroText) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {MACRO_FIELDS.map(([k, label]) => (
        <label key={k}><Label>{label}</Label>
          <TextInput inputMode="decimal" value={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.value })} /></label>
      ))}
    </div>
  )
}

/** Make a food, or change one of your own. Numbers are always for one serving, like a label. */
export function FoodForm({ food, name: startName = '', barcode: startBarcode = '', submit, onSaved }: {
  food?: FoodItem; name?: string; barcode?: string; submit: string; onSaved: (f: FoodItem) => void
}) {
  const start = food && perServing(food)
  const [name, setName] = useState(food?.name ?? startName)
  const [brand, setBrand] = useState(food?.brand ?? '')
  const [serving, setServing] = useState(start?.serving.label ?? '')
  const [grams, setGrams] = useState(start?.serving.grams ? String(start.serving.grams) : '')
  const [barcode, setBarcode] = useState(food?.barcode ?? startBarcode)
  const [macros, setMacros] = useState(() => macroText(start?.macros))
  const m = readMacros(macros)
  const g = grams.trim() === '' ? null : parseAmount(grams)
  const badGrams = grams.trim() !== '' && !g
  const badBarcode = barcode.trim() !== '' && !isBarcode(barcode)
  const ok = name.trim() !== '' && m !== null && !badGrams && !badBarcode

  const once = useOnce()
  const save = () => once('save', async () => {
    if (!ok) return
    const values = {
      name, brand, source: food?.source ?? 'custom' as const, barcode: barcode.trim() ? normalizeBarcode(barcode) : null,
      base_grams: g, servings: [{ label: serving.trim() || '1 serving', grams: g }], ...m,
    }
    onSaved(food?.ref ? await updateFood(food.ref, values) : await saveFood(values))
  })
  return (
    <div className="space-y-3">
      <p className="text-sm text-dim">Copy the numbers for one serving from the label.{food ? ' Days you already logged stay as they are.' : ' It’s saved in My foods on this phone.'}</p>
      <label className="block"><Label>Name</Label><TextInput value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
      <label className="block"><Label>Brand (optional)</Label><TextInput value={brand} maxLength={60} onChange={(e) => setBrand(e.target.value)} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label><Label>One serving is</Label><TextInput placeholder="1 bar" maxLength={40} value={serving} onChange={(e) => setServing(e.target.value)} /></label>
        <label><Label>Grams (optional)</Label><TextInput inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} /></label>
      </div>
      <MacroInputs value={macros} onChange={setMacros} />
      <div>
        <div className="flex items-end gap-2">
          <label className="min-w-0 flex-1"><Label>Barcode (optional)</Label><TextInput inputMode="numeric" value={barcode} onChange={(e) => setBarcode(e.target.value)} /></label>
          <ScanButton onFound={setBarcode}>Scan</ScanButton>
        </div>
        {badBarcode && <p role="alert" className="mt-1 text-sm text-mark">A barcode number has 8 to 14 digits.</p>}
      </div>
      <Button variant="primary" className="min-h-14 w-full" disabled={!ok} onClick={save}>{submit}</Button>
    </div>
  )
}
