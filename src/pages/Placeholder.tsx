import { Empty, Page } from '../components/Page'

export function Placeholder({ title, note }: { title: string; note: string }) {
  return (
    <Page title={title}>
      <Empty>{note}</Empty>
    </Page>
  )
}
