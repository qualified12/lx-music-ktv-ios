// Pure TypeScript QR Code encoder (Byte mode, Error Correction Level M, Versions 1–4).
// Supports UTF-8 strings up to 62 bytes (more than enough for LAN URLs like http://192.168.123.234:23335).

interface QrVersionSpec {
  version: number
  size: number
  dataCodewords: number
  ecCodewordsPerBlock: number
  numBlocks: number
  alignmentCenters: number[]
}

const VERSION_SPECS: QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 16, ecCodewordsPerBlock: 10, numBlocks: 1, alignmentCenters: [] },
  { version: 2, size: 25, dataCodewords: 28, ecCodewordsPerBlock: 16, numBlocks: 1, alignmentCenters: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, ecCodewordsPerBlock: 26, numBlocks: 1, alignmentCenters: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, ecCodewordsPerBlock: 18, numBlocks: 2, alignmentCenters: [6, 26] },
]

// GF(256) with primitive polynomial 0x11d (285)
const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)

;(() => {
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255]
  }
})()

const gfMul = (a: number, b: number): number => {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

const rsGeneratorPoly = (degree: number): number[] => {
  let poly = [1]
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0)
    const factor = GF_EXP[i]
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], factor)
    }
    poly = next
  }
  return poly
}

const rsEncode = (data: number[], ecLen: number): number[] => {
  const gen = rsGeneratorPoly(ecLen)
  const buf = new Array<number>(data.length + ecLen).fill(0)
  for (let i = 0; i < data.length; i++) buf[i] = data[i]
  for (let i = 0; i < data.length; i++) {
    const coef = buf[i]
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        buf[i + j] ^= gfMul(gen[j], coef)
      }
    }
  }
  return buf.slice(data.length)
}

const encodeUtf8Bytes = (text: string): number[] => {
  const bytes: number[] = []
  for (let i = 0; i < text.length; i++) {
    let code = text.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = ((code - 0xd800) << 10) + (next - 0xdc00) + 0x10000
        i++
      }
    }
    if (code < 0x80) {
      bytes.push(code)
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    } else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      )
    }
  }
  return bytes
}

const pushBits = (bits: number[], value: number, length: number): void => {
  for (let i = length - 1; i >= 0; i--) {
    bits.push((value >>> i) & 1)
  }
}

const computeFormatBits = (mask: number): number => {
  // Error correction level M = 00
  const data = (0b00 << 3) | mask
  let rem = data << 10
  const gen = 0b10100110111
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) {
      rem ^= gen << (i - 10)
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010
}

const buildCodewords = (bytes: number[], spec: QrVersionSpec): number[] => {
  const bits: number[] = []
  pushBits(bits, 0b0100, 4) // Byte mode
  pushBits(bits, bytes.length, 8) // Byte count (versions 1–9 use 8 bits)
  for (const b of bytes) pushBits(bits, b, 8)

  const totalDataBits = spec.dataCodewords * 8
  const terminatorLen = Math.min(4, totalDataBits - bits.length)
  pushBits(bits, 0, terminatorLen)
  while (bits.length % 8 !== 0) bits.push(0)

  const dataCw: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j]
    dataCw.push(byte)
  }

  let padToggle = true
  while (dataCw.length < spec.dataCodewords) {
    dataCw.push(padToggle ? 0xec : 0x11)
    padToggle = !padToggle
  }

  const blockDataLen = spec.dataCodewords / spec.numBlocks
  const dataBlocks: number[][] = []
  const ecBlocks: number[][] = []
  for (let b = 0; b < spec.numBlocks; b++) {
    const slice = dataCw.slice(b * blockDataLen, (b + 1) * blockDataLen)
    dataBlocks.push(slice)
    ecBlocks.push(rsEncode(slice, spec.ecCodewordsPerBlock))
  }

  const interleaved: number[] = []
  for (let i = 0; i < blockDataLen; i++) {
    for (let b = 0; b < spec.numBlocks; b++) interleaved.push(dataBlocks[b][i])
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i++) {
    for (let b = 0; b < spec.numBlocks; b++) interleaved.push(ecBlocks[b][i])
  }
  return interleaved
}

