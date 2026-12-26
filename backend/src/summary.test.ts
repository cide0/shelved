import { expect, it } from 'vitest'
import { readSummary } from './summary.ts'

const textOf = (html: string) => readSummary(html)?.map(({ text }) => text).join('') ?? null

it('keeps paragraphs, line breaks, bold and italic text', () => {
  expect(readSummary('<p><b>A  classic.</b> Read\n<i>Momo</i>!</p><p>One<br>two<br/><br />three</p>')).toEqual([
    { text: 'A classic.', bold: true },
    { text: ' Read' },
    { text: ' Momo', italic: true },
    { text: '!\n\nOne\ntwo\n\nthree' },
  ])
  expect(readSummary('<strong><em>Both</em></strong>')).toEqual([{ text: 'Both', bold: true, italic: true }])
  expect(textOf('<ul><li>One</li><li>Two</li></ul>')).toBe('One\nTwo')
})

it('leaves out empty lines at the beginning, at the end and in a row', () => {
  expect(textOf('<br><p> </p><p>One</p><p>&nbsp;</p><br><br><p>Two</p><br> ')).toBe('One\n\nTwo')
})

it.each([
  ['<script>alert(1)</script>Text', 'Text'],
  ['Text<script>alert(1)', 'Text'],
  ['<SCRIPT src="x">a</SCRIPT >Text<style>p { color: red }</style>', 'Text'],
  ['<img src=x onerror="alert(1)">Text', 'Text'],
  ['<a href="javascript:alert(1)" title="a > b">Text</a>', 'Text'],
  ['<b onclick=alert(1)>Text</b>', 'Text'],
  ['Te<!-- <b>no</b> -->xt', 'Te xt'],
  ['<scr<script>x</script>ipt>Text', 'Text'],
])('takes everything else out of %s', (html, text) => {
  expect(textOf(html)).toBe(text)
})

it('reads entities once, so that they never become tags', () => {
  expect(textOf('T&ouml;chter &amp; S&#246;hne&#x2026; &bdquo;&Eacute;t&eacute;&ldquo; &unknown;')).toBe(
    'Töchter & Söhne… „Été“ &unknown;',
  )
  expect(textOf('&lt;script&gt;alert(1)&lt;/script&gt;')).toBe('<script>alert(1)</script>')
  expect(textOf('&amp;lt;b&amp;gt;')).toBe('&lt;b&gt;')
  expect(textOf('a&#0;b&#9999999;c&#x110000;d')).toBe('abcd')
})

it('copes with tags that are not closed or never opened', () => {
  expect(readSummary('One <b>two <i>three')).toEqual([
    { text: 'One' },
    { text: ' two', bold: true },
    { text: ' three', bold: true, italic: true },
  ])
  expect(readSummary('</b>One</i> <b>two</b>')).toEqual([{ text: 'One' }, { text: ' two', bold: true }])
  expect(textOf('One <a href="x')).toBe('One')
  expect(textOf('1 < 2 and 3 > 2')).toBe('1 < 2 and 3 > 2')
})

it.each([undefined, null, 7, {}, '', ' <p> </p>', '<script>x</script>'])('finds nothing in %s', (html) => {
  expect(readSummary(html)).toBeNull()
})

it('is quick with nonsense and shortens it', () => {
  const start = performance.now()
  for (const part of ['<', '<b ', '<b "', '<!--', '<script', '&#', 'a<']) readSummary(part.repeat(50_000))
  expect(performance.now() - start).toBeLessThan(2000)
  expect(textOf('a'.repeat(50_000))).toHaveLength(12_000)
})
