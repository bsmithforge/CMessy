// Finds the entries of a list, whatever it is filtered, sorted and grouped by.
// Both databases have to give exactly the same answer, so text is always compared by its characters.

import { type RawBuilder, type SqlBool, sql } from 'kysely'
import { momentAt } from '../../shared/fields/date.ts'
import { plain } from '../../shared/keys.ts'
import type { Field } from '../../shared/types.ts'
import type { GroupValue, PartKind, Shape, Test } from '../../shared/views.ts'
import { isPostgres } from './column-types.ts'
import type { Database } from './database.ts'
import type { StoredType } from './types.ts'
import { mainLanguage } from './values.ts'

/** Where to find something that entries can be compared by. */
export interface Column {
  kind: PartKind
  /** Values for all languages, those of one language, a field that only some entries have, or a fact. */
  place: 'entries' | 'versions' | 'extra' | 'fact'
  /** The ID of the field, the kind and name of an extra one, or the name of the column for a fact. */
  key: string
  /** For a choice, the IDs of its options in order. For people, their IDs by name. */
  order: string[]
}

export interface Asked {
  match: Shape['match']
  conditions: { column: Column; is: Test; value?: unknown }[]
  /** Words that all have to be there somewhere. */
  text: string
  sort: { column: Column; down: boolean }[]
  group: { column: Column; down: boolean } | undefined
  trashed: boolean
}

export interface Around {
  brand: string
  zone: string
  /** Today, in that zone. */
  today: string
  /** The types whose entries may be mentioned. */
  seen: string[]
}

type Piece<T = unknown> = RawBuilder<T>
/** One step of the order. It is never empty, so that the next page can go on from any value. */
interface Step {
  by: Piece
  down: boolean
  /** Otherwise it is a number. */
  text?: true
}

export interface Found {
  rows: { id: string; group: GroupValue }[]
  /** Where the next page goes on, or null at the end. */
  next: Place | null
}
/** The values of each step, and the ID of an entry. */
export type Place = (string | number)[]

const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const words = (text: string) => plain(text).split(/\s+/).filter(Boolean)
const listOf = (values: unknown[]) => sql.join(values.map(each => sql`${each}`))

