/** Separates a Markdown file's fields from its text, without changing either. */
export function splitFile(file: string): { fields: string; text: string } {
  const fields = /^\uFEFF?(?:---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$))?/.exec(file)![0]
  return { fields, text: file.slice(fields.length) }
}
