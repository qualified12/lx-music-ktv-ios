import playerState from '@/store/player/state'
import { playNext, togglePlay } from '@/core/player/player'
import { addTempPlayList, removeTempPlayList } from '@/core/player/tempPlayList'
import { setCurrentTime } from '@/plugins/player'
import musicSdk from '@/utils/musicSdk'
import { deduplicationList, toNewMusicInfo } from '@/utils'
import {
  getKtvServerInfo,
  isVocalRemovalEnabledNative,
  onKtvApiRequest,
  resolveKtvApiRequest,
  setVocalRemovalNative,
  startKtvServer,
  stopKtvServer,
  type KtvApiRequestEvent,
  type KtvServerInfo,
} from '@/utils/nativeModules/ktv'
import { toast } from '@/utils/tools'

export interface KtvUiState {
  serverRunning: boolean
  serverIp: string
  serverPort: number
  serverUrl: string
  vocalRemoval: boolean
  searchingAccompaniment: boolean
}

export type KtvModalHost = 'home' | 'playDetail'

const state: KtvUiState = {
  serverRunning: false,
  serverIp: '127.0.0.1',
  serverPort: 23335,
  serverUrl: 'http://127.0.0.1:23335',
  vocalRemoval: false,
  searchingAccompaniment: false,
}

const listeners = new Set<(s: KtvUiState) => void>()
const modalListeners = new Map<KtvModalHost, Set<() => void>>()
const searchCache = new Map<string, LX.Music.MusicInfoOnline>()
const MAX_CACHE_SIZE = 500
const SEARCH_SOURCES: LX.OnlineSource[] = ['kw', 'wy', 'tx', 'kg', 'mg']

let bridgeInitialized = false

const emitState = () => {
  const snapshot = { ...state }
  listeners.forEach(fn => {
    try { fn(snapshot) } catch {}
  })
}

const applyServerInfo = (info: KtvServerInfo) => {
  state.serverRunning = info.running
  state.serverIp = info.ip
  state.serverPort = info.port
  state.serverUrl = info.url
  emitState()
}

export const getKtvState = (): KtvUiState => ({ ...state })

export const subscribeKtvState = (listener: (s: KtvUiState) => void): () => void => {
  listeners.add(listener)
  listener({ ...state })
  return () => {
    listeners.delete(listener)
  }
}

export const subscribeKtvModal = (host: KtvModalHost, handler: () => void): () => void => {
  let set = modalListeners.get(host)
  if (!set) {
    set = new Set()
    modalListeners.set(host, set)
  }
  set.add(handler)
  return () => {
    set?.delete(handler)
  }
}

export const openKtvModal = (host: KtvModalHost): void => {
  const set = modalListeners.get(host)
  if (set && set.size > 0) {
    set.forEach(fn => fn())
    return
  }
  // Fallback to any registered modal host
  for (const handlers of modalListeners.values()) {
    if (handlers.size > 0) {
      handlers.forEach(fn => fn())
      return
    }
  }
}

export const ensureKtvServerStarted = async(port = 23335): Promise<KtvServerInfo> => {
  const info = await startKtvServer(port)
  applyServerInfo(info)
  return info
}

export const shutdownKtvServer = async(): Promise<KtvServerInfo> => {
  const info = await stopKtvServer()
  applyServerInfo(info)
  return info
}

export const refreshKtvServerInfo = async(): Promise<KtvServerInfo> => {
  const info = await getKtvServerInfo()
  applyServerInfo(info)
  return info
}

export const toggleVocalRemoval = async(target?: boolean): Promise<boolean> => {
  const next = typeof target === 'boolean' ? target : !state.vocalRemoval
  try {
    const enabled = await setVocalRemovalNative(next)
    state.vocalRemoval = enabled
    emitState()
    toast(enabled ? '已开启实时伴唱（消人声）' : '已切回原唱')
    return enabled
  } catch (err: any) {
    toast(err?.message || '切换伴唱失败')
    throw err
  }
}

const cacheMusicItem = (item: LX.Music.MusicInfoOnline) => {
  if (searchCache.size >= MAX_CACHE_SIZE) {
    const firstKey = searchCache.keys().next().value
    if (firstKey !== undefined) searchCache.delete(firstKey)
  }
  searchCache.set(String(item.id), item)
}

const formatPublicSong = (m: LX.Music.MusicInfo | LX.Download.ListItem) => {
  const inner = 'progress' in m ? m.metadata.musicInfo : m
  return {
    id: String(inner.id),
    name: inner.name,
    singer: inner.singer,
    source: inner.source,
    interval: 'interval' in inner ? inner.interval : null,
  }
}

