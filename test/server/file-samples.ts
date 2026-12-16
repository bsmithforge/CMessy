// Tiny files made by hand, each with just enough inside to be what it says.

import { crc32, deflateSync } from 'node:zlib'

const bytes = (...parts: (string | number[] | Buffer)[]) =>
  Buffer.concat(parts.map(each => (typeof each === 'string' ? Buffer.from(each, 'latin1') : Buffer.from(each))))
const be16 = (n: number) => [(n >> 8) & 255, n & 255]
const be32 = (n: number) => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]
const le16 = (n: number) => [n & 255, (n >> 8) & 255]
const le32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255]
const le24 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255]

/**
 * A JPEG with a size, and maybe the note that cameras write about which way is up.
 * "padding" adds that many bytes of comment, so that it can be made large.
 */
export function jpeg({
  width = 4,
  height = 2,
  orientation,
  little = false,
  padding = 0,
}: {
  width?: number
  height?: number
  orientation?: number
  little?: boolean
  padding?: number
} = {}) {
  const two = little ? le16 : be16
  const four = little ? le32 : be32
  const exif =
    orientation === undefined
      ? Buffer.alloc(0)
      : bytes(
          [0xff, 0xe1],
          be16(2 + 6 + 8 + 2 + 12 + 4),
          'Exif\0\0',
          little ? 'II' : 'MM',
          two(42),
          four(8),
          two(1),
          [...two(0x0112), ...two(3), ...four(1), ...two(orientation), 0, 0],
          four(0),
        )
  const comment = padding
    ? bytes([0xff, 0xfe], be16(Math.min(padding, 60_000) + 2), Buffer.alloc(Math.min(padding, 60_000), 0x61))
    : Buffer.alloc(0)
  return bytes(
    [0xff, 0xd8],
    exif,
    comment,
    [0xff, 0xc0, 0, 17, 8, ...be16(height), ...be16(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1],
    [0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0, 0x12, 0x34, 0xff, 0xd9],
  )
}

const chunk = (kind: string, data: Buffer | number[]) => {
  const body = bytes(kind, data)
  return bytes(be32(data.length), body, be32(crc32(body)))
}

export const png = (width = 3, height = 2) =>
  bytes(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    chunk('IHDR', [...be32(width), ...be32(height), 8, 2, 0, 0, 0]),
    chunk('IDAT', deflateSync(Buffer.alloc(height * (width * 3 + 1)))),
    chunk('IEND', []),
  )

export const gif = (width = 3, height = 2) =>
  bytes('GIF89a', le16(width), le16(height), [0x80, 0, 0, 0, 0, 0, 0xff, 0xff, 0xff], [0x3b])

export const webp = (width = 3, height = 2) => {
  const inside = bytes('WEBP', 'VP8X', le32(10), [0, 0, 0, 0], le24(width - 1), le24(height - 1))
  return bytes('RIFF', le32(inside.length), inside)
}

const box = (kind: string, ...parts: (string | number[] | Buffer)[]) => {
  const body = bytes(kind, ...parts)
  return bytes(be32(body.length + 4), body)
}
/** A file of the family that holds MP4, M4A, MOV, AVIF and HEIC. */
export const boxes = (brand: string, ...others: string[]) =>
  bytes(box('ftyp', brand, be32(0), ...others), box('free', 'room'), box('mdat', [1, 2, 3, 4]))
export const mp4 = () => boxes('isom', 'isom', 'mp42')
export const m4a = () => boxes('M4A ', 'M4A ', 'mp42', 'isom')
export const mov = () => boxes('qt  ', 'qt  ')

/** A picture in the AVIF way, 6 by 4 and turned a quarter when "turned" is set. */
export const avif = (turned = false) =>
  bytes(
    box('ftyp', 'avif', be32(0), 'avif', 'mif1'),
    box(
      'meta',
      [0, 0, 0, 0],
      box('iprp', box('ipco', box('ispe', [0, 0, 0, 0], be32(6), be32(4)), ...(turned ? [box('irot', [1])] : []))),
    ),
  )

export const mp3 = (withTag = true) =>
  bytes(withTag ? 'ID3' : '', withTag ? [3, 0, 0, 0, 0, 0, 0] : [], [0xff, 0xfb, 0x90, 0x00], Buffer.alloc(40))
export const aac = () => bytes([0xff, 0xf1, 0x50, 0x80, 0x01, 0x1f, 0xfc], Buffer.alloc(40))
export const wav = () =>
  bytes(
    'RIFF',
    le32(36),
    'WAVE',
    'fmt ',
    le32(16),
    le16(1),
    le16(1),
    le32(8000),
    le32(8000),
    le16(1),
    le16(8),
    'data',
    le32(0),
  )
export const flac = () => bytes('fLaC', [0, 0, 0, 34], Buffer.alloc(34))
export const ogg = (inside = 'OpusHead') => bytes('OggS', [0, 2], Buffer.alloc(20), inside, Buffer.alloc(10))
export const oggVideo = () => ogg('\x80theora')

const element = (id: number[], body: Buffer | number[] | string) => {
  const data = bytes(typeof body === 'string' ? body : body instanceof Buffer ? body : body)
  return bytes(id, [0x80 | data.length], data)
}
/** A WebM file, with sound only when "inside" says so. */
export function webm(inside = 'V_VP9') {
  const header = element([0x1a, 0x45, 0xdf, 0xa3], bytes(element([0x42, 0x82], 'webm')))
  return bytes(header, element([0x18, 0x53, 0x80, 0x67], bytes(element([0x86], inside))))
}

export const pdf = (binary = false) =>
  bytes(
    '%PDF-1.4\n',
    binary ? [0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a, 0, 1, 2] : '',
    '1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
  )

/** A zip file with what is in it, kept as it is. */
export function zip(parts: [name: string, content: string][]) {
  const local: Buffer[] = []
  const central: Buffer[] = []
  let at = 0
  for (const [name, content] of parts) {
    const data = Buffer.from(content, 'latin1')
    const common = [
      20,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      ...le32(crc32(data)),
      ...le32(data.length),
      ...le32(data.length),
      ...le16(name.length),
      0,
      0,
    ]
    local.push(bytes('PK\x03\x04', common, name, data))
    central.push(bytes('PK\x01\x02', [20, 0], common, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], le32(at), name))
    at += 30 + name.length + data.length
  }
  const directory = Buffer.concat(central)
  return bytes(
    ...local,
    directory,
    'PK\x05\x06',
    [0, 0, 0, 0],
    le16(parts.length),
    le16(parts.length),
    le32(directory.length),
    le32(at),
    [0, 0],
  )
}
const office = (folder: string, more: [string, string][] = []) =>
  zip([
    ['[Content_Types].xml', '<Types/>'],
    ['_rels/.rels', '<Relationships/>'],
    [`${folder}document.xml`, '<doc/>'],
    ...more,
  ])
