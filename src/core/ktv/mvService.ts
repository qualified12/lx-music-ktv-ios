// @ts-expect-error js module without declarations
import { zzcSign } from '@/utils/musicSdk/tx/utils/crypto'
import type { KtvModalHost } from '@/core/ktv'
import { normText } from '@/core/ktv/enhanceUtils'

export type MvSourceId = 'kg' | 'tx' | 'wy' | 'bili'

export const MV_SOURCE_LABEL: Record<MvSourceId, string> = {
  kg: '酷狗',
  tx: 'QQ音乐',
  wy: '网易云',
  bili: 'B站',
}

export const MV_SOURCE_ORDER: ReadonlyArray<'all' | MvSourceId> = ['all', 'kg', 'tx', 'wy', 'bili']

export interface MvCandidate {
  key: string
  source: MvSourceId
  id: string
  name: string
  singer: string
  duration: number
  score: number
}

export interface MvStreamQuality {
  label: string
  url: string
  sizeText: string
  headers: Record<string, string>
}

export interface MvModalRequest {
  name: string
  singer: string
  keyword: string
}

const mvModalListeners = new Map<KtvModalHost, Set<(req: MvModalRequest) => void>>()

export const subscribeMvModal = (host: KtvModalHost, handler: (req: MvModalRequest) => void): () => void => {
  let set = mvModalListeners.get(host)
  if (!set) {
    set = new Set()
    mvModalListeners.set(host, set)
  }
  set.add(handler)
  return () => {
    set?.delete(handler)
  }
}

export const cleanMvSongName = (name?: string | null): string => {
  return String(name || '')
    .replace(/[(（][^）)]*(伴奏|live|纯音乐|翻唱|dj|remix|完整版)[^）)]*[）)]/gi, '')
    .trim() || String(name || '').trim()
}

export const openMvModal = (host: KtvModalHost, song?: { name?: string, singer?: string } | null): void => {
  const name = String(song?.name || '').trim()
  const singer = String(song?.singer || '').trim()
  const singerFirst = singer.split(/[、/,，&]/)[0]?.trim() || ''
  const keyword = [cleanMvSongName(name), singerFirst].filter(Boolean).join(' ')
  const req: MvModalRequest = { name, singer, keyword }

  const set = mvModalListeners.get(host)
  if (set && set.size > 0) {
    set.forEach(fn => fn(req))
    return
  }
  for (const handlers of mvModalListeners.values()) {
    if (handlers.size > 0) {
      handlers.forEach(fn => fn(req))
      return
    }
  }
}

const fmtSizeMB = (bytes?: number): string => {
  const n = Number(bytes || 0)
  if (!n || !Number.isFinite(n)) return ''
  return `${(n / 1048576).toFixed(1)} MB`
}

const fetchJsonWithTimeout = async(url: string, init: RequestInit = {}, timeoutMs = 9000): Promise<any> => {
  const controller = new AbortController()
  const timer = setTimeout(() => { controller.abort() }, timeoutMs)
  try {
    const resp = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        ...(init.headers as Record<string, string> | undefined),
      },
    })
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
    return await resp.json()
  } finally {
    clearTimeout(timer)
  }
}

const scoreMvCandidate = (item: Omit<MvCandidate, 'score'>, cleanName: string, singerFirst: string): number => {
  const title = normText(item.name)
  const artist = normText(item.singer)
  const targetName = normText(cleanName)
  const targetSinger = normText(singerFirst)
  let score = 0
  if (targetName && title === targetName) score += 80
  else if (targetName && title.includes(targetName)) score += 50
  if (targetSinger && artist.includes(targetSinger)) score += 35
  if (/翻唱|cover|reaction|翻跳|教学|混剪|剪辑|饭拍|伴奏/i.test(item.name)) score -= 25
  if (/official|官方|原版|4k/i.test(item.name)) score += 8
  if (item.source === 'kg') score += 12
  if (item.source === 'tx') score += 10
  if (item.source === 'wy') score += 6
  return score
}

const searchKgMvs = async(keyword: string): Promise<Array<Omit<MvCandidate, 'score'>>> => {
  const data = await fetchJsonWithTimeout(
    `https://mvsearch.kugou.com/mv_search?keyword=${encodeURIComponent(keyword)}&page=1&pagesize=6&platform=WebFilter`,
  )
  const lists: any[] = Array.isArray(data?.data?.lists) ? data.data.lists : []
  return lists.filter(x => x && x.MvHash).map(x => ({
    key: `kg:${String(x.MvHash)}`,
    source: 'kg' as const,
    id: String(x.MvHash),
    name: String(x.MvName || '').replace(/<[^>]+>/g, ''),
    singer: String(x.SingerName || '').replace(/<[^>]+>/g, ''),
    duration: Number(x.Duration || 0),
  }))
}