const rawSearchBySource = async(keyword: string, source: LX.OnlineSource, limit = 20): Promise<LX.Music.MusicInfoOnline[]> => {
  const sdk = (musicSdk as unknown as Record<string, any>)[source]
  if (!sdk?.musicSearch?.search) return []
  try {
    const res = await sdk.musicSearch.search(keyword, 1, limit)
    const rawList: any[] = Array.isArray(res?.list) ? res.list : []
    const normalized: LX.Music.MusicInfoOnline[] = []
    for (const raw of rawList) {
      if (!raw) continue
      try {
        const item = (raw.meta && raw.id ? raw : toNewMusicInfo(raw)) as LX.Music.MusicInfoOnline
        if (item && item.id) {
          normalized.push(item)
        }
      } catch {}
    }
    const deduped = deduplicationList(normalized)
    for (const item of deduped) {
      cacheMusicItem(item)
    }
    return deduped
  } catch {
    return []
  }
}

const performKtvSearch = async(keyword: string, sourceId: string): Promise<LX.Music.MusicInfoOnline[]> => {
  const q = keyword.trim()
  if (!q) return []
  if (sourceId !== 'all' && SEARCH_SOURCES.includes(sourceId as LX.OnlineSource)) {
    return rawSearchBySource(q, sourceId as LX.OnlineSource, 25)
  }
  const results = await Promise.all(SEARCH_SOURCES.map(src => rawSearchBySource(q, src, 8)))
  const merged: LX.Music.MusicInfoOnline[] = []
  const maxLen = Math.max(0, ...results.map(r => r.length))
  for (let i = 0; i < maxLen; i++) {
    for (const list of results) {
      if (i < list.length) merged.push(list[i])
    }
  }
  return deduplicationList(merged)
}

export const searchAndPlayAccompaniment = async(): Promise<{ ok: boolean, name?: string, singer?: string, source?: string, error?: string }> => {
  const raw = playerState.playMusicInfo.musicInfo
  if (!raw) {
    toast('当前没有正在播放的歌曲')
    return { ok: false, error: '当前没有正在播放的歌曲' }
  }
  if (state.searchingAccompaniment) {
    return { ok: false, error: '正在搜索伴奏中，请稍候' }
  }

  const info = 'progress' in raw ? raw.metadata.musicInfo : raw
  const cleanName = info.name.replace(/[(（][^）)]*(伴奏|live|纯音乐|翻唱)[^）)]*[）)]/gi, '').trim() || info.name
  const singerFirst = info.singer.split(/[、/,，&]/)[0]?.trim() || ''
  const query = `${cleanName} 伴奏`.trim()

  state.searchingAccompaniment = true
  emitState()

  try {
    const candidates = await performKtvSearch(query, 'all')
    const lowerName = cleanName.toLowerCase()
    const lowerSinger = singerFirst.toLowerCase()

    let best: LX.Music.MusicInfoOnline | null = null
    let bestScore = -1

    for (const c of candidates) {
      const title = (c.name || '').toLowerCase()
      const artist = (c.singer || '').toLowerCase()
      let score = 0
      if (/伴奏|instrumental|karaoke|ktv|消音|纯音乐/i.test(c.name)) score += 100
      if (lowerName && title.includes(lowerName)) score += 50
      if (lowerSinger && artist.includes(lowerSinger)) score += 30
      if (/live|演唱会|翻唱/i.test(c.name) && !/伴奏/i.test(c.name)) score -= 25
      if (c.source === 'kw') score += 8
      if (score > bestScore) {
        bestScore = score
        best = c
      }
    }

    if (!best || bestScore < 60) {
      toast('未找到官方伴奏，可点击“伴唱”开启实时消人声')
      return { ok: false, error: '未找到官方伴奏，可点击“伴唱”开启实时消人声' }
    }

    // Play backing track immediately and keep real-time vocal removal off so backing sounds natural
    if (state.vocalRemoval) {
      try {
        const disabled = await setVocalRemovalNative(false)
        state.vocalRemoval = disabled
        emitState()
      } catch {}
    }

    const wasIdle = !playerState.playMusicInfo.musicInfo
    addTempPlayList([{ listId: null, musicInfo: best, isTop: true }])
    if (!wasIdle) await playNext()
    toast(`已切换伴奏：${best.name}`)
    return { ok: true, name: best.name, singer: best.singer, source: best.source }
  } catch (err: any) {
    const msg = err?.message || '搜索伴奏失败'
    toast(msg)
    return { ok: false, error: msg }
  } finally {
    state.searchingAccompaniment = false
    emitState()
  }
}

