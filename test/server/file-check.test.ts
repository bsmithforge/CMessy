// What is inside a file decides what it is, and where it is kept.

import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { checkFile, splitName, tidyName } from '../../src/server/actions/file-check.ts'
import { places } from '../../src/server/data/folder.ts'
import { folderStorage } from '../../src/server/data/storage.ts'
import { Refused } from '../../src/shared/errors.ts'
import { mostOfFile } from '../../src/shared/files.ts'
import * as sample from './file-samples.ts'
import { temporaryFolder } from './temporary.ts'

const look = (name: string, data: Buffer) => checkFile(name, sample.contentOf(data))
const refusedWith = async (name: string, data: Buffer) => {
  const error = await look(name, data).then(
    () => undefined,
    each => each,
  )
  expect(error, `${name} was accepted`).toBeInstanceOf(Refused)
  return (error as Refused).problems[0]!.code
}

test.each([
  ['a JPEG', 'a.jpg', sample.jpeg(), 'image/jpeg', { width: 4, height: 2 }],
  ['a JPEG that a camera turned', 'a.jpg', sample.jpeg({ orientation: 6 }), 'image/jpeg', { width: 2, height: 4 }],
  [
    'a turned JPEG in the other byte order',
    'a.jpg',
    sample.jpeg({ orientation: 8, little: true }),
    'image/jpeg',
    { width: 2, height: 4 },
  ],
  [
    'a JPEG that a camera turned upside down',
    'a.jpg',
    sample.jpeg({ orientation: 3 }),
    'image/jpeg',
    { width: 4, height: 2 },
  ],
  [
    'a JPEG with a comment before its size',
    'a.jpeg',
    sample.jpeg({ padding: 5000, width: 90, height: 70 }),
    'image/jpeg',
    { width: 90, height: 70 },
  ],
  ['a PNG', 'a.png', sample.png(5, 7), 'image/png', { width: 5, height: 7 }],
  ['a GIF', 'a.gif', sample.gif(8, 9), 'image/gif', { width: 8, height: 9 }],
  ['a WebP', 'a.webp', sample.webp(11, 12), 'image/webp', { width: 11, height: 12 }],
  ['an AVIF', 'a.avif', sample.avif(), 'image/avif', { width: 6, height: 4 }],
  ['an AVIF that is turned', 'a.avif', sample.avif(true), 'image/avif', { width: 4, height: 6 }],
  ['an MP3 with a tag', 'a.mp3', sample.mp3(), 'audio/mpeg', {}],
  ['an MP3 without one', 'a.mp3', sample.mp3(false), 'audio/mpeg', {}],
  ['AAC', 'a.aac', sample.aac(), 'audio/aac', {}],
  ['WAV', 'a.wav', sample.wav(), 'audio/wav', {}],
  ['FLAC', 'a.flac', sample.flac(), 'audio/flac', {}],
  ['Ogg sound', 'a.ogg', sample.ogg(), 'audio/ogg', {}],
  ['Ogg video', 'a.ogv', sample.oggVideo(), 'video/ogg', {}],
  ['an MP4', 'a.mp4', sample.mp4(), 'video/mp4', {}],
  ['an M4A', 'a.m4a', sample.m4a(), 'audio/mp4', {}],
  ['a MOV', 'a.mov', sample.mov(), 'video/quicktime', {}],
  ['an MP4 named MOV', 'a.mov', sample.mp4(), 'video/quicktime', {}],
  ['WebM video', 'a.webm', sample.webm(), 'video/webm', {}],
  ['WebM sound', 'a.weba', sample.webm('A_OPUS'), 'audio/webm', {}],
  ['a PDF', 'a.pdf', sample.pdf(), 'application/pdf', {}],
  ['a PDF with bytes that are no text', 'a.pdf', sample.pdf(true), 'application/pdf', {}],
  [
    'a Word document',
    'a.docx',
    sample.docx(),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    {},
  ],
  ['a spreadsheet', 'a.xlsx', sample.xlsx(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', {}],
  [
    'a presentation',
    'a.pptx',
    sample.pptx(),
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    {},
  ],
  ['an OpenDocument text', 'a.odt', sample.odt(), 'application/vnd.oasis.opendocument.text', {}],
  ['an OpenDocument spreadsheet', 'a.ods', sample.ods(), 'application/vnd.oasis.opendocument.spreadsheet', {}],
  ['an ebook', 'a.epub', sample.epub(), 'application/epub+zip', {}],
  ['a zip file', 'a.zip', sample.plainZip(), 'application/zip', {}],
  ['an old Word document', 'a.doc', sample.oldOffice(), 'application/msword', {}],
  ['RTF', 'a.rtf', sample.rtf(), 'application/rtf', {}],
  ['text', 'a.txt', sample.text(), 'text/plain', {}],
  ['text in Latin-1', 'a.txt', sample.latin1(), 'text/plain', {}],
  ['text in UTF-16', 'a.txt', sample.utf16(), 'text/plain', {}],
  ['text in UTF-16 the other way round', 'a.csv', sample.utf16BigEndian(), 'text/csv', {}],
  ['text that begins like a program', 'a.txt', sample.startsWithMZ(), 'text/plain', {}],
  [
    'text that begins like a program, without a name for it',
    'note',
    sample.startsWithMZ(),
    'application/octet-stream',
    {},
  ],
  ['something nobody knows', 'a.bin', sample.binary(), 'application/octet-stream', {}],
  [
    'something nobody knows, with a long ending',
    'a.thirtyfivecharactersinanending',
    sample.binary(),
    'application/octet-stream',
    {},
  ],
])('knows %s by what is in it', async (_, name, data, type, size) => {
  expect(await look(name, data)).toEqual({ name, type, ...size })
})

test.each([
  ['a JPEG that is called a PNG', 'holiday.png', sample.jpeg(), 'holiday.jpg', 'image/jpeg'],
  ['a PNG that is called a JPEG', 'holiday.JPEG', sample.png(), 'holiday.png', 'image/png'],
  ['a picture without an ending', 'holiday', sample.gif(), 'holiday.gif', 'image/gif'],
  ['a picture with an ending nobody knows', 'holiday.img1', sample.png(), 'holiday.img1.png', 'image/png'],
  ['a phone video that is called an MP3', 'clip.mp3', sample.mp4(), 'clip.mp4', 'video/mp4'],
  ['sound that is called a video', 'song.mp4', sample.mp3(), 'song.mp3', 'audio/mpeg'],
  ['a MOV that is called an MP4', 'clip.mp4', sample.mov(), 'clip.mov', 'video/quicktime'],
  ['an AVIF that is called a JPEG', 'a.jpg', sample.avif(), 'a.avif', 'image/avif'],
  ['a PDF without an ending', 'scan', sample.pdf(), 'scan.pdf', 'application/pdf'],
])('gives %s the right ending', async (_, name, data, called, type) => {
  expect(await look(name, data)).toMatchObject({ name: called, type })
})

test('keeps the capitals of an ending that fits', async () => {
  expect(await look('A.JPG', sample.jpeg())).toMatchObject({ name: 'A.JPG', type: 'image/jpeg' })
})

test.each([
  ['a program', sample.exe()],
  ['a program for Linux', sample.elf()],
  ['a program for a Mac', sample.macho()],
  ['a WebAssembly module', sample.wasm()],
  ['a Java class', sample.java()],
  ['a script', sample.script()],
])('refuses %s, whatever it is called', async (_, data) => {
  for (const name of ['a.exe', 'a.png', 'a.txt', 'a.pdf', 'a.docx', 'a.mp3', 'a.dat', 'a', 'a.EXE', 'a.png.exe'])
    expect(await refusedWith(name, data), name).toBe('file_unsafe')
})

test.each([
  ['an SVG', sample.svg()],
  ['an SVG with a prolog', sample.svgWithProlog()],
  ['a web page', sample.html()],
])('refuses %s, also when it is called something else', async (_, data) => {
  for (const name of ['a.svg', 'a.html', 'a.png', 'a.jpg', 'a.txt', 'a.pdf', 'a.docx', 'a', 'a.mp3'])
    expect(await refusedWith(name, data), name).toBe('file_unsafe')
})

test('refuses markup that starts after a byte order mark, spaces or in another encoding', async () => {
  const marked = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), sample.svg()])
  const wide = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(sample.svg().toString(), 'utf16le')])
  const spaced = Buffer.from(`\n\n  \t${sample.html().toString()}`)
  for (const data of [marked, wide, spaced]) expect(await refusedWith('a.txt', data)).toBe('file_unsafe')
})