const searchTxMvs = async(keyword: string): Promise<Array<Omit<MvCandidate, 'score'>>> => {
  const payload = {
    comm: {
      _channelid: '0',
      _os_version: '6.2.9200-2',
      ct: '19',
      cv: '2151',
      guid: '1F70E520B2EAA7D25E11760783C53CA9',
      patch: '118',
      tmeAppID: 'qqmusic',
      tmeLoginType: 0,
      uin: '0',
    },
    'music.search.SearchCgiService': {
      module: 'music.search.SearchCgiService',
      method: 'DoSearchForQQMusicDesktop',
      param: { grp: 1, num_per_page: 8, page_num: 1, query: keyword, search_type: 0, remoteplace: 'txt.newclient.top' },
    },
  }
  const sign = await (zzcSign as (text: string) => Promise<string>)(JSON.stringify(payload))
  const data = await fetchJsonWithTimeout(`https://u.y.qq.com/cgi-bin/musics.fcg?sign=${sign}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'QQMusic 14090508(android 12)',
    },
    body: JSON.stringify(payload),
  })
  const songs: any[] = data?.['music.search.SearchCgiService']?.data?.body?.song?.list || []
  const seen = new Set<string>()
  const out: Array<Omit<MvCandidate, 'score'>> = []
  for (const s of songs) {
    const vid = s?.mv?.vid ? String(s.mv.vid) : ''
    if (!vid || seen.has(vid)) continue
    seen.add(vid)
    out.push({
      key: `tx:${vid}`,
      source: 'tx',
      id: vid,
      name: String(s.name || ''),
      singer: Array.isArray(s.singer) ? s.singer.map((a: any) => a.name).filter(Boolean).join('、') : '',
      duration: Number(s.interval || 0),
    })
    if (out.length >= 6) break
  }
  return out
}

const searchWyMvs = async(keyword: string): Promise<Array<Omit<MvCandidate, 'score'>>> => {
  const headers = {
    'Content-Type': 'application/x-www-form-urlencoded',
    Referer: 'https://music.163.com/',
    Cookie: 'os=pc',
  }
  const [mvRes, songRes] = await Promise.allSettled([
    fetchJsonWithTimeout('https://music.163.com/api/cloudsearch/pc', {
      method: 'POST',
      headers,
      body: `s=${encodeURIComponent(keyword)}&type=1004&limit=6&offset=0`,
    }),
    fetchJsonWithTimeout('https://music.163.com/api/cloudsearch/pc', {
      method: 'POST',
      headers,
      body: `s=${encodeURIComponent(keyword)}&type=1&limit=6&offset=0`,
    }),
  ])
  const seen = new Set<string>()
  const out: Array<Omit<MvCandidate, 'score'>> = []
  if (songRes.status === 'fulfilled') {
    const songs: any[] = songRes.value?.result?.songs || []
    for (const s of songs) {
      if (s?.mv > 0 && !seen.has(String(s.mv))) {
        seen.add(String(s.mv))
        out.push({
          key: `wy:${String(s.mv)}`,
          source: 'wy',
          id: String(s.mv),
          name: String(s.name || ''),
          singer: Array.isArray(s.ar) ? s.ar.map((a: any) => a.name).filter(Boolean).join('、') : '',
          duration: Math.round(Number(s.dt || 0) / 1000),
        })
      }
    }
  }
  if (mvRes.status === 'fulfilled') {
    const mvs: any[] = mvRes.value?.result?.mvs || []
    for (const m of mvs) {
      if (m?.id && !seen.has(String(m.id))) {
        seen.add(String(m.id))
        out.push({
          key: `wy:${String(m.id)}`,
          source: 'wy',
          id: String(m.id),
          name: String(m.name || ''),
          singer: String(m.artistName || ''),
          duration: Math.round(Number(m.duration || 0) / 1000),
        })
      }
    }
  }
  return out.slice(0, 6)
}

const searchBiliMvs = async(cleanName: string, singerFirst: string): Promise<Array<Omit<MvCandidate, 'score'>>> => {
  const kw = `${cleanName} ${singerFirst} MV`.trim()
  const data = await fetchJsonWithTimeout(
    `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(kw)}&page=1&page_size=5`,
    {
      headers: {
        Referer: 'https://www.bilibili.com/',
        Cookie: 'buvid3=infoc',
      },
    },
  )
  const list: any[] = data?.data?.result || []
  return list.filter(x => x && x.bvid).map(x => ({
    key: `bili:${String(x.bvid)}`,
    source: 'bili' as const,
    id: String(x.bvid),
    name: String(x.title || '').replace(/<[^>]+>/g, ''),
    singer: String(x.author || ''),
    duration: 0,
  }))
}

export const searchAllMvs = async(rawKeyword: string, singerHint?: string): Promise<MvCandidate[]> => {
  const q = rawKeyword.trim()
  if (!q) return []
  const cleanName = cleanMvSongName(q)
  const singerFirst = singerHint ? singerHint.split(/[、/,，&]/)[0]?.trim() || '' : ''
  const settled = await Promise.allSettled([
    searchKgMvs(q),
    searchTxMvs(q),
    searchWyMvs(q),
    searchBiliMvs(cleanName, singerFirst),
  ])
  const all: MvCandidate[] = []
  const seen = new Set<string>()
  for (const r of settled) {
    if (r.status === 'fulfilled') {
      for (const item of r.value) {
        if (!seen.has(item.key)) {
          seen.add(item.key)
          all.push({
            ...item,
            score: scoreMvCandidate(item, cleanName, singerFirst),
          })
        }
      }
    }
  }
  all.sort((a, b) => b.score - a.score)
  return all
}

export const resolveMvStreams = async(candidate: MvCandidate): Promise<MvStreamQuality[]> => {
  if (candidate.source === 'kg') {
    const data = await fetchJsonWithTimeout(
      `https://m.kugou.com/app/i/mv.php?cmd=100&hash=${encodeURIComponent(candidate.id)}&ismp3=1&ext=mp4`,
    )
    const mv = (data?.mvdata || {}) as Record<string, { downurl?: string, filesize?: number }>
    const order: Array<[string, string]> = [['rq', '超清 1080P'], ['sq', '高清 720P'], ['le', '流畅 480P']]
    const out: MvStreamQuality[] = []
    for (const [k, label] of order) {
      if (mv[k]?.downurl) {
        out.push({ label, url: mv[k].downurl!, sizeText: fmtSizeMB(mv[k].filesize), headers: {} })
      }
    }
    return out
  }

  if (candidate.source === 'tx') {
    const payload = {
      comm: { ct: 24, cv: 4747474 },
      getMvUrl: {
        module: 'gosrf.Stream.MvUrlProxy',
        method: 'GetMvUrls',
        param: { vids: [candidate.id], request_typet: 10001 },
      },
    }
    const sign = await (zzcSign as (text: string) => Promise<string>)(JSON.stringify(payload))
    const data = await fetchJsonWithTimeout(`https://u.y.qq.com/cgi-bin/musics.fcg?sign=${sign}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'QQMusic 14090508(android 12)',
      },
      body: JSON.stringify(payload),
    })
    const mp4s: any[] = (data?.getMvUrl?.data?.[candidate.id]?.mp4 || [])
      .filter((x: any) => Array.isArray(x.freeflow_url) && x.freeflow_url.length > 0)
      .sort((a: any, b: any) => Number(b.fileSize || 0) - Number(a.fileSize || 0))
    const ftMap: Record<number, string> = { 50: '蓝光', 40: '超清 1080P', 30: '高清 720P', 20: '标清 480P', 10: '流畅 360P' }
    return mp4s.map(x => ({
      label: ftMap[Number(x.filetype)] || `清晰度 ${String(x.filetype)}`,
      url: String(x.freeflow_url[0]),
      sizeText: fmtSizeMB(x.fileSize),
      headers: {},
    }))
  }

  if (candidate.source === 'wy') {
    const data = await fetchJsonWithTimeout(
      `https://music.163.com/api/mv/detail?id=${encodeURIComponent(candidate.id)}&type=mp4`,
      { headers: { Referer: 'https://music.163.com/' } },
    )
    const brs = (data?.data?.brs || {}) as Record<string, string>
    const keys = Object.keys(brs).map(Number).filter(n => !Number.isNaN(n)).sort((a, b) => b - a)
    return keys.filter(k => brs[String(k)]).map(k => ({
      label: k >= 1080 ? '超清 1080P' : k >= 720 ? '高清 720P' : k >= 480 ? '标清 480P' : `流畅 ${k}P`,
      url: brs[String(k)],
      sizeText: '',
      headers: {
        Referer: 'https://music.163.com/',
        'User-Agent': 'Mozilla/5.0',
      },
    }))
  }

  if (candidate.source === 'bili') {
    const view = await fetchJsonWithTimeout(
      `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(candidate.id)}`,
      { headers: { Referer: 'https://www.bilibili.com/' } },
    )
    const cid = view?.data?.cid
    if (!cid) return []
    const play = await fetchJsonWithTimeout(
      `https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(candidate.id)}&cid=${String(cid)}&qn=64&fnval=1&platform=html5&high_quality=1`,
      { headers: { Referer: 'https://www.bilibili.com/' } },
    )
    const durl = play?.data?.durl?.[0]
    if (!durl?.url) return []
    return [{
      label: '高清 MP4',
      url: String(durl.url),
      sizeText: fmtSizeMB(durl.size),
      headers: {
        Referer: 'https://www.bilibili.com/',
        'User-Agent': 'Mozilla/5.0',
      },
    }]
  }

  return []
}
