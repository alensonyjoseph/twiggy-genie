import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { setup, testProfile } from './fixtures'
import { pool } from '../src/db'
if (process.env.REGRESSION === '1') process.loadEnvFile('private/test.env')
else if (!process.env.BROWSER_TARGET) process.loadEnvFile('.env.local')
async function main() {
  const base = process.env.BROWSER_TARGET ?? process.env.APP_ORIGIN!
  const local = process.env.REGRESSION === '1'
  if (local) await setup()

  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    headless: true,
  })
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } })
    const p = await ctx.newPage()
    p.on('pageerror', (e) => console.log('browser error', e.message))
    const button = (name: string) => p.getByRole('button', { name, exact: true })
    const fit = async () =>
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    await p.goto(base)
    const email = randomUUID() + '@example.test',
      password = randomUUID()
    await p.getByLabel('Email').fill(email)
    await p.getByLabel('Password').fill(password)
    await p
      .getByLabel('City')
      .selectOption(local ? testProfile.city : process.env.BROWSER_CITY || 'Bengaluru')
    await p.getByLabel('Delivery address').fill(testProfile.address)
    await p.getByLabel('Allergens').fill('peanut')
    await p.getByLabel('Budget').fill('300')
    await button('Create account').click()
    const input = p.getByLabel('Message Genie')
    await input.waitFor()
    const send = async (text: string) => {
      await input.fill(text)
      await input.press('Enter')
    }
    await fit()
    await p.getByRole('button', { name: /^Suggest / }).waitFor()
    await p.evaluate(() => {
      for (const n of ['SpeechRecognition', 'webkitSpeechRecognition'])
        Object.defineProperty(window, n, { value: undefined, configurable: true })
    })
    await button('Dictate request').click()
    await p.getByText(/Voice unavailable/).waitFor()
    console.log('PASS contextual prompt and voice unavailable text fallback')
    await p.evaluate(() => {
      class MockMic {
        onresult!: (e: unknown) => void
        onend!: () => void
        start() {
          this.onresult({ results: [[{ transcript: 'Review my meal' }]] })
          this.onend()
        }
      }
      Object.defineProperty(window, 'SpeechRecognition', { value: MockMic, configurable: true })
    })
    await button('Dictate request').click()
    assert.equal(await input.inputValue(), 'Review my meal')
    assert.equal(await p.locator('article').count(), 0)
    console.log('PASS simulated speech input stays editable and unsent')
    await send(
      local
        ? "Order something spicy under ₹300 in 30 minutes, no peanuts, I'm vegetarian"
        : "Order spicy Pani Puri under ₹300 in 30 minutes, no peanuts, I'm vegetarian",
    )
    const confirm = button('Yes, confirm')
    await confirm.waitFor({ timeout: 120000 })
    await button('Read reply aloud').waitFor()
    await p.evaluate(() =>
      Object.defineProperty(window, 'speechSynthesis', {
        value: {
          cancel() {},
          speak(u: SpeechSynthesisUtterance) {
            document.body.dataset.spoken = u.text
          },
        },
      }),
    )
    await button('Read reply aloud').click()
    assert.match(
      (await p.locator('body').getAttribute('data-spoken')) ?? '',
      /Place this simulated order/,
    )
    console.log('PASS simulated readback adapter')
    const first = await p.locator('.total b').innerText()
    assert.ok(Number(first.replace('₹', '')) <= 300)
    if (local) assert.equal(first, '₹120.25')
    await p.setViewportSize({ width: 375, height: 812 })
    await fit()
    {
      await send('make it two')
      await p
        .locator('.total b')
        .filter({ hasText: local ? '₹240.50' : '₹184.00' })
        .waitFor()
      await confirm.waitFor()
    }
    await fit()
    console.log('First and revised total', first, await p.locator('.total b').innerText())
    await confirm.click()
    const badge = p.locator('.tracking strong')
    await badge.waitFor()
    console.log(
      'PASS incognito context, 1280px and 375px, signup, preview, confirm',
      await badge.innerText(),
    )
    for (const stage of ['ACCEPTED', 'PREPARING', 'OUT FOR DELIVERY', 'DELIVERED']) {
      await badge.filter({ hasText: stage }).waitFor({ timeout: 30000 })
      console.log('PASS real-time SSE', stage)
    }
    await fit()
    await button('Sign out').click()
    await button('Create account').waitFor()
    console.log('PASS sign out')
    await button('Already registered? Sign in').click()
    await p.getByLabel('Email').fill(email)
    await p.getByLabel('Password').fill(password)
    await button('Sign in').click()
    await button('My usual').click()
    await confirm.waitFor()
    assert.equal(await p.locator('.total b').innerText(), local ? '₹240.50' : '₹184.00')
    await button('No thanks').click()
    await p.getByText(/Nothing placed/).waitFor()
    await button('Preferences').click()
    await p.getByLabel('Budget (₹)').fill('250')
    await button('Save changes').click()
    await p.getByText('₹250 budget').waitFor()
    await p.getByText('Your cart is empty').waitFor()
    await button('Sign out').click()
    console.log('PASS login, usual, decline, profile update and cart invalidation')
  } finally {
    await browser.close()
  }
}
main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(async () => {
    if (process.env.REGRESSION === '1') await pool().end()
  })
