import { chromium, type Page } from 'playwright'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
async function signup(p: Page, url: string) {
  await p.goto(url)
  await p.getByLabel('Email').fill(randomUUID() + '@example.test')
  await p.getByLabel('Password').fill(randomUUID())
  await p.getByLabel('City').selectOption('Bengaluru')
  await p.getByLabel('Delivery address').fill('Fictional test address')
  await p.getByLabel('Allergens').fill('peanut')
  await p.getByRole('button', { name: 'Create account' }).click()
  await p.getByLabel('Message Genie').waitFor()
}
async function main() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const host = await browser.newPage()
    const friend = await browser.newPage({ viewport: { width: 375, height: 812 } })
    await signup(host, process.env.BROWSER_TARGET!)
    const input = host.getByLabel('Message Genie')
    await input.fill('Order Pani Puri')
    await input.press('Enter')
    const yes = host.getByRole('button', { name: 'Yes, confirm' })
    await yes.waitFor()
    const before = await host.locator('.total b').innerText()
    await host.getByText('Invite a friend').click()
    const link = await host.getByLabel('Group link').inputValue()
    assert.equal(new URL(link).origin, process.env.BROWSER_TARGET)
    await signup(friend, link)
    await friend.locator('aside section .idea').first().click()
    await friend.getByText(/Added to your friend/).waitFor()
    await host.getByText(/Cart updated/).waitFor()
    assert.notEqual(await host.locator('.total b').innerText(), before)
    assert.equal(await yes.count(), 0)
    await host.getByText('Review cart', { exact: true }).click()
    await yes.waitFor()
    await host.getByText('No thanks').click()
    await host.getByText(/Nothing placed/).waitFor()
    console.log(
      'PASS two independent browser sessions, shared invite, single guest addition, refreshed quote, host decline',
    )
  } finally {
    await browser.close()
  }
}
main().catch((e) => {
  console.error(e.name, e.message.split('Call log')[0].replace(/#group=\w+/g, '#redacted'))
  process.exitCode = 1
})