/** The pieces that every question is put together from. */
function pieces(db: Database, { brand, zone, today, seen }: Around) {
  const onPostgres = isPostgres(db)
  const exact = (text: Piece) => (onPostgres ? sql<string>`(${text}) collate "C"` : sql<string>`${text}`)
  const has = (text: Piece, part: string) =>
    onPostgres ? sql<SqlBool>`strpos(${text}, ${part}) > 0` : sql<SqlBool>`instr(${text}, ${part}) > 0`
  const each = (list: Piece) => (onPostgres ? sql`jsonb_array_elements_text(${list})` : sql`json_each(${list})`)
  const yes = (is: Piece) => sql<number>`case when ${is} then 1 else 0 end`

  const inside = ({ place, key }: Column) => {
    const column = { entries: 'entries.values', versions: 'main.values', extra: 'entries.extra_values', fact: '' }[
      place
    ]
    return {
      json: sql`${sql.ref(column)} -> cast(${key} as text)`,
      text: sql`${sql.ref(column)} ->> cast(${key} as text)`,
    }
  }
  const short = ({ place, key }: Column) =>
    sql`${sql.ref(place === 'versions' ? 'main.sort' : 'entries.sort')} ->> cast(${key} as text)`
  const fact = ({ key }: Column) => sql.ref(`entries.${key}`)
  const number = (column: Column) => sql<number>`cast(${inside(column).text} as double precision)`
  const isOn = (column: Column) => sql<SqlBool>`coalesce(cast(${inside(column).json} as text), '') = 'true'`
  const wordsFrom = ({ key }: Column) =>
    sql`words where words.entry_id = entries.id and words.language = ${mainLanguage} and words.field_id = ${key}`
  const linksFrom = (column: Column) =>
    sql`links where links.from_id = entries.id and links.field_id = ${column.place === 'extra' ? inside(column).text : column.key}`
  const targets = sql`links
    inner join entries as target on target.id = links.to_id
    inner join types as target_type on target_type.id = target.type_id
    inner join versions as target_main on target_main.entry_id = target.id and target_main.language = ${mainLanguage}`
  const targetTitle = sql`coalesce(target_main.sort ->> target_type.title_field, '')`
  const isSeen = seen.length ? sql<SqlBool>`target.type_id in (${listOf(seen)})` : sql<SqlBool>`1 = 0`

  const isEmpty = (column: Column): Piece<SqlBool> => {
    if (column.kind === 'link') return sql`not exists (select 1 from ${linksFrom(column)})`
    if (column.kind === 'rich_text')
      return sql`not exists (select 1 from texts where texts.entry_id = entries.id and texts.language = ${mainLanguage} and texts.field_id = ${column.key})`
    return sql`${inside(column).text} is null`
  }

  const anyOf = (column: Column, value: string[]): Piece<SqlBool> => {
    const { kind } = column
    if (kind === 'person') return sql`${fact(column)} in (${listOf(value)})`
    if (kind === 'link') return sql`exists (select 1 from ${linksFrom(column)} and links.to_id in (${listOf(value)}))`
    const { json, text } = inside(column)
    if (kind === 'choice') return sql`(${text} is not null and ${text} in (${listOf(value)}))`
    return sql`exists (select 1 from ${each(json)} as part where part.value in (${listOf(value)}))`
  }

  /** Both days count. */
  const betweenDays = (column: Column, from: string | undefined, to: string | undefined): Piece<SqlBool> => {
    if (column.kind === 'moment') {
      const at = exact(fact(column))
      const start = (day: string) => momentAt(`${day} 00:00`, zone)
      const limits = [
        ...(from ? [sql<SqlBool>`${at} >= ${start(from)}`] : []),
        ...(to ? [sql<SqlBool>`${at} < ${start(addDays(to, 1))}`] : []),
      ]
      return sql`(${sql.join(limits, sql` and `)})`
    }
    const day = exact(column.kind === 'date' ? inside(column).text : sql`substr(${short(column)}, 1, 10)`)
    const limits = [
      sql<SqlBool>`${day} is not null`,
      ...(from ? [sql<SqlBool>`${day} >= ${from}`] : []),
      ...(to ? [sql<SqlBool>`${day} <= ${to}`] : []),
    ]
    return sql`(${sql.join(limits, sql` and `)})`
  }

  const fits = ({ column, is, value }: Asked['conditions'][number]): Piece<SqlBool> => {
    const text = value as string
    const days = value as number
    const [low, high] = is === 'between' ? (value as [never, never]) : []
    switch (is) {
      case 'contains':
        return sql`exists (select 1 from ${wordsFrom(column)} and ${has(sql.ref('words.text'), plain(text).trim())})`
      case 'is':
        return sql`(${short(column)} is not null and ${short(column)} = ${text})`
      case 'starts_with':
        return sql`(${short(column)} is not null and substr(${short(column)}, 1, ${sql.lit([...text].length)}) = ${text})`
      case 'equals':
        return sql`${number(column)} = ${value}`
      case 'above':
        return sql`${number(column)} > ${value}`
      case 'below':
        return sql`${number(column)} < ${value}`
      case 'between':
        return column.kind === 'number'
          ? sql`${number(column)} between ${low} and ${high}`
          : betweenDays(column, low, high)
      case 'on':
        return betweenDays(column, text, text)
      case 'before':
        return betweenDays(column, undefined, addDays(text, -1))
      case 'after':
        return betweenDays(column, addDays(text, 1), undefined)
      case 'next_days':
        return betweenDays(column, today, addDays(today, days))
      case 'last_days':
        return betweenDays(column, addDays(today, -days), today)
      case 'any_of':
        return anyOf(column, value as string[])
      case 'none_of':
        return sql`not ${anyOf(column, value as string[])}`
      case 'yes':
        return isOn(column)
      case 'no':
        return sql`not ${isOn(column)}`
      case 'empty':
        return isEmpty(column)
      case 'not_empty':
        return sql`not (${isEmpty(column)})`
    }
  }

  /** Every word has to be somewhere, also in what the options of a choice are called. */
  const says = (text: string, types: Pick<StoredType, 'fields'>[]): Piece<SqlBool>[] => {
    const fields = types.flatMap(type => type.fields)
    const hidden = fields.filter(field => field.hidden).map(field => field.id)
    return words(text).map(word => {
      const named = fields.flatMap(field => optionsWith(field, word).map(option => ({ field, option })))
      const inOptions = named.map(({ field, option }) => {
        const column: Column = {
          kind: field.kind,
          place: field.perLanguage ? 'versions' : 'entries',
          key: field.id,
          order: [],
        }
        return sql<SqlBool>`${has(sql`coalesce(cast(${inside(column).json} as text), '')`, option)}`
      })
      const written = sql<SqlBool>`exists (
        select 1 from words where words.entry_id = entries.id and ${has(sql.ref('words.text'), word)}
        ${hidden.length ? sql`and words.field_id not in (${listOf(hidden)})` : sql``}
      )`
      return sql`(${sql.join([written, ...inOptions], sql` or `)})`
    })
  }

  /** Its place in a list, or the end. */
  const placeIn = (order: string[], value: Piece): Piece<number> =>
    order.length
      ? sql`case ${value} ${sql.join(
          order.map((each, i) => sql`when ${each} then ${sql.lit(i)}`),
          sql` `,
        )} else ${sql.lit(order.length)} end`
      : sql`0`

  const inText = (value: Piece, down: boolean): Step => ({ by: exact(sql`coalesce(${value}, '')`), down, text: true })

  /** What to sort by. Empty ones always come last, whichever way round. */
  const sortBy = ({ column, down }: { column: Column; down: boolean }, i = 0): Step[] => {
    const { kind, order } = column
    const last = { by: yes(isEmpty(column)), down: false }
    const text = (value: Piece) => [last, inText(value, down)]
    const { json, text: value } = inside(column)
    switch (kind) {
      case 'moment':
        return [inText(fact(column), down)]
      case 'person':
        return [{ by: placeIn(order, fact(column)), down }]
      case 'toggle':
        return [{ by: yes(isOn(column)), down }]
      case 'number':
        return [last, { by: sql`coalesce(${number(column)}, 0)`, down }]
      case 'date':
        return text(value)
      case 'date_time':
        return text(sql`${json} ->> 'at'`)
      case 'choice':
        return [last, { by: placeIn(order, value), down }]
      case 'choices':
        return [last, { by: placeIn(order, sql`${json} ->> 0`), down }]
      case 'long_text':
      case 'rich_text':
        return text(sql`(select substr(words.text, 1, 200) from ${wordsFrom(column)})`)
      case 'link': {
        // By what the first one is called that this person can see. Any others say only that they exist.
        const title = sql.ref(`first${i}.title`)
        const some = sql`exists (select 1 from ${linksFrom(column)})`
        return [
          { by: sql`case when ${title} is not null then 0 when ${some} then 1 else 2 end`, down: false },
          inText(title, down),
        ]
      }
      default:
        return text(short(column))
    }
  }

  /** The first link of each entry, all found at once, because looking for each of them is slow. */
  const joinFirst = (column: Column, i: number) => {
    const same = (entry: Piece, field: Piece) =>
      column.place === 'extra'
        ? sql`${field} = ${inside(column).text} and ${entry} = entries.id`
        : sql`${entry} = entries.id`
    const name = sql.ref(`first${i}`)
    const only = column.place === 'extra' ? sql`links.brand_id = ${brand}` : sql`links.field_id = ${column.key}`
    return sql`left join (
      select * from (
        select links.from_id as from_id, links.field_id as field_id, ${targetTitle} as title,
          row_number() over (partition by links.from_id, links.field_id order by links.place) as place
        from ${targets} where ${only} and ${isSeen}
      ) as numbered where numbered.place = 1
    ) as ${name} on ${same(sql`${name}.from_id`, sql`${name}.field_id`)}`
  }

  /** What to group by. Kinds that hold several put an entry in several groups. */
  const groupBy = (type: string, { column, down }: NonNullable<Asked['group']>, months: string[]): Grouping => {
    const { kind, order, key, place } = column
    const { json, text: value } = inside(column)
    const last = (is: Piece) => ({ by: yes(is), down: false })
    const single = (by: Piece) => ({
      value: by,
      steps: [last(sql`${by} is null`), inText(by, down)],
      join: sql``,
    })
    switch (kind) {
      case 'toggle':
        return { value: yes(isOn(column)), steps: [{ by: yes(isOn(column)), down }], join: sql`` }
      case 'person':
        return { value: fact(column), steps: [{ by: placeIn(order, fact(column)), down }], join: sql`` }
      case 'number':
        return { value: number(column), steps: sortBy({ column, down }), join: sql`` }
      case 'choice':
        return { value, steps: sortBy({ column, down }), join: sql`` }
      case 'date':
        return single(sql`substr(${value}, 1, 7)`)
      case 'date_time':
        return single(sql`substr(${short(column)}, 1, 7)`)
      case 'moment': {
        const starts = months.map(
          each => sql`when ${exact(fact(column))} < ${momentAt(`${nextMonth(each)}-01 00:00`, zone)} then ${each}`,
        )
        return single(sql`case ${sql.join(starts, sql` `)} end`)
      }
      case 'choices':
      case 'tags': {
        const all = sql`select entries.id as entry_id, part.value as value from entries
          inner join versions as main on main.entry_id = entries.id and main.language = ${mainLanguage},
          ${onPostgres ? sql`lateral` : sql``} ${each(json)} as part where entries.type_id = ${type}`
        const part = sql.ref('parts.value')
        const by =
          kind === 'choices'
            ? { by: placeIn(order, part), down }
            : // Only a to z, because the databases differ about other capitals.
              inText(sql`lower(${exact(part)})`, down)
        return {
          value: part,
          steps: [last(sql`${part} is null`), by, inText(part, down)],
          join: sql`left join (${all}) as parts on parts.entry_id = entries.id`,
        }
      }
      case 'link': {
        const all = sql`select distinct links.from_id as entry_id, links.field_id as field_id,
            case when ${isSeen} then links.to_id else 'other' end as value,
            case when ${isSeen} then ${targetTitle} else '' end as title
          from ${targets} where links.brand_id = ${brand}`
        const part = sql.ref('parts.value')
        return {
          value: part,
          steps: [
            { by: sql`case when ${part} is null then 2 when ${part} = 'other' then 1 else 0 end`, down: false },
            inText(sql`parts.title`, down),
            inText(part, down),
          ],
          join: sql`left join (${all}) as parts on parts.entry_id = entries.id and parts.field_id = ${place === 'extra' ? value : key}`,
        }
      }
      default:
        return single(short(column))
    }
  }

  const from = (types: string[], trashed: boolean, wanted: Piece<SqlBool>[], join: Piece = sql``) => sql`from entries
    inner join versions as main on main.entry_id = entries.id and main.language = ${mainLanguage} ${join}
    where entries.brand_id = ${brand} and entries.type_id in (${listOf(types)})
    and entries.trashed_at is ${trashed ? sql`not null` : sql`null`}
    ${wanted.length ? sql`and ${sql.join(wanted, sql` and `)}` : sql``}`

  return { exact, has, fits, says, sortBy, joinFirst, groupBy, from, inside, fact, each }
}

