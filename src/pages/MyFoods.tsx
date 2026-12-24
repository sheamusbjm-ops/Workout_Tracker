import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { FoodForm } from '../components/FoodForm'
import { Empty, Page } from '../components/Page'
import { BackLink, Button, TextInput } from '../components/ui'
import { archiveFood, ownFoods } from '../db/nutrition'
import { searchFoods } from '../logic/commonFoods'
import { perServing } from '../logic/macros'

export function MyFoods() {
  const foods = useLiveQuery(() => ownFoods(), [])
  const [q, setQ] = useState('')
  const shown = useMemo(() => (q.trim() ? searchFoods(foods ?? [], q) : [...(foods ?? [])].sort((a, b) => a.name.localeCompare(b.name))), [foods, q])
  if (!foods) return null
  return (
    <Page title="My foods" back={<BackLink href="#/food">Food</BackLink>}>
      <a href="#/food/new" className="flex min-h-14 items-center justify-center rounded-xl bg-zinc-100 text-lg font-semibold text-zinc-950 active:bg-zinc-300">Add a food</a>
      {foods.length === 0 && <div className="mt-3"><Empty>Foods you make, scan or look up are kept here, ready to log again.</Empty></div>}
      {foods.length > 8 && <TextInput className="mt-3" placeholder="Search my foods" aria-label="Search my foods" value={q} onChange={(e) => setQ(e.target.value)} />}
      <ul className="mt-3">
        {shown.map((f) => {
          const { macros, serving } = perServing(f)
          return (
            <li key={f.ref} className="border-b border-zinc-900">
              <a href={`#/food/edit/${f.ref!.replace('food:', '')}`} className="flex min-h-14 items-center gap-3 py-2 active:bg-zinc-900">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{f.name}{f.brand && <span className="text-zinc-400"> · {f.brand}</span>}</span>
                  <span className="block truncate text-sm text-zinc-400">{serving.label} · {Math.round(macros.kcal)} cal · {Math.round(macros.protein_g)} g protein</span>
                </span>
                <span className="text-zinc-500" aria-hidden>›</span>
              </a>
            </li>
          )
        })}
      </ul>
      {q.trim() && shown.length === 0 && <p className="mt-3 text-zinc-300">None of your foods match “{q.trim()}”.</p>}
      {foods.some((f) => f.source === 'off') && (
        <p className="mt-4 text-xs text-zinc-400">Foods found by barcode come from <a className="text-amber-200" href="https://openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, under the{' '}
          <a className="text-amber-200" href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License</a>.</p>
      )}
    </Page>
  )
}

export function EditFood({ id }: { id: number | null }) {
  const food = useLiveQuery(async () => (id === null ? undefined : (await ownFoods()).find((f) => f.ref === `food:${id}`) ?? null), [id])
  const done = () => { window.location.hash = '#/food/mine' }
  if (id !== null && food === undefined) return null
  return (
    <Page title={id === null ? 'Add a food' : 'Edit food'} back={<BackLink href="#/food/mine">My foods</BackLink>}>
      {food === null ? <Empty>This food was removed.</Empty> : (
        <>
          <FoodForm food={food} submit="Save" onSaved={done} />
          {food?.ref && (
            <Button variant="ghost" className="mt-2 w-full !text-red-400" onClick={async () => {
              if (confirm(`Remove ${food.name} from your foods? Days you already logged stay as they are.`)) { await archiveFood(food.ref!); done() }
            }}>Remove from my foods</Button>
          )}
        </>
      )}
    </Page>
  )
}
