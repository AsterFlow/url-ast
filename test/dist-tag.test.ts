import { expect, test } from 'bun:test'

const script = `${import.meta.dir}/../.github/scripts/dist-tag.sh`

function distTag(version: string) {
  const { exitCode, stdout } = Bun.spawnSync([script, version], { stderr: 'ignore' })
  return exitCode === 0 ? stdout.toString().trim() : null
}

test('only a release is published as latest', () => {
  expect(distTag('2.0.0')).toBe('latest')
  expect(distTag('2.0.0+build.5')).toBe('latest')
  expect(distTag('2.1.0-beta.0')).toBe('beta')
  expect(distTag('2.1.0-rc.1')).toBe('rc')
  expect(distTag('2.1.0-0')).toBe('next')
  expect(distTag('2.1.0-latest.0')).toBe('next')
})

test('a text that is not a version stops the publish', () => {
  expect(distTag('v2.0.0')).toBeNull()
  expect(distTag('2.0.0; echo hi')).toBeNull()
})
