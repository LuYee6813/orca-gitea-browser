// Which side of the status bar has the button. Orca fixes an item's side in the manifest, so there is one for
// each side and the other is hidden.
import type { OrcaWorkerApi } from 'orca/worker'

const SIDES = ['right', 'left'] as const

export async function placeButton(orca: OrcaWorkerApi): Promise<void> {
  const { button = 'right' } = (await orca.settings.get()) as { button?: string }
  await Promise.all(SIDES.map((side) => orca.host.call('statusBar.update', { id: `gitea-${side}`, visible: side === button })))
}

export function followButtonSetting(orca: OrcaWorkerApi): void {
  const place = () => void placeButton(orca).catch((cause: unknown) => orca.log(`status bar: ${cause instanceof Error ? cause.message : 'failed'}`))
  orca.settings.onDidChange(place)
  place()
}
