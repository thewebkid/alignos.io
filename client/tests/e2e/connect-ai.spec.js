import { expect, test } from '@playwright/test'

const MCP_URL = 'https://alignos.io/mcp'

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

const readClipboard = (page) => page.evaluate(() => navigator.clipboard.readText())

test('footer exposes AI-first Connect your AI modal, starter prompts, and manual disclosure', async ({ page }) => {
  await page.goto('/')
  const footer = page.locator('footer.app-footer')
  await expect(footer.getByRole('link', { name: 'llms.txt' })).toHaveAttribute('href', '/llms.txt')

  await footer.getByRole('button', { name: 'Connect your AI' }).click()
  const modal = page.locator('.connect-ai-modal')
  await expect(modal).toBeVisible()

  // Primary AI-guided walkthrough prompt is visible and copyable
  const promptField = modal.getByLabel('Message to paste into your AI chat')
  await expect(promptField).toBeVisible()
  await expect(promptField).toHaveValue(/https:\/\/alignos\.io\/connect\.md/)
  await expect(promptField).toHaveValue(/No authentication/i)

  await modal.getByRole('button', { name: 'Copy message for your AI' }).click()
  await expect(modal.getByRole('button', { name: /Copied/ })).toBeVisible()
  // The clipboard really holds the prompt that is shown, not just a "Copied" label.
  expect(await readClipboard(page)).toBe(await promptField.inputValue())
  await expect(modal.getByRole('status')).toHaveText('Copied to the clipboard.')

  // Post-connect starter prompts are copyable
  const firstStarter = modal.locator('.connect-ai-starter-item').first()
  await firstStarter.getByRole('button').click()
  await expect(firstStarter.getByRole('button')).toHaveText('Copied')
  expect(await readClipboard(page)).toMatch(/^Use Alignos/)

  // Manual setup starts collapsed and exposes copyable URL + No authentication callout
  const manualDetails = modal.locator('details.connect-ai-manual')
  await expect(manualDetails).not.toHaveAttribute('open', '')
  await manualDetails.locator('summary').click()
  await expect(modal.getByLabel(/Connection address/)).toHaveValue(MCP_URL)
  await expect(modal.getByLabel('Name', { exact: true })).toHaveValue('Alignos')
  await modal.getByRole('button', { name: 'Copy URL' }).click()
  await expect(modal.getByRole('button', { name: 'Copied' })).toBeVisible()
  expect(await readClipboard(page)).toBe(MCP_URL)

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
  await expect(modal.getByLabel('Message to paste into your AI chat')).toBeVisible()

  await modal.locator('details.connect-ai-manual summary').click()
  await expect(modal.getByLabel(/Connection address/)).toHaveValue(MCP_URL)

  // Still exactly one download after the modal has been opened.
  await expect(downloads).toHaveCount(1)
})

test('standalone /connect page renders the AI-first onboarding experience', async ({ page }) => {
  await page.goto('/connect')
  await expect(page.getByRole('heading', { level: 1, name: 'Connect your AI' })).toBeVisible()
  await expect(page.getByLabel('Message to paste into your AI chat')).toHaveValue(/https:\/\/alignos\.io\/connect\.md/)
  await expect(page.locator('.connect-ai-starter-item')).toHaveCount(4)

  // Headings descend h1 -> h2 on the page (no skipped level)
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(2)

  await page.locator('details.connect-ai-manual summary').click()
  await expect(page.getByLabel(/Connection address/)).toHaveValue(MCP_URL)
})

test('footer "Connect your AI" on /connect does not stack a duplicate modal or duplicate ids', async ({ page }) => {
  await page.goto('/connect')
  await page.locator('footer.app-footer').getByRole('button', { name: 'Connect your AI' }).click()

  await expect(page.locator('.connect-ai-modal')).toBeHidden()
  await expect(page.getByLabel('Message to paste into your AI chat')).toHaveCount(1)

  const duplicateIds = await page.evaluate(() => {
    const seen = new Set()
    const dupes = []
    for (const el of document.querySelectorAll('[id]')) {
      if (seen.has(el.id)) dupes.push(el.id)
      seen.add(el.id)
    }
    return dupes
  })
  expect(duplicateIds).toEqual([])
})

test('copy never claims success when the clipboard is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    document.execCommand = () => false
  })
  await page.goto('/connect')

  const copy = page.getByRole('button', { name: 'Copy message for your AI' })
  await copy.click()

  await expect(page.getByRole('status')).toContainText('Couldn’t copy automatically')
  await expect(page.getByRole('button', { name: /Copied/ })).toHaveCount(0)
  // The text is selected so Ctrl/Cmd+C finishes the job.
  const selected = await page.evaluate(() => {
    const el = document.activeElement
    return el?.value?.slice(el.selectionStart, el.selectionEnd).length ?? 0
  })
  expect(selected).toBeGreaterThan(50)
})

test('/connect fits a phone without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/connect')
  await page.locator('details.connect-ai-manual summary').click()
  await expect(page.getByLabel(/Connection address/)).toBeVisible()

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow).toBeLessThanOrEqual(0)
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
