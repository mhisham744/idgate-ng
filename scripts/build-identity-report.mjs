// Publish reviewed, repository-owned Markdown as a standalone static reading page.
// This page never imports the application or connects to shared workspace APIs.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Marked } from 'marked'

const root = fileURLToPath(new URL('../', import.meta.url))
const out = resolve(root, 'public/identity-report')
const read = path => readFile(resolve(root, path), 'utf8')
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const plain = value => value.replace(/[*`_]/g, '')
const slug = value => plain(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const digest = value => createHash('sha256').update(value).digest('hex')
const sections = [
  ['research', 'docs/IDENTITY-RESEARCH.md'],
  ['testing', 'docs/IDENTITY-TESTING-PUBLIC.md'],
  ['evidence', 'docs/IDENTITY-EVIDENCE-PUBLIC.md'],
]
const sources = {}
const replacements = {}
const manifest = {
  publicationVersion: JSON.parse(await read('package.json')).version,
  evidenceBaseline: { version: '1.13.0', sourceCommit: '0a2cb49', buildId: '1798315248050' },
  documents: [],
}

for (const [section, path] of sections) {
  const source = await read(path)
  // Catch accidental inclusion of private operational material before publication.
  if (/\/Users\/|\/tmp\/|postgres(?:ql)?:\/\/|BEGIN (?:RSA |EC )?PRIVATE KEY|(?:sk_live_|whsec_)/i.test(source)) {
    throw new Error('Private operational material found in public document: ' + path)
  }
  sources[section] = source
  manifest.documents.push({ section, sha256: digest(source) })
  const toc = []
  const used = new Map()
  const parser = new Marked({ gfm: true, breaks: false, async: false })
  parser.use({ renderer: {
    heading(token) {
      const base = section + '-' + slug(token.text)
      const count = used.get(base) || 0
      used.set(base, count + 1)
      const id = base + (count ? '-' + (count + 1) : '')
      const level = Math.min(6, token.depth + 1)
      if (token.depth === 2) toc.push({ id, text: plain(token.text) })
      return '<h' + level + ' id="' + id + '">' + this.parser.parseInline(token.tokens) + '</h' + level + '>\n'
    },
    link(token) {
      const label = this.parser.parseInline(token.tokens)
      const originalHref = token.href.trim()
      const href = originalHref.startsWith('./') ? '/identity-report/' + originalHref.slice(2) : originalHref
      if (!/^(https?:\/\/|#[a-z]|\/(?!\/)|\.\/)/i.test(href)) return label
      const external = /^https?:\/\//i.test(href) && !href.startsWith('https://idgate-ng.vercel.app/')
      const citation = href.startsWith('#reference-') ? ' class="citation" aria-label="Source ' + escape(token.text) + '"' : ''
      return '<a href="' + escape(href) + '"' + citation + (external ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + label + '</a>'
    },
    listitem(token) {
      const reference = section === 'research' && token.text.match(/^\[([A-Z]\d+)\]\(#reference-/)
      return '<li' + (reference ? ' id="reference-' + reference[1].toLowerCase() + '"' : '') + '>' + this.parser.parse(token.tokens) + '</li>\n'
    },
    table(token) {
      const headers = token.header.map(cell => plain(cell.text))
      const row = (cells, header = false) => '<tr>' + cells.map((cell, i) => header
        ? '<th scope="col">' + this.parser.parseInline(cell.tokens) + '</th>'
        : '<td data-label="' + escape(headers[i]) + '">' + this.parser.parseInline(cell.tokens) + '</td>').join('') + '</tr>'
      return '<table><thead>' + row(token.header, true) + '</thead><tbody>' + token.rows.map(cells => row(cells)).join('') + '</tbody></table>\n'
    },
    html(token) { return escape(token.text) },
    image(token) { return escape(token.text) },
  } })
  let markdown = source.replace(/^# .+\n+/, '')
  if (section === 'research') markdown = markdown.replace(/\[([A-Z]\d+)\](?!\()/g, (_, code) => '[' + code + '](#reference-' + code.toLowerCase() + ')')
  replacements[section.toUpperCase()] = parser.parse(markdown)
  replacements[section.toUpperCase() + '_TOC'] = toc.map(({ id, text }) => '<li><a href="#' + id + '"><span>' + escape(text) + '</span></a></li>').join('\n')
}

let html = await read('templates/identity-report.html')
for (const [key, value] of Object.entries(replacements)) html = html.replace('{{' + key + '}}', () => value)
if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('Unresolved report template marker')
const ids = [...html.matchAll(/id="([^"]+)"/g)].map(match => match[1])
if (new Set(ids).size !== ids.length) throw new Error('Duplicate report section ID')
for (const match of html.matchAll(/href="#([^"]+)"/g)) {
  if (!ids.includes(match[1])) throw new Error('Broken report anchor: ' + match[1])
}
await mkdir(out, { recursive: true })
await writeFile(resolve(out, 'index.html'), html)
await writeFile(resolve(out, 'identity-research.md'), sources.research)
await writeFile(resolve(out, 'testing-instructions.md'), sources.testing)
await writeFile(resolve(out, 'test-evidence.md'), sources.evidence)
await writeFile(resolve(out, 'publication.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log('Published static identity report: ' + manifest.documents.length + ' documents, ' + ids.length + ' anchors, no application API dependency.')