test.each([
  ['a script', 'a.sh'],
  ['a script', 'a.js'],
  ['a batch file', 'a.bat'],
  ['a PowerShell script', 'a.ps1'],
  ['a shortcut', 'a.url'],
  ['an installer', 'a.msi'],
  ['an app', 'a.app'],
  ['a document with macros', 'a.docm'],
  ['a spreadsheet with macros', 'a.xlsm'],
  ['a web page', 'a.htm'],
  ['a picture that can hold a script', 'a.svg'],
  ['a script with a capital', 'a.JS'],
  ['a program, with a dot and spaces behind it', 'a.exe. . '],
  ['a program, hidden behind letters that write backwards', 'a\u202Egpj.exe'],
  ['a program, with its ending split by a line break', 'a.e\nxe'],
  ['a program, with a path in front', 'C:\\Users\\a\\b.exe'],
])('refuses a name that ends like %s (%s) even when the content is harmless', async (_, name) => {
  expect(await refusedWith(name, sample.text())).toBe('file_unsafe')
  expect(await refusedWith(name, sample.png())).toBe('file_unsafe')
})

test('refuses a document with macros, but not one that has none', async () => {
  expect(await refusedWith('a.docx', sample.docxWithMacros())).toBe('file_unsafe')
  expect(await refusedWith('a.xlsx', sample.xlsxWithMacros())).toBe('file_unsafe')
  expect(await refusedWith('a.odt', sample.odtWithMacros())).toBe('file_unsafe')
  expect(await refusedWith('macros.DOCX', sample.docxWithMacros())).toBe('file_unsafe')
  expect(await look('a.docx', sample.docx())).toMatchObject({ type: expect.stringContaining('wordprocessing') })
})

