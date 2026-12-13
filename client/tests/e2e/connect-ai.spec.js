import { expect, test } from '@playwright/test'

test('footer exposes Connect your AI modal and llms.txt link', async ({ page }) => {
  await page.goto('/')
  const footer = page.locator('footer.app-footer')
  await expect(footer.getByRole('link', { name: 'llms.txt' })).toHaveAttribute('href', '/llms.txt')

  await footer.getByRole('button', { name: 'Connect your AI' }).click()
  const modal = page.locator('.connect-ai-modal')
  await expect(modal).toBeVisible()
  await expect(modal.locator('#connect-ai-url')).toHaveValue('https://alignos.io/mcp')
  await expect(modal.getByRole('link', { name: 'llms.txt' })).toHaveAttribute('href', '/llms.txt')

  await modal.getByRole('button', { name: 'Copy URL' }).click()
  await expect(modal.getByRole('button', { name: 'Copied' })).toBeVisible()
})

test('return-room shows Connect your AI beside the single bundle download', async ({ page }) => {
  await page.goto('/return-room')
  const downloads = page.locator('.collection-bundle a[download]')
  await expect(downloads).toHaveCount(1)
  await expect(downloads.first()).toHaveAttribute('href', '/bundles/return-room-readings.md')

  await page.locator('.collection-bundle').getByRole('button', { name: 'Connect your AI' }).click()
  const modal = page.locator('.connect-ai-modal')
  await expect(modal).toBeVisible()
  await expect(modal.locator('#connect-ai-url')).toHaveValue('https://alignos.io/mcp')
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