const createBaseMatrix = (spec: QrVersionSpec): { modules: boolean[][], isFunc: boolean[][] } => {
  const n = spec.size
  const modules: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false))
  const isFunc: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false))

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return
    modules[r][c] = dark
    isFunc[r][c] = true
  }

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inPattern = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
        const dark =
          inPattern &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4))
        setFunc(top + dr, left + dc, dark)
      }
    }
  }

  drawFinder(0, 0)
  drawFinder(0, n - 7)
  drawFinder(n - 7, 0)

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setFunc(6, i, i % 2 === 0)
    setFunc(i, 6, i % 2 === 0)
  }

  // Alignment patterns
  const centers = spec.alignmentCenters
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const cr = centers[i]
      const cc = centers[j]
      if (isFunc[cr][cc]) continue
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc))
          setFunc(cr + dr, cc + dc, dist === 2 || dist === 0)
        }
      }
    }
  }

  // Dark module
  setFunc(n - 8, 8, true)

  // Reserve format info cells
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      if (!isFunc[8][i]) setFunc(8, i, false)
      if (!isFunc[i][8]) setFunc(i, 8, false)
    }
  }
  for (let i = 0; i < 8; i++) {
    if (!isFunc[8][n - 1 - i]) setFunc(8, n - 1 - i, false)
  }
  for (let i = 0; i < 7; i++) {
    if (!isFunc[n - 1 - i][8]) setFunc(n - 1 - i, 8, false)
  }

  return { modules, isFunc }
}

const drawFormatInfo = (modules: boolean[][], mask: number): void => {
  const n = modules.length
  const bits = computeFormatBits(mask)
  const bit = (pos: number): boolean => ((bits >>> pos) & 1) !== 0

  // Copy 1 (top-left around finder pattern, MSB=14 at [8][0] to LSB=0 at [0][8])
  for (let i = 0; i <= 5; i++) modules[8][i] = bit(14 - i)
  modules[8][7] = bit(8)
  modules[8][8] = bit(7)
  modules[7][8] = bit(6)
  for (let i = 0; i <= 5; i++) modules[i][8] = bit(i)

  // Copy 2 (bottom-left vertical bits 14..8, dark module at [n-8][8], top-right horizontal bits 7..0)
  for (let i = 0; i <= 6; i++) modules[n - 1 - i][8] = bit(14 - i)
  modules[n - 8][8] = true
  for (let i = 0; i <= 7; i++) modules[8][n - 8 + i] = bit(7 - i)
}

const maskCondition = (mask: number, r: number, c: number): boolean => {
  switch (mask) {
    case 0: return (r + c) % 2 === 0
    case 1: return r % 2 === 0
    case 2: return c % 3 === 0
    case 3: return (r + c) % 3 === 0
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  }
}

const computePenalty = (m: boolean[][]): number => {
  const n = m.length
  let penalty = 0

  // Rule 1: adjacent modules in row/col
  for (let r = 0; r < n; r++) {
    let run = 1
    for (let c = 1; c < n; c++) {
      if (m[r][c] === m[r][c - 1]) {
        run++
      } else {
        if (run >= 5) penalty += 3 + (run - 5)
        run = 1
      }
    }
    if (run >= 5) penalty += 3 + (run - 5)
  }
  for (let c = 0; c < n; c++) {
    let run = 1
    for (let r = 1; r < n; r++) {
      if (m[r][c] === m[r - 1][c]) {
        run++
      } else {
        if (run >= 5) penalty += 3 + (run - 5)
        run = 1
      }
    }
    if (run >= 5) penalty += 3 + (run - 5)
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = m[r][c]
      if (m[r][c + 1] === v && m[r + 1][c] === v && m[r + 1][c + 1] === v) {
        penalty += 3
      }
    }
  }

  // Rule 4: dark ratio
  let dark = 0
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (m[r][c]) dark++
  }
  const pct = (dark * 100) / (n * n)
  penalty += Math.floor(Math.abs(pct - 50) / 5) * 10
  return penalty
}

export const generateQrMatrix = (text: string): boolean[][] => {
  const bytes = encodeUtf8Bytes(text)
  const spec = VERSION_SPECS.find(v => bytes.length + 2 <= v.dataCodewords)
  if (!spec) {
    throw new Error(`QR payload too long (${bytes.length} bytes, max 62 bytes)`)
  }

  const codewords = buildCodewords(bytes, spec)
  const dataBits: number[] = []
  for (const cw of codewords) pushBits(dataBits, cw, 8)

  const { modules: baseModules, isFunc } = createBaseMatrix(spec)
  const n = spec.size

  // Place data bits in zig-zag order
  let bitIdx = 0
  let upward = true
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col-- // Skip vertical timing pattern
    for (let i = 0; i < n; i++) {
      const row = upward ? n - 1 - i : i
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc
        if (!isFunc[row][c]) {
          baseModules[row][c] = bitIdx < dataBits.length ? dataBits[bitIdx] === 1 : false
          bitIdx++
        }
      }
    }
    upward = !upward
  }

  let bestMatrix: boolean[][] = baseModules
  let bestPenalty = Infinity

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseModules.map((row, r) =>
      row.map((val, c) => (!isFunc[r][c] && maskCondition(mask, r, c) ? !val : val))
    )
    drawFormatInfo(candidate, mask)
    const p = computePenalty(candidate)
    if (p < bestPenalty) {
      bestPenalty = p
      bestMatrix = candidate
    }
  }

  return bestMatrix
}