interface Grouping {
  value: Piece
  steps: Step[]
  join: Piece
}

const nextMonth = (month: string) => {
  const [year, number] = month.split('-').map(Number) as [number, number]
  return number === 12
    ? `${String(year + 1).padStart(4, '0')}-01`
    : `${month.slice(0, 5)}${String(number + 1).padStart(2, '0')}`
}

const optionsWith = ({ options = [], hidden }: Field, word: string) =>
  hidden ? [] : options.filter(each => plain(each.name).includes(word)).map(each => each.id)

/** Whether a place belongs to an order. It comes back from outside, so it could be anything. */
const fitsIn = (steps: Step[], place: Place) =>
  place.length === steps.length + 1 &&
  place.every((each, i) => typeof each === (steps[i]?.text || i === steps.length ? 'string' : 'number'))

/** Everything after some place, in an order with several steps. */
const isAfter = (steps: Step[], place: Place): Piece<SqlBool> =>
  steps.reduceRight<Piece<SqlBool>>(
    (rest, { down }, i) => {
      const step = sql.ref(`found.step${i}`)
      const beyond = down ? sql<SqlBool>`${step} < ${place[i]}` : sql<SqlBool>`${step} > ${place[i]}`
      return sql`(${beyond} or (${step} = ${place[i]} and ${rest}))`
    },
    sql`found.id < ${place.at(-1)}`,
  )

