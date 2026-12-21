import { BUILTIN_USER_API_SOURCES } from './builtinSources'
import { addUserApi, getUserApiList } from '@/utils/data'
import { importUserApi, removeUserApi, setUserApiList } from '@/core/userApi'
import { getData, saveData } from '@/plugins/storage'
import { updateSetting } from '@/core/common'
import { toast } from '@/utils/tools'

const SEEDED_STORAGE_KEY = '@ktv_builtin_sources_seeded_v1'
const LAST_AUTO_UPDATE_KEY = '@ktv_last_auto_source_update_v1'
const AUTO_UPDATE_INTERVAL_MS = 24 * 60 * 60 * 1000

const SOURCE_MIRRORS = [
  'https://gh-proxy.org/https://raw.githubusercontent.com/pdone/lx-music-source/',
  'https://gh-proxy.org/raw.githubusercontent.com/pdone/lx-music-source/',
  'https://raw.githubusercontent.com/pdone/lx-music-source/',
]

const KNOWN_SLUGS = [
  'fish',
  'qingliang',
  'helloworld',
  'juhe',
  'yuningxi',
  'feichangdao',
  'suyin',
  'xinghai',
  'xinglan',
  'jiexiang',
  'changqing',
  'huanyin',
  'qdy',
  'flower',
  'grass',
  'hyw',
  'huibq',
]

const UNSAFE_PATTERNS = /\b(child_process|execSync|spawnSync)\b/

const parseScriptName = (script: string): string => {
  const header = /^\/\*[\S\s]+?\*\//.exec(script)
  if (!header) return ''
  const match = /^\s?\*\s?@name\s+(.+)$/m.exec(header[0])
  return match ? match[1].trim() : ''
}

const fetchTextWithTimeout = async(url: string, timeoutMs = 12000): Promise<string> => {
  const controller = new AbortController()
  const timer = setTimeout(() => {
    controller.abort()
  }, timeoutMs)
  try {
    const resp = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'text/plain, application/json, */*',
      },
    })
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
    return await resp.text()
  } finally {
    clearTimeout(timer)
  }
}

const fetchFromMirrors = async(relativePath: string, timeoutMs = 12000): Promise<string> => {
  let lastErr: Error | null = null
  for (const base of SOURCE_MIRRORS) {
    try {
      return await fetchTextWithTimeout(base + relativePath, timeoutMs)
    } catch (err: any) {
      lastErr = err instanceof Error ? err : new Error(String(err))
    }
  }
  throw lastErr ?? new Error('All mirrors failed')
}

export const seedBuiltinSourcesIfNeeded = async(setting: LX.AppSetting): Promise<void> => {
  try {
    const seeded = await getData<boolean>(SEEDED_STORAGE_KEY)
    let existing = await getUserApiList()

    if (!seeded || existing.length === 0) {
      const existingNames = new Set(existing.map(a => a.name.trim()))
      for (const item of BUILTIN_USER_API_SOURCES) {
        const parsedName = parseScriptName(item.script)
        const truncatedName = parsedName.length > 24 ? parsedName.substring(0, 24) + '...' : parsedName
        if (
          (parsedName && existingNames.has(parsedName)) ||
          (truncatedName && existingNames.has(truncatedName)) ||
          existingNames.has(item.nameHint)
        ) {
          continue
        }
        try {
          const info = await addUserApi(item.script)
          existingNames.add(info.name.trim())
        } catch (err) {
          console.log('[KTV] Failed to seed builtin source:', item.slug, err)
        }
      }
      await saveData(SEEDED_STORAGE_KEY, true)
      existing = await getUserApiList()
      setUserApiList(existing)
    }

    const currentId = setting['common.apiSource']
    const hasValidCurrent = !!currentId && existing.some(api => api.id === currentId)
    if (!hasValidCurrent && existing.length > 0) {
      const preferred =
        existing.find(api => /fish/i.test(api.name)) ??
        existing.find(api => /豆包/.test(api.name)) ??
        existing[0]
      setting['common.apiSource'] = preferred.id
      updateSetting({ 'common.apiSource': preferred.id })
    }
  } catch (err) {
    console.log('[KTV] seedBuiltinSourcesIfNeeded error:', err)
  }
}

