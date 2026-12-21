import { readFileSync, writeFileSync } from 'node:fs'

// npm version runs this after updating package.json and before making its commit.
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected a stable release version')
const readme = readFileSync('README.md', 'utf8')
const updated = readme
  .replace(/(releases\/(?:download|tag)\/|LinkDrop-|直接下载轻传 |\[\*\*|\| 功能 \| )v\d+\.\d+\.\d+/g, '$1v' + version)
  .replace(/\) \(\d+ MiB\) ·/, ') ·')
writeFileSync('README.md', updated)