// Made by a real program, so that the hand-made samples are not the only proof. Only where macOS has it.
test.skipIf(process.platform !== 'darwin')('accepts a text document made by a real program', async () => {
  const folder = temporaryFolder()
  writeFileSync(join(folder, 'a.html'), '<p>Hello <b>world</b></p>')
  for (const [ending, type] of [
    ['odt', 'opendocument.text'],
    ['docx', 'wordprocessing'],
  ] as const) {
    execFileSync('textutil', ['-convert', ending, join(folder, 'a.html'), '-output', join(folder, `real.${ending}`)])
    const data = readFileSync(join(folder, `real.${ending}`))
    expect(await look(`real.${ending}`, data)).toMatchObject({ type: expect.stringContaining(type) })
  }
})

test.each([
  ['text', 'a.png', sample.text()],
  ['text', 'a.mp3', sample.text()],
  ['text', 'a.pdf', sample.text()],
  ['text', 'a.docx', sample.text()],
  ['a PNG', 'a.txt', sample.png()],
  ['a PNG', 'a.pdf', sample.png()],
  ['a PNG', 'a.docx', sample.png()],
  ['a PDF', 'a.png', sample.pdf()],
  ['a PDF', 'a.docx', sample.pdf()],
  ['a zip file', 'a.png', sample.plainZip()],
  ['a zip file', 'a.txt', sample.plainZip()],
  ['a zip file', 'a.docx', sample.plainZip()],
  ['a spreadsheet', 'a.docx', sample.xlsx()],
  ['a Word document', 'a.xlsx', sample.docx()],
  ['a Word document', 'a.odt', sample.docx()],
  ['an ebook', 'a.odt', sample.epub()],
  ['an OpenDocument text', 'a.ods', sample.odt()],
  ['an old Word document', 'a.docx', sample.oldOffice()],
  ['an old Word document', 'a.png', sample.oldOffice()],
  ['a zip file with a broken end', 'a.docx', sample.docx().subarray(0, 100)],
  ['an MP3', 'a.pdf', sample.mp3()],
  ['an MP4', 'a.txt', sample.mp4()],
  ['text in UTF-16', 'a.png', sample.utf16()],
  ['RTF', 'a.png', sample.rtf()],
])('refuses %s called %s, because it is not that', async (_, name, data) => {
  expect(await refusedWith(name, data)).toBe('file_disguised')
})