const parseQuery = (qs: string): Record<string, string> => {
  const out: Record<string, string> = {}
  if (!qs) return out
  for (const part of qs.split('&')) {
    if (!part) continue
    const idx = part.indexOf('=')
    if (idx < 0) {
      out[decodeURIComponent(part)] = ''
    } else {
      const k = decodeURIComponent(part.slice(0, idx).replace(/\+/g, ' '))
      const v = decodeURIComponent(part.slice(idx + 1).replace(/\+/g, ' '))
      out[k] = v
    }
  }
  return out
}

const parseJsonBody = (raw: string): Record<string, any> => {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

const handleApiRequest = async(event: KtvApiRequestEvent) => {
  const reply = (statusCode: number, data: Record<string, any>) => {
    resolveKtvApiRequest(event.reqId, statusCode, JSON.stringify(data))
  }

  try {
    const query = parseQuery(event.queryString)
    const body = parseJsonBody(event.body)

    switch (event.path) {
      case '/api/status': {
        const curRaw = playerState.playMusicInfo.musicInfo
        reply(200, {
          ok: true,
          isPlay: playerState.isPlay,
          statusText: playerState.statusText,
          vocalRemoval: state.vocalRemoval,
          current: curRaw ? formatPublicSong(curRaw) : null,
          progress: { ...playerState.progress },
          queue: playerState.tempPlayList.map(item => formatPublicSong(item.musicInfo)),
        })
        return
      }

      case '/api/search': {
        const q = (query.q || '').trim()
        const source = query.source || 'all'
        if (!q) {
          reply(400, { ok: false, error: '请输入搜索关键词' })
          return
        }
        const list = await performKtvSearch(q, source)
        reply(200, { ok: true, list: list.map(formatPublicSong) })
        return
      }

      case '/api/queue': {
        const id = String(body.id || '')
        const isTop = Boolean(body.isTop)
        const song = searchCache.get(id)
        if (!song) {
          reply(404, { ok: false, error: '歌曲缓存已失效，请重新搜索' })
          return
        }
        addTempPlayList([{ listId: null, musicInfo: song, isTop }])
        reply(200, { ok: true, name: song.name })
        return
      }

      case '/api/play': {
        const id = String(body.id || '')
        const song = searchCache.get(id)
        if (!song) {
          reply(404, { ok: false, error: '歌曲缓存已失效，请重新搜索' })
          return
        }
        const wasIdle = !playerState.playMusicInfo.musicInfo
        addTempPlayList([{ listId: null, musicInfo: song, isTop: true }])
        if (!wasIdle) await playNext()
        reply(200, { ok: true, name: song.name })
        return
      }

      case '/api/queue/remove': {
        const idx = Number(body.index)
        if (!Number.isInteger(idx) || idx < 0 || idx >= playerState.tempPlayList.length) {
          reply(400, { ok: false, error: '索引无效' })
          return
        }
        removeTempPlayList(idx)
        reply(200, { ok: true })
        return
      }

      case '/api/queue/top': {
        const idx = Number(body.index)
        if (!Number.isInteger(idx) || idx <= 0 || idx >= playerState.tempPlayList.length) {
          reply(400, { ok: false, error: '索引无效' })
          return
        }
        const target = playerState.tempPlayList[idx]
        removeTempPlayList(idx)
        addTempPlayList([{ listId: target.listId, musicInfo: target.musicInfo, isTop: true }])
        reply(200, { ok: true })
        return
      }

      case '/api/control': {
        const action = String(body.action || '')
        if (action === 'toggle') {
          togglePlay()
          reply(200, { ok: true })
          return
        }
        if (action === 'next') {
          await playNext()
          reply(200, { ok: true })
          return
        }
        if (action === 'replay') {
          await setCurrentTime(0)
          if (!playerState.isPlay) togglePlay()
          reply(200, { ok: true })
          return
        }
        reply(400, { ok: false, error: '未知控制指令' })
        return
      }

      case '/api/vocal': {
        const enabled = await toggleVocalRemoval(typeof body.enabled === 'boolean' ? body.enabled : undefined)
        reply(200, { ok: true, enabled })
        return
      }

      case '/api/accompaniment': {
        const res = await searchAndPlayAccompaniment()
        reply(res.ok ? 200 : 404, res)
        return
      }

      default:
        reply(404, { ok: false, error: 'API Not Found' })
    }
  } catch (err: any) {
    reply(500, { ok: false, error: err?.message || 'Internal Error' })
  }
}

export const initKtvServerBridge = (): void => {
  if (bridgeInitialized) return
  bridgeInitialized = true
  onKtvApiRequest(event => {
    void handleApiRequest(event)
  })
  void isVocalRemovalEnabledNative().then(enabled => {
    state.vocalRemoval = enabled
    emitState()
  }).catch(() => {})
  void refreshKtvServerInfo().catch(() => {})
}
