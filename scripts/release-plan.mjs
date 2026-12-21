import { readFileSync, appendFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const { GITHUB_EVENT_NAME: event, GITHUB_REF: ref, GITHUB_OUTPUT: output, BEFORE } = process.env
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
const tag = 'v' + version
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version))
  throw Error('Expected a stable version in MAJOR.MINOR.PATCH format')
if (lock.version !== version || lock.packages[''].version !== version)
  throw Error('Version mismatch. Use npm version to update both package files.')

let publish = false
if (event === 'push' && ref?.startsWith('refs/tags/')) {
  if (ref !== 'refs/tags/' + tag) throw Error('Tag does not match ' + tag)
  publish = true
} else if (event === 'push' && ref === 'refs/heads/main') {
  if (!/^[0-9a-f]{40}$/.test(BEFORE) || /^0+$/.test(BEFORE)) throw Error('Missing previous commit')
  const previous = execFileSync('git', ['show', BEFORE + ':package.json'], { encoding: 'utf8' })
  publish = JSON.parse(previous).version !== version
}
console.log(tag, publish ? 'publish after checks' : 'build only')
if (output) appendFileSync(output, 'tag=' + tag + '\npublish=' + publish + '\n')
