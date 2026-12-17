import { readFileSync, writeFileSync } from 'node:fs'
// Keep a local file build for people who don't have a package manager.
const text = (path) => readFileSync(path, 'utf8')
const html = text('dist/index.html')
const code = text('dist/' + html.match(/src="\.\/(assets\/[^"/]+\.js)"/)[1])
const styles = text('dist/' + html.match(/href="\.\/(assets\/[^"/]+\.css)"/)[1])
const license = text('node_modules/three/LICENSE')
if (/<\/script/i.test(code) || /<\/style/i.test(styles)) throw Error('Unexpected closing tag in build')
const single = html
  .replace(
    /<script type="module"[^>]*><\/script>/,
    () => `<!-- Three.js\n${license}\n-->\n<script type="module">${code}</script>`,
  )
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${styles}</style>`)
if (/<(?:script|link)\s[^>]*(?:src|href)="\.\/assets\//.test(single)) throw Error('Unexpected build structure')
writeFileSync('dist/Istanbul.html', single)
