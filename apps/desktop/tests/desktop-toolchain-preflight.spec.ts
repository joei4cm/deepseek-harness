import { expect, it } from 'vitest'
import { missingDotnetSdk } from '../scripts/desktop-toolchain-preflight.ts'

it('accepts an installed .NET 10 SDK', () => {
  expect(missingDotnetSdk(['10.0.100 [C:\\Program Files\\dotnet\\sdk]'])).toBeUndefined()
})

it('reports the missing .NET 10 SDK', () => {
  expect(missingDotnetSdk([])).toContain('no SDK')
  expect(missingDotnetSdk(['9.0.301 [C:\\Program Files\\dotnet\\sdk]'])).toContain('9.0.301')
})
