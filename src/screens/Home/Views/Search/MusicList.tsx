import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import OnlineList, { type OnlineListType, type OnlineListProps } from '@/components/OnlineList'
import Text from '@/components/common/Text'
import { BorderWidths } from '@/theme'
import { useTheme } from '@/store/theme/hook'
import { createStyle, toast } from '@/utils/tools'
import { search } from '@/core/search/music'
import searchMusicState, { type Source } from '@/store/search/music/state'
import { setTempList } from '@/core/list'
import { playList } from '@/core/player/player'
import { updateSetting } from '@/core/common'
import { LIST_IDS } from '@/config/constant'
import { getData, saveData } from '@/plugins/storage'
import {
  computeFilteredSearchList,
  normText,
  type SearchFilterStats,
  type SmartSearchMode,
} from '@/core/ktv/enhanceUtils'

const PREFS_STORAGE_KEY = '@ktv_enhance_search_prefs_v1'

interface SearchEnhancePrefs {
  mode?: SmartSearchMode
  autoPlay?: boolean
}

export interface MusicListType {
  loadList: (text: string, source: Source) => void
}

const EMPTY_STATS: SearchFilterStats = {
  total: 0,
  songMatchCount: 0,
  singerMatchCount: 0,
  flacCount: 0,
  visibleCount: 0,
}