test('refuses nothing at all', async () => {
  expect(await refusedWith('a.txt', Buffer.alloc(0))).toBe('file_empty')
  expect(await refusedWith('a.exe', Buffer.alloc(0))).toBe('file_empty')
})

test('accepts things that only look like trouble', async () => {
  const eggs = await look('shopping.txt', sample.text('Buy free range eggs\n'))
  expect(eggs).toEqual({ name: 'shopping.txt', type: 'text/plain' })
  expect(await look('page.txt', Buffer.from('<p>hello</p>'))).toMatchObject({ type: 'text/plain' })
  expect(await look('a.json', Buffer.from('{"a": [1, 2]}'))).toMatchObject({ type: 'application/json' })
  expect(await look('a.csv', Buffer.from('a,b\n1,2\n'))).toMatchObject({ type: 'text/csv' })
  expect(await look('a.ics', Buffer.from('BEGIN:VCALENDAR\nEND:VCALENDAR\n'))).toMatchObject({ type: 'text/calendar' })
})

test('keeps what it knows little about, but only to download', async () => {
  for (const name of ['a.dat', 'a.xyz', 'a', '.hidden', 'a.tar.gz']) {
    expect(await look(name, sample.binary())).toMatchObject({ type: 'application/octet-stream' })
    expect(await look(name, sample.text())).toMatchObject({ type: 'application/octet-stream' })
  }
})

test('knows a size without reading all of a picture, and none when it is cut short', async () => {
  const picture = sample.jpeg({ width: 300, height: 200 })
  expect(await look('a.jpg', picture)).toMatchObject({ width: 300, height: 200 })
  for (const cut of [5, 8]) {
    const found = await look('a.jpg', picture.subarray(0, cut))
    expect(found).toMatchObject({ type: 'image/jpeg' })
    expect(found.width).toBeUndefined()
  }
  expect(await look('a.png', sample.png().subarray(0, 12))).toEqual({ name: 'a.png', type: 'image/png' })
  expect(await look('a.png', sample.png(0, 0))).toEqual({ name: 'a.png', type: 'image/png' })
  expect(await look('a.gif', sample.gif().subarray(0, 8))).toEqual({ name: 'a.gif', type: 'image/gif' })
  expect(await look('a.webp', sample.webp().subarray(0, 20))).toEqual({ name: 'a.webp', type: 'image/webp' })
})

test('does not stay long on a picture made of filler', async () => {
  // Any number of 0xFF can stand between two parts of a JPEG.
  const start = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0])
  const filler = Buffer.concat([start, Buffer.alloc(1024 * 1024, 0xff)])
  const started = Date.now()
  expect(await look('a.jpg', filler)).toMatchObject({ type: 'image/jpeg' })
  expect(Date.now() - started).toBeLessThan(3000)
})

test('makes every name safe to show and to save', () => {
  expect(tidyName('holiday.jpg')).toBe('holiday.jpg')
  expect(tidyName('../../etc/passwd')).toBe('passwd')
  expect(tidyName('C:\\Users\\me\\a.txt')).toBe('a.txt')
  expect(tidyName('a/b/c.txt')).toBe('c.txt')
  expect(tidyName('a\nb\tc\u0000d.txt')).toBe('abcd.txt')
  expect(tidyName('evil\u202Egpj.exe')).toBe('evilgpj.exe')
  expect(tidyName('a<b>:"|?*.txt')).toBe('a-b------.txt')
  expect(tidyName('  spaced name . ')).toBe('spaced name')
  expect(tidyName('a.exe.')).toBe('a.exe')
  expect(tidyName('a.exe \u00a0.')).toBe('a.exe')
  expect(tidyName('')).toBe('file')
  expect(tidyName('...')).toBe('file')
  expect(tidyName('\u202E\u0007')).toBe('file')
  expect(tidyName('cafe\u0301.txt')).toBe('caf\u00e9.txt')
  const long = tidyName(`${'x'.repeat(500)}.jpeg`)
  expect(long).toHaveLength(mostOfFile.name)
  expect(long.endsWith('.jpeg')).toBe(true)
  expect(tidyName('y'.repeat(500))).toHaveLength(mostOfFile.name)
  expect(splitName('a.b.png')).toEqual({ start: 'a.b', ending: 'png' })
  expect(splitName('.png')).toEqual({ start: '.png', ending: '' })
  expect(splitName('a.')).toEqual({ start: 'a.', ending: '' })
  expect(splitName('a.b c')).toEqual({ start: 'a.b c', ending: '' })
})

