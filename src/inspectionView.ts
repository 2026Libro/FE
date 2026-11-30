import { latest, type Book, type State } from './demoModel.ts'
import { locationLabel } from './bookLocation.ts'

export function inspectionView(state: State, available: Book[], query: string, zone: string, filter: string) {
  const search = query.trim().toLowerCase()
  const scoped = available.filter(book => {
    const observation = latest(state, book)
    const text = `${book.title} ${book.id} ${book.code} ${locationLabel(book.registered)} ${locationLabel(observation.place)}`.toLowerCase()
    return text.includes(search) && (zone === 'all' || book.zone === zone)
  })
  const groups = {
    all: scoped,
    normal: scoped.filter(book => latest(state, book).verdict === 'normal'),
    misplaced: scoped.filter(book => latest(state, book).verdict === 'misplaced'),
    other: scoped.filter(book => ['uncertain', 'unseen'].includes(latest(state, book).verdict)),
  }
  const matched = Object.hasOwn(groups, filter) ? groups[filter as keyof typeof groups] : scoped.filter(book => {
    const observation = latest(state, book)
    return filter === 'flag' ? !!observation.flag : observation.verdict === filter
  })
  return { matched, counts: { all: groups.all.length, normal: groups.normal.length, misplaced: groups.misplaced.length, other: groups.other.length } }
}