async function page(
  db: Database,
  { steps, from, group = sql`null` }: { steps: Step[]; from: Piece; group?: Piece | undefined },
  { after, limit }: { after: Place | null; limit: number },
) {
  const columns = steps.map(({ by }, i) => sql`, ${by} as ${sql.ref(`step${i}`)}`)
  const order = steps.map(({ down }, i) => sql`${sql.ref(`found.step${i}`)} ${down ? sql`desc` : sql`asc`}, `)
  const { rows } = await sql<{ id: string; group: GroupValue } & Record<`step${number}`, string | number>>`
    select * from (
      select entries.id as id, ${group} as "group" ${sql.join(columns, sql``)} ${from}
    ) as found
    ${after ? sql`where ${isAfter(steps, after)}` : sql``}
    order by ${sql.join(order, sql``)} found.id desc limit ${sql.lit(limit + 1)}`.execute(db)
  const last = rows[limit - 1]
  const next = rows.length > limit && last ? [...steps.map((_, i) => last[`step${i}`]!), last.id] : null
  return { rows: rows.slice(0, limit).map(({ id, group }) => ({ id, group })), next }
}

const wantedBy = (
  { fits, says }: ReturnType<typeof pieces>,
  { match, conditions, text }: Pick<Asked, 'match' | 'conditions' | 'text'>,
  type: StoredType,
) => {
  const each = conditions.map(condition => sql<SqlBool>`(${fits(condition)})`)
  return [
    ...(each.length ? [sql<SqlBool>`(${sql.join(each, match === 'all' ? sql` and ` : sql` or `)})`] : []),
    ...says(text, [type]),
  ]
}