export const docx = () => office('word/')
export const docxWithMacros = () => office('word/', [['word/vbaProject.bin', 'macro']])
export const xlsx = () => office('xl/')
export const xlsxWithMacros = () => office('xl/', [['xl/vbaProject.bin', 'macro']])
export const pptx = () => office('ppt/')
export const odt = () =>
  zip([
    ['mimetype', 'application/vnd.oasis.opendocument.text'],
    ['content.xml', '<c/>'],
  ])
export const odtWithMacros = () =>
  zip([
    ['mimetype', 'application/vnd.oasis.opendocument.text'],
    ['Basic/Standard/Module1.xml', '<m/>'],
  ])
export const ods = () =>
  zip([
    ['mimetype', 'application/vnd.oasis.opendocument.spreadsheet'],
    ['content.xml', '<c/>'],
  ])
export const epub = () =>
  zip([
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', '<c/>'],
  ])
export const plainZip = () => zip([['a.txt', 'hello']])

export const exe = () => bytes('MZ', [0x90, 0, 3, 0, 0, 0, 4, 0], Buffer.alloc(60), 'PE\0\0')
export const elf = () => bytes([0x7f], 'ELF', [2, 1, 1, 0], Buffer.alloc(60))
export const macho = () => bytes([0xcf, 0xfa, 0xed, 0xfe, 7, 0, 0, 1], Buffer.alloc(60))
export const wasm = () => bytes([0], 'asm', [1, 0, 0, 0])
export const java = () => bytes([0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 0x34], Buffer.alloc(30))
export const script = () => bytes('#!/bin/sh\necho hello\n')
export const svg = () =>
  bytes('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>')
export const svgWithProlog = () => bytes('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>')
export const html = () => bytes('<!DOCTYPE html>\n<html><body><script>alert(1)</script></body></html>')
export const markupWithoutStart = () => bytes('<p>hello</p><script>alert(1)</script>')
export const oldOffice = () => bytes([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], Buffer.alloc(100))
export const rtf = () => bytes('{\\rtf1\\ansi hello}')

export const text = (words = 'Buy free range eggs\n') => bytes(words)
export const startsWithMZ = () => bytes('MZ is how the file of a program starts, and this is only a note.\n')
export const utf16 = (words = 'Grüße, café\n') =>
  Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(words, 'utf16le')])
export const utf16BigEndian = (words = 'café\n') => {
  const little = Buffer.from(words, 'utf16le')
  return Buffer.concat([Buffer.from([0xfe, 0xff]), little.swap16()])
}
export const latin1 = () => Buffer.from('caf\xe9 cr\xe8me\n', 'latin1')
export const utf8 = () => Buffer.from('café ☃\n', 'utf8')
export const binary = () => bytes([1, 2, 3, 4, 5, 0, 0xff, 0x80])

/** Content that a check can look at without having a file. */
export const contentOf = (data: Buffer) => ({
  size: data.length,
  read: async (from: number, length: number) => data.subarray(from, from + length),
})