const extractHealthySlugs = (rawJson: string): string[] => {
  try {
    const data = JSON.parse(rawJson) as Record<string, any>
    const slugs = new Set<string>()
    const inspectEntry = (key: string, val: any) => {
      if (!val || typeof val !== 'object') return
      const statusText = String(val.status ?? val.state ?? val.health ?? '')
      if (/可用|ok|healthy|pass|true/i.test(statusText) || val.available === true || val.ok === true) {
        if (/^[a-z0-9_-]+$/i.test(key)) slugs.add(key)
      }
    }
    if (Array.isArray(data)) {
      for (const item of data) {
        if (item && typeof item === 'object' && typeof item.slug === 'string') {
          inspectEntry(item.slug, item)
        }
      }
    } else if (data && typeof data === 'object') {
      const bucket = (data.sources && typeof data.sources === 'object') ? data.sources : data
      for (const [k, v] of Object.entries(bucket)) {
        inspectEntry(k, v)
      }
    }
    if (slugs.size > 0) {
      for (const s of KNOWN_SLUGS.slice(0, 8)) slugs.add(s)
      return Array.from(slugs)
    }
  } catch {
    // Fall through to known slugs
  }
  return [...KNOWN_SLUGS]
}

export const updateOnlineSources = async(options?: { silent?: boolean }): Promise<{ updated: number, total: number, failed: number }> => {
  const silent = Boolean(options?.silent)
  let slugs = [...KNOWN_SLUGS]
  try {
    const healthRaw = await fetchFromMirrors('main/health-state.json', 8000)
    slugs = extractHealthySlugs(healthRaw)
  } catch {
    // Fallback to known curated list when health-state.json is unavailable
  }

  let updated = 0
  let failed = 0
  const currentList = await getUserApiList()
  const nameToIds = new Map<string, string[]>()
  for (const api of currentList) {
    const key = api.name.trim()
    const arr = nameToIds.get(key) ?? []
    arr.push(api.id)
    nameToIds.set(key, arr)
  }

  for (const slug of slugs) {
    try {
      const script = (await fetchFromMirrors(`main/lx/${slug}/latest.js`, 12000)).replace(/^\uFEFF/, '')
      if (!/^\/\*[\S\s]+?\*\//.test(script)) {
        failed++
        continue
      }
      if (UNSAFE_PATTERNS.test(script)) {
        failed++
        continue
      }
      const parsedName = parseScriptName(script)
      const normalizedName = parsedName.length > 24 ? parsedName.substring(0, 24) + '...' : parsedName
      const oldIds = normalizedName ? (nameToIds.get(normalizedName) ?? []) : []
      if (oldIds.length > 0) {
        await removeUserApi([...oldIds])
        nameToIds.delete(normalizedName)
      }
      await importUserApi(script)
      updated++
    } catch {
      failed++
    }
  }

  if (updated > 0) {
    toast(silent ? `已自动更新 ${updated} 个可用音源` : `已更新 ${updated} 个可用音源（失败 ${failed} 个）`, 'long')
  } else if (!silent) {
    toast('在线更新未获取到可用音源，请检查网络后重试', 'long')
  }

  return { updated, total: slugs.length, failed }
}

export const autoUpdateSourcesIfStale = async(): Promise<void> => {
  try {
    const lastTs = await getData<number>(LAST_AUTO_UPDATE_KEY)
    const now = Date.now()
    if (typeof lastTs === 'number' && now - lastTs < AUTO_UPDATE_INTERVAL_MS) return
    await saveData(LAST_AUTO_UPDATE_KEY, now)
    await updateOnlineSources({ silent: true })
  } catch (err) {
    console.log('[KTV] autoUpdateSourcesIfStale error:', err)
  }
}