const folderFor = () => {
  const place = places(temporaryFolder())
  return { place, storage: folderStorage(place) }
}
const streamOf = (...parts: Buffer[]) =>
  new ReadableStream<Uint8Array>({
    start(each) {
      for (const part of parts) each.enqueue(part)
      each.close()
    },
  })
const readAll = async (stream: ReadableStream<Uint8Array>) => {
  const parts: Uint8Array[] = []
  for await (const part of stream) parts.push(part)
  return Buffer.concat(parts)
}

test('storage keeps what arrived under its ID, a part of it can be read, and a part of the file can be opened', async () => {
  const { place, storage } = folderFor()
  const data = Buffer.from('0123456789')
  const arrived = (await storage.take(streamOf(data.subarray(0, 4), data.subarray(4)), 100))!
  expect(arrived.size).toBe(10)
  expect(arrived.hash).toBe('84d89877f0d4041efb6bf91a16f0248f2fd573e6af05c19f96bedb9f882f7882')
  expect(await arrived.read(3, 4)).toEqual(Buffer.from('3456'))
  expect(await arrived.read(8, 100)).toEqual(Buffer.from('89'))
  expect(await arrived.read(50, 5)).toEqual(Buffer.alloc(0))
  expect(readdirSync(place.uploads)).toHaveLength(1)

  await arrived.keep('019b2f00-0000-7000-8000-0000000000ab')
  expect(readdirSync(place.uploads)).toEqual([])
  expect(readFileSync(join(place.files, 'ab', '019b2f00-0000-7000-8000-0000000000ab'), 'utf8')).toBe('0123456789')
  const id = '019b2f00-0000-7000-8000-0000000000ab'
  expect((await readAll((await storage.open(id))!)).toString()).toBe('0123456789')
  expect((await readAll((await storage.open(id, { from: 2, to: 4 }))!)).toString()).toBe('234')
  expect((await readAll((await storage.open(id, { from: 9, to: 9 }))!)).toString()).toBe('9')
  expect(await storage.open('019b2f00-0000-7000-8000-0000000000cd')).toBeUndefined()
  await storage.remove(id)
  expect(await storage.open(id)).toBeUndefined()
  await storage.remove(id)
})

test('storage drops what is too large, or is dropped, and leaves nothing behind', async () => {
  const { place, storage } = folderFor()
  expect(await storage.take(streamOf(Buffer.alloc(11)), 10)).toBeUndefined()
  expect(await storage.take(streamOf(Buffer.alloc(6), Buffer.alloc(6)), 10)).toBeUndefined()
  expect((await storage.take(streamOf(Buffer.alloc(10)), 10))?.size).toBe(10)
  expect(readdirSync(place.uploads)).toHaveLength(1)
  const arrived = (await storage.take(streamOf(Buffer.alloc(3)), 10))!
  await arrived.drop()
  await arrived.drop()
  expect(readdirSync(place.uploads)).toHaveLength(1)
  const broken = new ReadableStream<Uint8Array>({
    start(each) {
      each.enqueue(Buffer.alloc(5))
      each.error(new Error('the connection was lost'))
    },
  })
  await expect(storage.take(broken, 10)).rejects.toThrow('the connection was lost')
  expect(readdirSync(place.uploads)).toHaveLength(1)
})

test('storage empties the folder for what is arriving each time it starts', async () => {
  const place = places(temporaryFolder())
  const first = folderStorage(place)
  await first.take(streamOf(Buffer.alloc(3)), 10)
  writeFileSync(join(place.uploads, 'left-behind'), 'x')
  expect(readdirSync(place.uploads).length).toBeGreaterThan(0)
  folderStorage(place)
  expect(readdirSync(place.uploads)).toEqual([])
})