/** The months that a fact of this type's entries falls into. */
async function monthsOf(db: Database, type: string, { key }: Column, zone: string): Promise<string[]> {
  const at = sql.ref(key)
  const { rows } = await sql<{ first: string | null; last: string | null }>`
    select min(${at}) as first, max(${at}) as last from entries where type_id = ${type}`.execute(db)
  const { first, last } = rows[0]!
  if (!first || !last) return [new Date().toISOString().slice(0, 7)]
  const format = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit' })
  const monthOf = (at: string) => format.format(new Date(at)).slice(0, 7)
  const months = [monthOf(first)]
  while (months.at(-1)! < monthOf(last)) months.push(nextMonth(months.at(-1)!))
  return months
}

/** One page of a list, and how many entries there are in each of its groups. Nothing if the place isn't one of this list. */
export async function findEntries(
  db: Database,
  around: Around,
  type: StoredType,
  asked: Asked,
  { after, limit }: { after: Place | null; limit: number },
): Promise<(Found & { groups: { value: GroupValue; entries: number }[]; total: number | undefined }) | undefined> {
  const make = pieces(db, around)
  const wanted = wantedBy(make, asked, type)
  const { group } = asked
  const months = group?.column.kind === 'moment' ? await monthsOf(db, type.id, group.column, around.zone) : []
  const grouping = group && make.groupBy(type.id, group, months)
  const steps = [...(grouping?.steps ?? []), ...asked.sort.flatMap((each, i) => make.sortBy(each, i))]
  if (after && !fitsIn(steps, after)) return undefined

  const first = asked.sort.flatMap(({ column }, i) => (column.kind === 'link' ? [make.joinFirst(column, i)] : []))
  const joins = [...(grouping ? [grouping.join] : []), ...first]
  const from = make.from([type.id], asked.trashed, wanted, joins.length ? sql.join(joins, sql` `) : undefined)
  const found = await page(db, { steps, from, group: grouping?.value }, { after, limit })
  const isToggle = group?.column.kind === 'toggle'
  const read = (value: GroupValue) => (isToggle ? value === 1 : value)

  const groups: { value: GroupValue; entries: number }[] = []
  if (grouping && found.rows.length) {
    const here = [...new Set(found.rows.map(each => each.group))]
    const some = here.filter(each => each !== null)
    const which = [
      ...(some.length ? [sql<SqlBool>`found.value in (${listOf(some)})`] : []),
      ...(some.length < here.length ? [sql<SqlBool>`found.value is null`] : []),
    ]
    const { rows } = await sql<{ value: GroupValue; entries: number | string }>`
      select found.value as value, count(*) as entries from (select ${grouping.value} as value ${from}) as found
      where ${sql.join(which, sql` or `)} group by found.value`.execute(db)
    for (const value of here)
      groups.push({ value: read(value), entries: Number(rows.find(each => each.value === value)?.entries ?? 0) })
  }
  return {
    next: found.next,
    rows: found.rows.map(each => ({ ...each, group: read(each.group) })),
    groups,
    total: after ? undefined : await countFound(db, make.from([type.id], asked.trashed, wanted)),
  }
}

