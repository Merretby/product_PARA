// End-to-end checks in real Chrome against the built site.
//   npm run build && npx vite preview --port 4173 &
//   node tests/browser.mjs <desktop|mobile|large|all> [output folder]
import assert from 'node:assert/strict'
import { mkdirSync, statSync } from 'node:fs'
import { chromium, devices } from 'playwright'

const [scenario = 'desktop', out = 'test-results'] = process.argv.slice(2)
const base = process.env.BASE_URL ?? 'http://localhost:4173'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext(
  scenario === 'mobile' ? { ...devices['iPhone 13'], defaultBrowserType: undefined } : { viewport: { width: 1360, height: 900 } })
const page = await context.newPage()
page.setDefaultTimeout(8000)
const problems = []
page.on('pageerror', (e) => problems.push(String(e)))
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
const shot = (name) => page.screenshot({ path: `${out}/${scenario}-${name}.png` })
const card = (id) => page.locator(`article[data-id="${id}"]`)
const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('paramazar.selection.v1') ?? '[]'))
const search = (q) => page.getByRole('searchbox').fill(q)
const noOverflow = async () =>
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow')

async function generate(name, button = 'Générer mon PDF') {
  const t = Date.now()
  const waiting = page.waitForEvent('download', { timeout: 280_000 })
  await page.getByRole('button', { name: button, exact: true }).click()
  const download = await waiting
  assert.equal(download.suggestedFilename(), 'Paramazar_Produits_a_Supprimer.pdf')
  await download.saveAs(`${out}/${name}.pdf`)
  console.log(`${name}: ${((Date.now() - t) / 1000).toFixed(1)} s, ${(statSync(`${out}/${name}.pdf`).size / 1e6).toFixed(1)} MB`)
}

if (scenario === 'desktop' || scenario === 'mobile') {
  await page.goto(base)
  await page.getByRole('link', { name: 'Commencer la sélection' }).waitFor()
  await page.waitForLoadState('networkidle')
  await noOverflow()
  await shot('home')
  await page.getByRole('link', { name: 'Commencer la sélection' }).click()
  await card(1).waitFor()
  await page.waitForLoadState('networkidle')
  const loaded = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.name.includes('/products/')).length)
  assert.ok(loaded <= 60, `too many images loaded: ${loaded}`)

  // Select, undo, select again
  await card(1).getByRole('button').click()
  assert.match(await card(1).getByRole('button').innerText(), /Sélectionné/)
  assert.deepEqual(await stored(), [1])
  await card(1).getByRole('button').click()
  assert.deepEqual(await stored(), [])
  for (const id of [1, 3]) await card(id).getByRole('button').click()
  await shot('catalogue')
  await noOverflow()

  // By number, across categories, including no photo (13) and Arabic text (1313)
  for (const id of [13, 1313, 8598, 12779]) {
    await search(String(id))
    await card(id).getByRole('button').click()
  }
  await search('zzzz')
  await page.getByText('Aucun produit trouvé').waitFor()
  await page.getByRole('button', { name: 'Effacer les filtres' }).click()

  // Filters
  if (scenario === 'mobile') await page.getByRole('button', { name: /^Filtres/ }).click()
  await page.getByLabel('Sans photo').check()
  await page.getByText(/^470\sproduits/).waitFor()
  await shot('filters')
  await page.getByLabel('Sans photo').uncheck()
  await page.getByLabel('Sélectionnés', { exact: true }).check()
  await page.getByText(/^6\sproduits/).waitFor()
  await page.getByLabel('Sélectionnés', { exact: true }).uncheck()
  await page.getByLabel('Trier').selectOption('price-desc')
  await card(8598).waitFor()
  await page.getByLabel('Trier').selectOption('number')
  await page.getByRole('button', { name: 'Suivant' }).click()
  await card(49).waitFor()

  // Refresh keeps the selection
  await page.reload()
  await page.waitForFunction(() => document.querySelector('nav')?.textContent?.includes('6'))
  assert.deepEqual(await stored(), [1, 3, 13, 1313, 8598, 12779])

  // Review page: remove one, cancel a clear
  await page.getByRole('navigation').first().getByRole('link', { name: /Ma sélection/ }).click()
  await page.locator('li[data-id="3"]').getByRole('button').click()
  assert.deepEqual(await stored(), [1, 13, 1313, 8598, 12779])
  await shot('selection')
  await noOverflow()
  await page.getByRole('button', { name: 'Tout effacer' }).click()
  await shot('confirm')
  await page.getByRole('button', { name: 'Garder ma sélection' }).click()
  assert.equal((await stored()).length, 5)

  // Finish, generate, change, regenerate
  await page.getByRole('link', { name: 'Terminer la sélection' }).click()
  await page.getByText('Votre sélection est prête !').waitFor()
  await generate(`${scenario}-few`)
  await page.getByText(/Votre PDF est téléchargé/).waitFor()
  await shot('finish')
  await noOverflow()
  await page.getByRole('link', { name: 'Modifier ma sélection' }).click()
  await page.locator('li[data-id="13"]').getByRole('button').click()
  await page.getByRole('link', { name: 'Terminer la sélection' }).click()
  await page.getByText(/Votre sélection a changé/).waitFor()
  await generate(`${scenario}-again`, 'Régénérer mon PDF')

  // Confirmed clear
  await page.getByRole('link', { name: 'Modifier ma sélection' }).click()
  await page.getByRole('button', { name: 'Tout effacer' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Tout effacer' }).click()
  await page.getByText('Aucun produit à supprimer').waitFor()
  assert.deepEqual(await stored(), [])
} else {
  const n = scenario === 'all' ? 12779 : 1500
  // Spread over the whole catalogue so that many categories are involved.
  await page.addInitScript(([n]) => localStorage.setItem('paramazar.selection.v1',
    JSON.stringify(Array.from({ length: n }, (_, i) => 1 + Math.floor((i * 12779) / n)))), [n])
  await page.goto(`${base}/#/catalogue`)
  await card(1).waitFor()
  const t = Date.now()
  await search('nuxe creme')
  await page.waitForFunction(() => document.querySelector('article h3')?.textContent?.startsWith('NUXE'))
  console.log(`search: ${Date.now() - t} ms`)
  await page.goto(`${base}/#/terminer`)
  await page.getByText('Votre sélection est prête !').waitFor()
  await generate(scenario)
  await page.getByText(/Votre PDF est téléchargé/).waitFor()
  assert.equal(await page.getByText(/pas pu être chargée/).count(), 0)
  console.log('JS heap', await page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e6)), 'MB')
}
assert.deepEqual(problems, [])
await browser.close()
console.log(`${scenario}: OK`)
