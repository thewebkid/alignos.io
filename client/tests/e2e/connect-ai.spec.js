import { expect, test } from '@playwright/test'

test('footer exposes AI-first Connect your AI modal, starter prompts, and manual disclosure', async ({ page }) => {
  await page.goto('/')
  const footer = page.locator('footer.app-footer')
  await expect(footer.getByRole('link', { name: 'llms.txt' })).toHaveAttribute('href', '/llms.txt')

  await footer.getByRole('button', { name: 'Connect your AI' }).click()
  const modal = page.locator('.connect-ai-modal')
  await expect(modal).toBeVisible()

  // Primary AI-guided walkthrough prompt is visible and copyable
  const promptField = modal.locator('#connect-ai-prompt')
  await expect(promptField).toBeVisible()
  await expect(promptField).toHaveValue(/https:\/\/alignos\.io\/connect\.md/)
  await expect(promptField).toHaveValue(/No authentication/i)

  await modal.getByRole('button', { name: 'Copy message for your AI' }).click()
  await expect(modal.getByRole('button', { name: /Copied/ })).toBeVisible()

  // Post-connect starter prompts are copyable
  const firstStarterCopy = modal.locator('.connect-ai-starter-item button').first()
  await firstStarterCopy.click()
  await expect(firstStarterCopy).toHaveText('Copied')

  // Manual setup starts collapsed and exposes copyable URL + No authentication callout
  const manualDetails = modal.locator('details.connect-ai-manual')
  await expect(manualDetails).not.toHaveAttribute('open', '')
  await manualDetails.locator('summary').click()
  await expect(modal.locator('#connect-ai-url')).toHaveValue('https://alignos.io/mcp')
  await modal.getByRole('button', { name: 'Copy URL' }).click()
  await expect(modal.getByRole('button', { name: 'Copied' })).toBeVisible()

  await expect(modal.getByRole('link', { name: 'llms.txt' })).toHaveAttribute('href', '/llms.txt')
})

test('return-room shows Connect your AI beside the single bundle download', async ({ page }) => {
  await page.goto('/return-room')
  const downloads = page.locator('.collection-bundle a[download]')
  await expect(downloads).toHaveCount(1)
  await expect(downloads.first()).toHaveAttribute('href', '/bundles/return-room-readings.md')

  await page.locator('.collection-bundle').getByRole('button', { name: 'Connect your AI' }).click()
  const modal = page.locator('.connect-ai-modal')
  await expect(modal).toBeVisible()
  await expect(modal.locator('#connect-ai-prompt')).toBeVisible()

  await modal.locator('details.connect-ai-manual summary').click()
  await expect(modal.locator('#connect-ai-url')).toHaveValue('https://alignos.io/mcp')
})

test('standalone /connect page renders the AI-first onboarding experience', async ({ page }) => {
  await page.goto('/connect')
  await expect(page.getByRole('heading', { level: 1, name: 'Connect your AI' })).toBeVisible()
  await expect(page.locator('#connect-ai-prompt')).toHaveValue(/https:\/\/alignos\.io\/connect\.md/)
  await expect(page.locator('.connect-ai-starter-item')).toHaveCount(4)

  await page.locator('details.connect-ai-manual summary').click()
  await expect(page.locator('#connect-ai-url')).toHaveValue('https://alignos.io/mcp')
})

test('search overlay supports instant prefix and multi-word BM25 queries', async ({ page }) => {
  await page.goto('/')
  await page.locator('.btn-search').click()
  const input = page.getByPlaceholder('Search codexes...')
  await input.fill('sovereig')
  await expect(page.locator('.search-result').first()).toBeVisible({ timeout: 15_000 })

  await input.fill('trust between sovereigns and AI')
  await expect(page.locator('.search-result').first()).toBeVisible()
  await expect(page.locator('.search-result .result-snippet mark').first()).toBeVisible()
})
