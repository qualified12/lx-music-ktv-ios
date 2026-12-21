export type SmartSearchMode = 'all' | 'song' | 'singer'

export interface SearchFilterStats {
  total: number
  songMatchCount: number
  singerMatchCount: number
  flacCount: number
  visibleCount: number
}

export const hasFlac = (song?: LX.Music.MusicInfo | null): boolean => {
  if (!song || song.source === 'local') return false
  const meta = song.meta as LX.Music.MusicInfoOnline['meta'] | undefined
  if (!meta) return false
  const q = meta._qualitys as Record<string, any> | undefined
  if (q && (q.flac || q.flac24bit)) return true
  if (Array.isArray(meta.qualitys)) {
    return meta.qualitys.some(item => item && (item.type === 'flac' || item.type === 'flac24bit'))
  }
  return false
}

export const shortSourceName = (name: string, maxLen = 7): string => {
  const s = String(name || '未选音源').trim()
  return s.length > maxLen ? s.slice(0, maxLen) + '…' : s
}

export const normText = (str?: string | null): string => {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[\s()（）[\]【】《》<>·\-_—:：'"'“”`~!@#$%^&*+=|\\/?,.。，、；;]+/g, '')
}

export const hasAltVersionTag = (name?: string | null): boolean => {
  return /(?:^|[\s(（【[])(dj|伴奏|铃声|翻唱|cover|live|remix|纯音乐|伴唱|片段)/i.test(String(name || ''))
}

export const matchBySong = (song: LX.Music.MusicInfoOnline, keyword: string): number => {
  const kwNorm = normText(keyword)
  if (!kwNorm) return 0
  const titleNorm = normText(song?.name)
  if (!titleNorm) return 0
  if (titleNorm === kwNorm) return 3
  if (titleNorm.startsWith(kwNorm)) return 2
  if (titleNorm.includes(kwNorm)) return 1
  const tokens = String(keyword || '').toLowerCase().trim().split(/\s+/).map(normText).filter(Boolean)
  if (tokens.length > 1 && tokens.every(tk => titleNorm.includes(tk))) return 1
  return 0
}

export const matchBySinger = (song: LX.Music.MusicInfoOnline, keyword: string): number => {
  const kwNorm = normText(keyword)
  if (!kwNorm) return 0
  const singerRaw = String(song?.singer || '')
  if (!singerRaw) return 0
  const parts = singerRaw.split(/[、/&＆,;，+×]+/).map(normText).filter(Boolean)
  if (parts.length === 0) return 0
  if (parts.length === 1 && parts[0] === kwNorm) return 3
  if (parts.some(p => p === kwNorm)) return 2
  if (parts.some(p => p.includes(kwNorm))) return 1
  const fullNorm = normText(singerRaw)
  if (fullNorm.includes(kwNorm)) return 1
  return 0
}

export const computeFilteredSearchList = (
  rawList: LX.Music.MusicInfoOnline[],
  keyword: string,
  mode: SmartSearchMode,
  flacOnly: boolean,
): { list: LX.Music.MusicInfoOnline[], stats: SearchFilterStats } => {
  const base = Array.isArray(rawList) ? rawList : []
  const kw = String(keyword || '').trim()
  const kwHasAlt = hasAltVersionTag(kw)

  let songMatchCount = 0
  let singerMatchCount = 0
  let flacCount = 0
  for (const item of base) {
    if (hasFlac(item)) flacCount++
    if (kw) {
      if (matchBySong(item, kw) > 0) songMatchCount++
      if (matchBySinger(item, kw) > 0) singerMatchCount++
    }
  }

  let result = base.map((item, idx) => ({ item, idx }))
  if (kw && mode === 'song') {
    result = result
      .map(entry => ({
        ...entry,
        tier: matchBySong(entry.item, kw),
        altPenalty: !kwHasAlt && hasAltVersionTag(entry.item?.name) ? 1 : 0,
        flacScore: hasFlac(entry.item) ? 1 : 0,
      }))
      .filter(entry => entry.tier > 0)
      .sort((a, b) => {
        if (b.tier !== a.tier) return b.tier - a.tier
        if (a.altPenalty !== b.altPenalty) return a.altPenalty - b.altPenalty
        if (b.flacScore !== a.flacScore) return b.flacScore - a.flacScore
        return a.idx - b.idx
      })
  } else if (kw && mode === 'singer') {
    result = result
      .map(entry => ({
        ...entry,
        tier: matchBySinger(entry.item, kw),
        flacScore: hasFlac(entry.item) ? 1 : 0,
      }))
      .filter(entry => entry.tier > 0)
      .sort((a, b) => {
        if (b.tier !== a.tier) return b.tier - a.tier
        if (b.flacScore !== a.flacScore) return b.flacScore - a.flacScore
        return a.idx - b.idx
      })
  }

  let list = result.map(e => e.item)
  if (flacOnly) {
    list = list.filter(hasFlac)
  }

  return {
    list,
    stats: {
      total: base.length,
      songMatchCount,
      singerMatchCount,
      flacCount,
      visibleCount: list.length,
    },
  }
}