async function countFound(db: Database, from: Piece) {
  const { rows } = await sql<{ count: number | string }>`select count(*) as count ${from}`.execute(db)
  return Number(rows[0]!.count)
}

/** Entries of several types that say something. Those that are called that come first. */
export async function findWords(
  db: Database,
  around: Around,
  types: StoredType[],
  text: string,
  at: { after: Place | null; limit: number },
): Promise<Found | undefined> {
  if (!types.length || !words(text).length) return { rows: [], next: null }
  const { says, from, has } = pieces(db, around)
  const title = sql`(select coalesce(main.sort ->> types.title_field, '') from types where types.id = entries.type_id)`
  const named = words(text).map(word => has(title, word))
  const steps = [{ by: sql`case when ${sql.join(named, sql` and `)} then 0 else 1 end`, down: false }]
  if (at.after && !fitsIn(steps, at.after)) return undefined
  return page(
    db,
    {
      steps,
      from: from(
        types.map(each => each.id),
        false,
        says(text, types),
      ),
    },
    at,
  )
}

/** The different values that a field has, the most common first. For choosing one of them. */
export async function findValues(
  db: Database,
  around: Around,
  type: string,
  column: Column,
  { text, limit }: { text: string; limit: number },
): Promise<{ value: string; entries: number }[]> {
  const { from, inside, fact, each, exact } = pieces(db, around)
  const several = column.kind === 'tags'
  const join = several
    ? sql`cross join ${isPostgres(db) ? sql`lateral` : sql``} ${each(inside(column).json)} as part`
    : sql``
  const value = several ? sql.ref('part.value') : fact(column)
  const { rows } = await sql<{ value: string; entries: number | string }>`
    select found.value as value, count(*) as entries from (select ${value} as value ${from([type], false, [], join)}) as found
    group by found.value order by count(*) desc, ${exact(sql`found.value`)}`.execute(db)
  return rows
    .filter(each => words(text).every(word => plain(each.value).includes(word)))
    .slice(0, limit)
    .map(each => ({ value: each.value, entries: Number(each.entries) }))
}