export default forwardRef<MusicListType, {}>((props, ref) => {
  const theme = useTheme()
  const listRef = useRef<OnlineListType>(null)
  const searchInfoRef = useRef<{ text: string, source: Source }>({ text: '', source: 'kw' })
  const isUnmountedRef = useRef(false)
  const rawListRef = useRef<LX.Music.MusicInfoOnline[]>([])
  const searchModeRef = useRef<SmartSearchMode>('all')
  const flacOnlyRef = useRef(false)
  const autoPlayRef = useRef(false)
  const autoPlayedKeysRef = useRef<Set<string>>(new Set())

  const [searchMode, setSearchMode] = useState<SmartSearchMode>('all')
  const [flacOnly, setFlacOnly] = useState(false)
  const [autoPlay, setAutoPlay] = useState(false)
  const [stats, setStats] = useState<SearchFilterStats>(EMPTY_STATS)

  const persistPrefs = useCallback((mode: SmartSearchMode, auto: boolean) => {
    void saveData(PREFS_STORAGE_KEY, { mode, autoPlay: auto })
  }, [])

  const playCurrentFiltered = useCallback(async({ shuffle = false, autoTriggered = false }: { shuffle?: boolean, autoTriggered?: boolean } = {}) => {
    const { text, source } = searchInfoRef.current
    const { list: filtered } = computeFilteredSearchList(
      rawListRef.current,
      text,
      searchModeRef.current,
      flacOnlyRef.current,
    )
    if (!filtered.length) {
      if (!autoTriggered) {
        toast(searchModeRef.current !== 'all' ? '当前筛选下没有匹配的歌曲，可点「全部」查看原始结果' : '当前暂无可播放的搜索结果')
      }
      return
    }

    if (shuffle) {
      updateSetting({ 'player.togglePlayMethod': 'random' })
    }

    const startIndex = shuffle ? Math.floor(Math.random() * filtered.length) : 0
    const listId = `search__${source}__${normText(text) || 'all'}`
    await setTempList(listId, [...filtered])
    void playList(LIST_IDS.TEMP, startIndex)

    const firstSong = filtered[startIndex]
    const songDesc = firstSong ? `${firstSong.name} - ${firstSong.singer}` : `${filtered.length} 首歌曲`
    if (shuffle) {
      toast(`已开启随机播放（共 ${filtered.length} 首）`)
    } else if (searchModeRef.current === 'song') {
      toast(`${autoTriggered ? '⚡直达播放' : '正在播放'}：${songDesc}`)
    } else if (searchModeRef.current === 'singer') {
      toast(`${autoTriggered ? '⚡已连播歌手' : '正在播放歌手'}「${text.trim()}」共 ${filtered.length} 首`)
    } else {
      toast(`已开始播放本页 ${filtered.length} 首歌曲`)
    }
  }, [])

  const applyFilterAndRender = useCallback((
    rawList: LX.Music.MusicInfoOnline[],
    text: string,
    source: Source,
    isAppend = false,
    triggerAutoPlay = false,
  ) => {
    const safeRaw = Array.isArray(rawList) ? rawList : []
    rawListRef.current = safeRaw
    const { list, stats: nextStats } = computeFilteredSearchList(
      safeRaw,
      text,
      searchModeRef.current,
      flacOnlyRef.current,
    )
    setStats(nextStats)
    listRef.current?.setList(list, isAppend, source == 'all')

    if (triggerAutoPlay && autoPlayRef.current && searchModeRef.current !== 'all' && text.trim() && list.length > 0) {
      const autoKey = `${source}__${searchModeRef.current}__${normText(text)}__1`
      if (!autoPlayedKeysRef.current.has(autoKey)) {
        autoPlayedKeysRef.current.add(autoKey)
        if (autoPlayedKeysRef.current.size > 30) autoPlayedKeysRef.current.clear()
        setTimeout(() => {
          if (!isUnmountedRef.current) {
            void playCurrentFiltered({ shuffle: false, autoTriggered: true })
          }
        }, 120)
      }
    }
  }, [playCurrentFiltered])

  useEffect(() => {
    isUnmountedRef.current = false
    void getData<SearchEnhancePrefs>(PREFS_STORAGE_KEY).then(prefs => {
      if (isUnmountedRef.current || !prefs) return
      if (prefs.mode === 'all' || prefs.mode === 'song' || prefs.mode === 'singer') {
        searchModeRef.current = prefs.mode
        setSearchMode(prefs.mode)
      }
      if (typeof prefs.autoPlay === 'boolean') {
        autoPlayRef.current = prefs.autoPlay
        setAutoPlay(prefs.autoPlay)
      }
      if (rawListRef.current.length > 0) {
        applyFilterAndRender(rawListRef.current, searchInfoRef.current.text, searchInfoRef.current.source, false, false)
      }
    }).catch(() => {})
    return () => {
      isUnmountedRef.current = true
    }
  }, [applyFilterAndRender])

  useImperativeHandle(ref, () => ({
    async loadList(text, source) {
      searchInfoRef.current.text = text
      searchInfoRef.current.source = source
      rawListRef.current = []
      setStats(EMPTY_STATS)
      listRef.current?.setList([], false, source == 'all')
      if (searchMusicState.searchText == text && searchMusicState.source == source && searchMusicState.listInfos[searchMusicState.source]!.list.length) {
        const cached = searchMusicState.listInfos[searchMusicState.source]!.list
        requestAnimationFrame(() => {
          if (isUnmountedRef.current) return
          applyFilterAndRender(cached, text, source, false, false)
        })
      } else {
        listRef.current?.setStatus('loading')
        const page = 1
        return search(text, page, source).then((list) => {
          if (isUnmountedRef.current) return
          requestAnimationFrame(() => {
            if (isUnmountedRef.current) return
            applyFilterAndRender(list, text, source, false, true)
            listRef.current?.setStatus(searchMusicState.listInfos[searchMusicState.source]!.maxPage <= page ? 'end' : 'idle')
          })
        }).catch(() => {
          if (isUnmountedRef.current) return
          listRef.current?.setStatus('error')
        })
      }
    },
  }), [applyFilterAndRender])

  const handleRefresh: OnlineListProps['onRefresh'] = () => {
    const page = 1
    listRef.current?.setStatus('refreshing')
    const { text, source } = searchInfoRef.current
    search(text, page, source).then((list) => {
      if (isUnmountedRef.current) return
      applyFilterAndRender(list, text, source, false, false)
      listRef.current?.setStatus(searchMusicState.listInfos[source]!.maxPage <= page ? 'end' : 'idle')
    }).catch(() => {
      if (isUnmountedRef.current) return
      listRef.current?.setStatus('error')
    })
  }

  const handleLoadMore: OnlineListProps['onLoadMore'] = () => {
    listRef.current?.setStatus('loading')
    const { text, source } = searchInfoRef.current
    const info = searchMusicState.listInfos[source]!
    const page = info?.list.length ? info.page + 1 : 1
    search(text, page, source).then((list) => {
      if (isUnmountedRef.current) return
      applyFilterAndRender(list, text, source, true, false)
      listRef.current?.setStatus(info.maxPage <= page ? 'end' : 'idle')
    }).catch(() => {
      if (isUnmountedRef.current) return
      listRef.current?.setStatus('error')
    })
  }

  const handleSelectMode = useCallback((mode: SmartSearchMode) => {
    searchModeRef.current = mode
    setSearchMode(mode)
    persistPrefs(mode, autoPlayRef.current)
    applyFilterAndRender(rawListRef.current, searchInfoRef.current.text, searchInfoRef.current.source, false, false)
    const labels: Record<SmartSearchMode, string> = {
      all: '综合搜索（全部歌曲）',
      song: '精准搜歌名（直达单曲）',
      singer: '精准搜歌手（直达歌手歌曲）',
    }
    toast(`已切换为：${labels[mode]}`)
  }, [applyFilterAndRender, persistPrefs])

  const handleToggleFlac = useCallback(() => {
    const next = !flacOnlyRef.current
    flacOnlyRef.current = next
    setFlacOnly(next)
    applyFilterAndRender(rawListRef.current, searchInfoRef.current.text, searchInfoRef.current.source, false, false)
    toast(next ? '已开启搜索无损 FLAC 筛选' : '已显示搜索全部结果')
  }, [applyFilterAndRender])

  const handleToggleAutoPlay = useCallback(() => {
    const next = !autoPlayRef.current
    autoPlayRef.current = next
    setAutoPlay(next)
    persistPrefs(searchModeRef.current, next)
    toast(next ? '已开启「搜完直播」：在歌名/歌手模式下搜索后将自动开播' : '已关闭「搜完直播」')
  }, [persistPrefs])

  const playMainLabel = searchMode === 'song'
    ? '▶ 直达播放第1首'
    : searchMode === 'singer'
      ? '▶ 播放该歌手全部'
      : '▶ 播放本页全部'

  const kwActive = Boolean(searchInfoRef.current.text.trim()) && stats.total > 0

  return (
    <View style={styles.container}>
      <View style={{ ...styles.actionBar, borderBottomColor: theme['c-border-background'] }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={styles.row}
        >
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => { handleSelectMode('all') }}
            style={{
              ...styles.btn,
              backgroundColor: searchMode === 'all' ? theme['c-primary-background-active'] : theme['c-button-background'],
            }}
          >
            <Text size={11.5} color={searchMode === 'all' ? theme['c-primary-font-active'] : theme['c-button-font']}>
              全部
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => { handleSelectMode('song') }}
            style={{
              ...styles.btn,
              backgroundColor: searchMode === 'song' ? theme['c-primary-background-active'] : theme['c-button-background'],
            }}
          >
            <Text size={11.5} color={searchMode === 'song' ? theme['c-primary-font-active'] : theme['c-button-font']}>
              {kwActive ? `🎯 精准歌名 (${stats.songMatchCount})` : '🎯 精准歌名'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => { handleSelectMode('singer') }}
            style={{
              ...styles.btn,
              backgroundColor: searchMode === 'singer' ? theme['c-primary-background-active'] : theme['c-button-background'],
            }}
          >
            <Text size={11.5} color={searchMode === 'singer' ? theme['c-primary-font-active'] : theme['c-button-font']}>
              {kwActive ? `🎤 精准歌手 (${stats.singerMatchCount})` : '🎤 精准歌手'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleToggleFlac}
            style={{
              ...styles.btn,
              backgroundColor: flacOnly ? theme['c-primary-background-active'] : theme['c-button-background'],
            }}
          >
            <Text size={11.5} color={flacOnly ? theme['c-primary-font-active'] : theme['c-button-font']}>
              {stats.total > 0 ? `🎵 只看无损 ${stats.flacCount}/${stats.total}` : '🎵 只看无损 FLAC'}
            </Text>
          </TouchableOpacity>
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={styles.row}
        >
          <TouchableOpacity
            activeOpacity={0.7}
            disabled={stats.visibleCount === 0}
            onPress={() => { void playCurrentFiltered({ shuffle: false }) }}
            style={{
              ...styles.btn,
              backgroundColor: theme['c-primary-background-active'],
              opacity: stats.visibleCount === 0 ? 0.45 : 1,
            }}
          >
            <Text size={11.5} color={theme['c-primary-font-active']}>
              {playMainLabel}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            disabled={stats.visibleCount === 0}
            onPress={() => { void playCurrentFiltered({ shuffle: true }) }}
            style={{
              ...styles.btn,
              backgroundColor: theme['c-button-background'],
              opacity: stats.visibleCount === 0 ? 0.45 : 1,
            }}
          >
            <Text size={11.5} color={theme['c-button-font']}>
              🔀 随机播放
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleToggleAutoPlay}
            style={{
              ...styles.btn,
              backgroundColor: autoPlay ? theme['c-primary-background-active'] : theme['c-button-background'],
            }}
          >
            <Text size={11.5} color={autoPlay ? theme['c-primary-font-active'] : theme['c-button-font']}>
              ⚡ 搜完直播
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      <View style={styles.listWrap}>
        <OnlineList
          ref={listRef}
          onRefresh={handleRefresh}
          onLoadMore={handleLoadMore}
          checkHomePagerIdle
        />
      </View>
    </View>
  )
})

const styles = createStyle({
  container: {
    flex: 1,
  },
  actionBar: {
    flexGrow: 0,
    flexShrink: 0,
    paddingVertical: 4,
    borderBottomWidth: BorderWidths.normal,
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 6,
  },
  btn: {
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 12,
  },
  listWrap: {
    flex: 1,
  },
})
