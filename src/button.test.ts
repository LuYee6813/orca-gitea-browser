import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { placeButton } from './button'

for (const [button, shown] of [[undefined, 'gitea-right'], ['left', 'gitea-left'], ['hidden', undefined]] as const)
  test(`shows the button where the setting says: ${button ?? 'default'}`, async () => {
    const host = mockHost({ settings: button ? { button } : {}, results: { 'statusBar.update': { ok: true } } })
    const worker = await mountWorker({ default: (orca) => orca.commands.register('open', () => placeButton(orca)) }, { host })
    await worker.command('open')
    assert.deepEqual(host.refusals, [])
    const calls = host.callsOf('statusBar.update') as { id: string; visible: boolean }[]
    assert.equal(calls.length, 2)
    assert.equal(calls.find(({ visible }) => visible)?.id, shown)
  })
