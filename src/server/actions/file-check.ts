// Finds out what a file really is by looking inside, because a name can say anything.
// Refuses what could run as a program or a script.

import { Refused } from '../../shared/errors.ts'
import { mostOfFile } from '../../shared/files.ts'
import type { Content } from '../data/storage.ts'

/** What content can be recognized as. */
type Form =
  | 'jpeg'
  | 'png'
  | 'gif'
  | 'webp'
  | 'avif'
  | 'heic'
  | 'mp3'
  | 'wav'
  | 'ogg'
  | 'flac'
  | 'aac'
  | 'mp4'
  | 'mov'
  | 'webm'
  | 'pdf'
  | 'rtf'
  | 'zip'
  | 'old_office'
  | 'markup'
  | 'program'
  | 'text'
  | 'unknown'

/** What each ending promises, and how it is served. Other endings are kept too, but only to download. */
const endings: Record<string, [form: Form, type: string]> = {
  jpg: ['jpeg', 'image/jpeg'],
  jpeg: ['jpeg', 'image/jpeg'],
  png: ['png', 'image/png'],
  gif: ['gif', 'image/gif'],
  webp: ['webp', 'image/webp'],
  avif: ['avif', 'image/avif'],
  heic: ['heic', 'image/heic'],
  heif: ['heic', 'image/heic'],
  mp3: ['mp3', 'audio/mpeg'],
  wav: ['wav', 'audio/wav'],
  ogg: ['ogg', 'audio/ogg'],
  oga: ['ogg', 'audio/ogg'],
  opus: ['ogg', 'audio/ogg'],
  ogv: ['ogg', 'video/ogg'],
  flac: ['flac', 'audio/flac'],
  aac: ['aac', 'audio/aac'],
  m4a: ['mp4', 'audio/mp4'],
  mp4: ['mp4', 'video/mp4'],
  m4v: ['mp4', 'video/mp4'],
  mov: ['mov', 'video/quicktime'],
  webm: ['webm', 'video/webm'],
  weba: ['webm', 'audio/webm'],
  pdf: ['pdf', 'application/pdf'],
  rtf: ['rtf', 'application/rtf'],
  doc: ['old_office', 'application/msword'],
  xls: ['old_office', 'application/vnd.ms-excel'],
  ppt: ['old_office', 'application/vnd.ms-powerpoint'],
  docx: ['zip', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xlsx: ['zip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  pptx: ['zip', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  odt: ['zip', 'application/vnd.oasis.opendocument.text'],
  ods: ['zip', 'application/vnd.oasis.opendocument.spreadsheet'],
  odp: ['zip', 'application/vnd.oasis.opendocument.presentation'],
  epub: ['zip', 'application/epub+zip'],
  zip: ['zip', 'application/zip'],
  txt: ['text', 'text/plain'],
  md: ['text', 'text/markdown'],
  csv: ['text', 'text/csv'],
  tsv: ['text', 'text/tab-separated-values'],
  json: ['text', 'application/json'],
  ics: ['text', 'text/calendar'],
  vcf: ['text', 'text/vcard'],
  srt: ['text', 'application/x-subrip'],
  vtt: ['text', 'text/vtt'],
}

/** Pictures, sound and video are called by what they are. Phones and websites often get their endings wrong. */
const media: Partial<Record<Form, string>> = {
  jpeg: 'jpg',
  png: 'png',
  gif: 'gif',
  webp: 'webp',
  avif: 'avif',
  heic: 'heic',
  mp3: 'mp3',
  wav: 'wav',
  ogg: 'ogg',
  flac: 'flac',
  aac: 'aac',
  mp4: 'mp4',
  mov: 'mov',
  webm: 'webm',
}

/** Opening one of these can run something, or shows a page that can. */
const unsafe = new Set(
  (
    'exe msi msix appx com scr pif cpl dll sys ocx bat cmd ps1 psm1 vbs vbe wsf wsh hta reg lnk url scf inf gadget ' +
    'app dmg pkg command workflow deb rpm appimage run so dylib sh bash zsh fish csh ksh desktop ' +
    'jar class jnlp apk aab ipa xpi crx swf js mjs cjs jse php phar py pyw pyc rb pl ' +
    'html htm xhtml xht shtml mht mhtml svg svgz xml xsl xslt ' +
    'docm dotm xlsm xltm xlsb xlam pptm potm ppam ppsm sldm iso img vhd vhdx chm hlp'
  ).split(' '),
)

const startsWith = (bytes: Buffer, text: string, at = 0) =>
  bytes.subarray(at, at + text.length).equals(Buffer.from(text, 'latin1'))

function formOf(head: Buffer): Form {
  const starts = (text: string, at = 0) => startsWith(head, text, at)
  // Words first, because any of them could begin like something else. "MZ" starts programs, but also tables.
  const text = textForm(head)
  if (text) return starts('{\\rtf') ? 'rtf' : starts('%PDF-') ? 'pdf' : starts('#!/') ? 'program' : text
  if (starts('\xff\xd8\xff')) return 'jpeg'
  if (starts('\x89PNG\r\n\x1a\n')) return 'png'
  if (starts('GIF87a') || starts('GIF89a')) return 'gif'
  if (starts('RIFF') && starts('WEBP', 8)) return 'webp'
  if (starts('RIFF') && starts('WAVE', 8)) return 'wav'
  if (starts('OggS')) return 'ogg'
  if (starts('fLaC')) return 'flac'
  if (starts('ID3')) return 'mp3'
  if (starts('ftyp', 4)) return formOfBoxes(head)
  // What cameras wrote before that became the rule.
  if (['moov', 'mdat', 'wide', 'free', 'skip'].some(each => starts(each, 4))) return 'mov'
  if (starts('\x1aE\xdf\xa3')) return head.subarray(0, 64).includes('webm') ? 'webm' : 'unknown'
  if (starts('PK\x03\x04') || starts('PK\x05\x06')) return 'zip'
  if (starts('\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1')) return 'old_office'
  if (head.subarray(0, 1024).includes('%PDF-')) return 'pdf'
  const programs = ['MZ', '\x7fELF', '\xca\xfe\xba\xbe', '\xfe\xed\xfa\xce', '\xfe\xed\xfa\xcf']
  if ([...programs, '\xce\xfa\xed\xfe', '\xcf\xfa\xed\xfe', '\0asm'].some(each => starts(each))) return 'program'
  // Sound without anything before it. Each part starts with 11 or 12 bits that are set.
  if (head[0] === 0xff && (head[1]! & 0xf6) === 0xf0) return 'aac'
  if (head[0] === 0xff && (head[1]! & 0xe6) === 0xe2) return 'mp3'
  return 'unknown'
}

function formOfBoxes(head: Buffer): Form {
  const size = Math.min(head.readUInt32BE(0), head.length)
  const brands = head.subarray(8, size).toString('latin1').match(/.{4}/gs) ?? []
  if (brands.some(each => each === 'avif' || each === 'avis')) return 'avif'
  if (['heic', 'heix', 'heim', 'heis', 'hevc', 'mif1', 'msf1'].includes(brands[0]!)) return 'heic'
  return brands[0] === 'qt  ' ? 'mov' : 'mp4'
}

function textForm(head: Buffer): 'text' | 'markup' | undefined {
  const wide = startsWith(head, '\xff\xfe') || startsWith(head, '\xfe\xff')
  // biome-ignore lint/suspicious/noControlCharactersInRegex: text has none of these
  if (!wide && /[\0-\x08\x0e-\x1a\x1c-\x1f]/.test(head.toString('latin1'))) return undefined
  const text = head.toString(wide ? 'utf16le' : 'utf8').replace(/^\ufeff/, '')
  return /^\s*<(\?xml|\?php|!doctype|html|head|body|script|svg)\b/i.test(text) ? 'markup' : 'text'
}

/** A name that is safe to show and to save under, whatever it was before. */
export function tidyName(given: string) {
  const name = given
    .normalize('NFC')
    .replace(/^.*[\\/]/s, '')
    // Some of these write the rest backwards, so that a program looks like a picture.
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '')
    .replace(/[<>:"|?*]/g, '-')
    // Windows leaves these out, which would give a file another ending.
    .replace(/[\s.]+$/, '')
    .trim()
  const { start, ending } = splitName(name)
  const most = mostOfFile.name - ending.length - 1
  return name ? (ending ? `${start.slice(0, most)}.${ending}` : name.slice(0, mostOfFile.name)) : 'file'
}

export function splitName(name: string) {
  const [, start = name, ending = ''] = /^(.+)\.([^.\s]{1,20})$/.exec(name) ?? []
  return { start, ending }
}

const unsafeFile = () =>
  new Refused({
    code: 'file_unsafe',
    field: 'file',
    message: 'This kind of file can run as a program or a script, so it is refused.',
  })
/** Nothing here may be saved under a name that would run it, whatever is in it. */
export function refuseUnsafe(name: string) {
  if (unsafe.has(splitName(name).ending.toLowerCase())) throw unsafeFile()
}
const disguised = () =>
  new Refused({ code: 'file_disguised', field: 'file', message: "What is in this file doesn't fit its name." })

export interface Checked {
  name: string
  type: string
  width?: number
  height?: number
}

export async function checkFile(given: string, content: Content): Promise<Checked> {
  if (!content.size) throw new Refused({ code: 'file_empty', field: 'file', message: 'This file is empty.' })
  const named = tidyName(given)
  const { start, ending: written } = splitName(named)
  const ending = written.toLowerCase()
  refuseUnsafe(named)

  const head = await content.read(0, 64 * 1024)
  const form = formOf(head)
  if (form === 'program') throw unsafeFile()
  const promised = endings[ending]

  const right = media[form]
  if (right) {
    // Documents and text aren't mistaken for pictures by accident.
    if (promised && !media[promised[0]]) throw disguised()
    const fits = promised && (promised[0] === form || (form === 'mp4' && ending === 'mov'))
    const name = fits ? named : `${promised ? start : named}.${right}`
    const type = typeOfMedia(form, fits ? ending : right, head)
    return { name, type, ...((await sizeOfPicture(form, head, content)) ?? {}) }
  }
  if (!promised) {
    // Nothing here knows what it is. It is only ever downloaded, and its ending starts no program.
    if (form === 'markup' && /<(html|script|svg|\?php)\b/i.test(head.toString('latin1'))) throw unsafeFile()
    return form === 'pdf'
      ? { name: `${named}.pdf`, type: 'application/pdf' }
      : { name: named, type: 'application/octet-stream' }
  }
  if (promised[0] !== form) throw form === 'markup' ? unsafeFile() : disguised()
  if (form === 'zip') await checkParts(ending, promised[1], content, head)
  return { name: named, type: promised[1] }
}

function typeOfMedia(form: Form, ending: string, head: Buffer) {
  // These hold either sound or video.
  if (form === 'ogg') return head.includes('theora') ? 'video/ogg' : 'audio/ogg'
  if (form === 'webm')
    return /A_(OPUS|VORBIS)/.test(head.toString('latin1')) && !head.includes('V_') ? 'audio/webm' : 'video/webm'
  if (form === 'mp4' && /^M4[AB] $/.test(head.toString('latin1', 8, 12))) return 'audio/mp4'
  return endings[ending]![1]
}

/** Documents of today are zip files. Looks at the names of their parts, and refuses those with macros. */
async function checkParts(ending: string, type: string, content: Content, head: Buffer) {
  if (ending === 'zip') return
  const folder = { docx: 'word/', xlsx: 'xl/', pptx: 'ppt/' }[ending]
  // The others say what they are right at the start, without packing it.
  if (!folder && !head.subarray(0, 200).includes(`mimetype${type}`)) throw disguised()
  const end = await content.read(Math.max(0, content.size - 66_000), 66_000)
  const at = end.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'))
  if (at < 0 || at + 20 > end.length) throw disguised()
  const [length, from] = [end.readUInt32LE(at + 12), end.readUInt32LE(at + 16)]
  const names = (await content.read(from, Math.min(length, 8 * 1024 * 1024))).toString('latin1').toLowerCase()
  if (folder && !(names.includes('[content_types].xml') && names.includes(folder))) throw disguised()
  const macros = folder ? ['vbaproject'] : type.includes('opendocument') ? ['basic/', 'scripts/'] : []
  if (macros.some(each => names.includes(each))) throw unsafeFile()
}

type Size = { width: number; height: number }

/** How large a picture is, the way up it is shown. Pages keep room for it with this. */
async function sizeOfPicture(form: Form, head: Buffer, content: Content): Promise<Size | undefined> {
  try {
    const size = form === 'jpeg' ? await sizeOfJpeg(content) : sizeIn(form, head)
    return size && size.width > 0 && size.height > 0 ? size : undefined
  } catch {
    // It ends too early. Browsers may still show a part of it.
    return undefined
  }
}

function sizeIn(form: Form, head: Buffer): Size | undefined {
  if (form === 'png') return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) }
  if (form === 'gif') return { width: head.readUInt16LE(6), height: head.readUInt16LE(8) }
  if (form === 'webp') {
    const kind = head.toString('latin1', 12, 16)
    if (kind === 'VP8X') return { width: head.readUIntLE(24, 3) + 1, height: head.readUIntLE(27, 3) + 1 }
    if (kind === 'VP8 ') return { width: head.readUInt16LE(26) & 0x3fff, height: head.readUInt16LE(28) & 0x3fff }
    const bits = head.readUInt32LE(21)
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
  }
  if (form === 'avif' || form === 'heic') {
    // It can hold a small preview as well, so the largest counts.
    let largest: Size | undefined
    for (let at = head.indexOf('ispe'); at >= 0; at = head.indexOf('ispe', at + 4)) {
      const size = { width: head.readUInt32BE(at + 8), height: head.readUInt32BE(at + 12) }
      if (!largest || size.width * size.height > largest.width * largest.height) largest = size
    }
    const turned = head.indexOf('irot')
    return largest && turned >= 0 && head[turned + 4]! & 1 ? turn(largest) : largest
  }
  return undefined
}

const turn = ({ width, height }: Size): Size => ({ width: height, height: width })

async function sizeOfJpeg(content: Content): Promise<Size | undefined> {
  let isTurned = false
  for (let at = 2; at < content.size; ) {
    const part = await content.read(at, 12)
    const kind = part[1]!
    if (part[0] !== 0xff) return undefined
    // Any number of these can stand between two parts.
    if (kind === 0xff) {
      at += 1
      continue
    }
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) {
      const size = { width: part.readUInt16BE(7), height: part.readUInt16BE(5) }
      return isTurned ? turn(size) : size
    }
    if (kind === 0xda || kind === 0xd9) return undefined
    const length = part.readUInt16BE(2)
    if (kind === 0xe1 && startsWith(part, 'Exif', 4)) isTurned = isSideways(await content.read(at + 10, length))
    at += 2 + length
  }
  return undefined
}

/** Cameras save a picture as the sensor saw it, with a note about which way is up. */
function isSideways(exif: Buffer): boolean {
  const small = startsWith(exif, 'II')
  const short = (at: number) => (small ? exif.readUInt16LE(at) : exif.readUInt16BE(at))
  const long = (at: number) => (small ? exif.readUInt32LE(at) : exif.readUInt32BE(at))
  try {
    const list = long(4)
    for (let i = 0; i < short(list); i++) {
      const at = list + 2 + i * 12
      if (short(at) === 0x0112) return short(at + 8) >= 5 && short(at + 8) <= 8
    }
  } catch {}
  return false
}
