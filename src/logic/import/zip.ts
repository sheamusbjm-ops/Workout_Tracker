// Just enough of the ZIP format to stream one file out of a large archive without loading it all into memory.

export interface ZipEntry {
  name: string
  /** 0 = stored, 8 = deflate */
  method: number
  compressedSize: number
  size: number
  offset: number
}

const EOCD = 0x06054b50, EOCD64_LOCATOR = 0x07064b50, EOCD64 = 0x06064b50, CENTRAL = 0x02014b50, LOCAL = 0x04034b50
const FULL32 = 0xffffffff
const bad = () => new Error('This zip file is damaged or incomplete. Try exporting it again.')

async function view(file: Blob, from: number, length: number): Promise<DataView> {
  if (from < 0 || from + length > file.size) throw bad()
  return new DataView(await file.slice(from, from + length).arrayBuffer())
}
const u64 = (v: DataView, at: number) => Number(v.getBigUint64(at, true))

export async function isZip(file: Blob): Promise<boolean> {
  return file.size >= 4 && (await view(file, 0, 4)).getUint32(0, true) === LOCAL
}

export async function listZip(file: Blob): Promise<ZipEntry[]> {
  const tailSize = Math.min(file.size, 22 + 0xffff)
  const tailAt = file.size - tailSize
  const tail = await view(file, tailAt, tailSize)
  let e = tailSize - 22
  while (e >= 0 && tail.getUint32(e, true) !== EOCD) e--
  if (e < 0) throw bad()
  let count = tail.getUint16(e + 10, true)
  let size = tail.getUint32(e + 12, true)
  let at = tail.getUint32(e + 16, true)
  if (count === 0xffff || size === FULL32 || at === FULL32) {
    const loc = await view(file, tailAt + e - 20, 20)
    if (loc.getUint32(0, true) !== EOCD64_LOCATOR) throw bad()
    const end = await view(file, u64(loc, 8), 56)
    if (end.getUint32(0, true) !== EOCD64) throw bad()
    count = u64(end, 32); size = u64(end, 40); at = u64(end, 48)
  }
  const dir = await view(file, at, size)
  const out: ZipEntry[] = []
  let p = 0
  for (let i = 0; i < count; i++) {
    if (p + 46 > size || dir.getUint32(p, true) !== CENTRAL) throw bad()
    const nameLen = dir.getUint16(p + 28, true), extraLen = dir.getUint16(p + 30, true), commentLen = dir.getUint16(p + 32, true)
    const entry: ZipEntry = {
      name: new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLen)),
      method: dir.getUint16(p + 10, true),
      compressedSize: dir.getUint32(p + 20, true), size: dir.getUint32(p + 24, true), offset: dir.getUint32(p + 42, true),
    }
    // ZIP64 extra field: holds only the values that didn't fit, in this order
    for (let x = p + 46 + nameLen, end = x + extraLen; x + 4 <= end; x += 4 + dir.getUint16(x + 2, true)) {
      if (dir.getUint16(x, true) !== 1) continue
      let q = x + 4
      if (entry.size === FULL32) { entry.size = u64(dir, q); q += 8 }
      if (entry.compressedSize === FULL32) { entry.compressedSize = u64(dir, q); q += 8 }
      if (entry.offset === FULL32) entry.offset = u64(dir, q)
    }
    out.push(entry)
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}

/** The entry's compressed bytes; pipe through `inflate` to read it. */
export async function zipEntryBlob(file: Blob, e: ZipEntry): Promise<Blob> {
  const h = await view(file, e.offset, 30)
  if (h.getUint32(0, true) !== LOCAL) throw bad()
  const start = e.offset + 30 + h.getUint16(26, true) + h.getUint16(28, true)
  if (start + e.compressedSize > file.size) throw bad()
  return file.slice(start, start + e.compressedSize)
}
