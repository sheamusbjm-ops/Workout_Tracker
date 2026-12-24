import { isNativeApp } from './platform'

/** Save a file: share sheet on phones that support sharing files (iOS "Save to Files"), else a download. */
export async function saveFile(name: string, mime: string, content: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (isNativeApp()) return saveFileNative(name, content)
  const blob = new Blob([content], { type: mime })
  const file = new File([blob], name, { type: mime })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      return 'shared'
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}

/**
 * Store app: downloads don't exist inside the app, so write the file to the app's
 * cache and open the iOS share sheet (Save to Files, AirDrop, Mail...).
 */
async function saveFileNative(name: string, content: string): Promise<'shared' | 'cancelled'> {
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ])
  const { uri } = await Filesystem.writeFile({ path: name, data: content, directory: Directory.Cache, encoding: Encoding.UTF8 })
  try {
    await Share.share({ title: name, files: [uri] })
    return 'shared'
  } catch (e) {
    // The plugin rejects with "Share canceled" when the sheet is dismissed.
    if (/cancel/i.test((e as Error).message ?? '')) return 'cancelled'
    throw e
  }
}

export function readFileText(file: File): Promise<string> {
  return file.text()
}
