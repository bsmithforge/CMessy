// Writes the description of the API as a page for people and AI agents: docs/api.md.

import type { describeApi } from '../../src/server/routes/reference.ts'

interface Schema {
  $ref?: string
  type?: string | string[]
  description?: string | undefined
  default?: unknown
  enum?: unknown[]
  const?: unknown
  anyOf?: Schema[]
  oneOf?: Schema[]
  items?: Schema
  properties?: Record<string, Schema>
  additionalProperties?: Schema | false
  required?: string[]
  format?: string
  maxLength?: number
  minimum?: number
  maximum?: number
}
interface Content {
  content?: Record<string, { schema: Schema }>
  description?: string
}
interface Operation {
  tags: string[]
  summary: string
  description: string
  parameters?: { name: string; in: string; description?: string; required: boolean; schema: Schema }[]
  requestBody?: Content
  responses: Record<string, Content>
}

const start = `<!-- Made from the code by a test. To make it again: npm run api -->

# The API

Everything the interface does goes through this, so other programs can do the same. It is made from the code, and a test fails when it is out of date. A running app gives the same for tools, as OpenAPI, at \`/api/v1/openapi.json\`.

**It may still change,** until there are tokens for other programs. For now, a program signs in like a person does.

- **Every address** starts with \`/api/v1\`. What is sent and what comes back is JSON, apart from files.
- **Signing in:** send \`POST /session\`, then send the cookies it gives with every request.
- **A name that isn't listed here is refused,** so a misspelled one is never ignored.
- **Something you can't see** gives the same answer as something that doesn't exist: \`not_found\`.
- **Anything that goes wrong** gives a list of [Problems](#problems), each with a code for programs and a sentence for people.
- **Lists come in pages.** Ask again with \`next\` as \`after\` until it is empty.
- **Changing something takes its marker,** from the copy you have. If someone else changed it since, you get \`changed\` and nothing is lost.
- **What a field holds** depends on its [kind](#kind). [The spec](../SPEC.md) says what each kind is for.

\`\`\`sh
curl -c cookies -d '{"email": "sam@example.com", "password": "…"}' http://localhost:3000/api/v1/session
curl -b cookies http://localhost:3000/api/v1/types
\`\`\`
`

export function apiPage({ paths, components }: ReturnType<typeof describeApi>) {
  const schemas = components.schemas as Record<string, Schema>
  const groups = new Map<string, string[]>()
  for (const [path, methods] of Object.entries(paths))
    for (const [method, operation] of Object.entries(methods as Record<string, Operation>)) {
      const group = operation.tags[0]!
      const parts = groups.get(group) ?? []
      groups.set(group, [...parts, address(`${method.toUpperCase()} ${path}`, operation)])
    }
  const names = Object.keys(schemas).sort()
  return [
    start,
    '## Addresses\n',
    ...[...groups].flatMap(([name, parts]) => [`### At /${name}\n`, ...parts]),
    '## Shapes\n',
    ...names.map(name => `### ${name}\n\n${whole(schemas[name]!)}\n`),
  ].join('\n')
}

function address(title: string, { summary, description, parameters = [], requestBody, responses }: Operation) {
  const asked = parameters.filter(each => each.in === 'query')
  const body = requestBody?.content?.['application/json']?.schema
  const [status, answer] = Object.entries(responses).find(([key]) => key !== 'default')!
  const given = answer.content?.['application/json']?.schema
  return [
    `#### \`${title}\`\n`,
    `${summary}\n`,
    `- **For:** ${description}`,
    ...(asked.length ? ['- **After the question mark:**'] : []),
    ...asked.map(({ name, schema, description, required }) => line(name, { ...schema, description }, required, 1)),
    ...(requestBody ? [`- **Takes:** ${body ? kindOf(body) : requestBody.description}`] : []),
    ...(body ? inside(body, 1) : []),
    `- **Gives:** ${given ? kindOf(given) : answer.content ? answer.description : 'nothing'} (${status})`,
    ...(given ? inside(given, 1) : []),
    '',
  ].join('\n')
}

/** Objects only list what is in them. */
const whole = (schema: Schema) => inside(schema, 0).join('\n') || `It is ${kindOf(schema)}.`
const isNull = (schema: Schema) => schema.type === 'null'

function line(name: string, schema: Schema, needed: boolean, depth: number): string {
  const usual = schema.default
  const hasUsual = ['string', 'number', 'boolean'].includes(typeof usual) && usual !== ''
  const about = [kindOf(schema), ...(needed ? [] : ['optional']), ...(hasUsual ? [`usually \`${usual}\``] : [])].join(
    ', ',
  )
  const first = `${'  '.repeat(depth)}- \`${name}\`: ${about}.${schema.description ? ` ${schema.description}.` : ''}`
  return [first, ...inside(schema, depth + 1)].join('\n')
}

/** What is in an object that has no name of its own, or in a list or a choice of them. */
function inside(schema: Schema, depth: number): string[] {
  if (schema.items) return inside(schema.items, depth)
  const choices = (schema.anyOf ?? schema.oneOf)?.filter(each => !isNull(each))
  if (choices?.length === 1) return inside(choices[0]!, depth)
  if (choices)
    return choices
      .filter(each => each.properties)
      .flatMap((each, index) => [`${'  '.repeat(depth)}- ${index ? 'Or' : 'Either'}:`, ...inside(each, depth + 1)])
  return Object.entries(schema.properties ?? {}).map(([name, each]) =>
    line(name, each, schema.required?.includes(name) ?? false, depth),
  )
}

function kindOf(schema: Schema): string {
  if (schema.$ref) {
    const name = schema.$ref.split('/').at(-1)!
    return `[${name}](#${name.toLowerCase()})`
  }
  if (schema.const !== undefined) return `\`${JSON.stringify(schema.const)}\``
  if (schema.enum) return `one of ${schema.enum.map(each => `\`${JSON.stringify(each)}\``).join(', ')}`
  const choices = schema.anyOf ?? schema.oneOf
  if (choices) return [...new Set(choices.map(kindOf))].join(' or ')
  if (Array.isArray(schema.type)) return schema.type.map(type => kindOf({ ...schema, type })).join(' or ')
  const { minimum: least = 0, maximum: most = Number.MAX_SAFE_INTEGER } = schema
  switch (schema.type) {
    case 'string':
      if (schema.format === 'uuid') return 'a UUID'
      return schema.maxLength ? `text of up to ${schema.maxLength.toLocaleString('en')} characters` : 'text'
    case 'integer':
      return most < Number.MAX_SAFE_INTEGER ? `a whole number from ${least} to ${most}` : 'a whole number'
    case 'number':
      return 'a number'
    case 'boolean':
      return 'true or false'
    case 'null':
      return 'null'
    case 'array':
      return `a list of ${schema.items?.properties ? 'objects' : kindOf(schema.items ?? {})}`
    case 'object':
      return schema.additionalProperties && !schema.properties
        ? `an object with ${kindOf(schema.additionalProperties)} under each name`
        : 'an object'
    default:
      return 'anything'
  }
}
