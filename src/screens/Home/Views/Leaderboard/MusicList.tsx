import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import OnlineList, { type OnlineListType, type OnlineListProps } from '@/components/OnlineList'
import Text from '@/components/common/Text'
import { BorderWidths } from '@/theme'
import { useTheme } from '@/store/theme/hook'
import { createStyle, toast } from '@/utils/tools'
import { clearListDetail, getListDetail, setListDetail, setListDetailInfo } from '@/core/leaderboard'
import boardState from '@/store/leaderboard/state'
import { hasFlac } from '@/core/ktv/enhanceUtils'
import { handleCollect, handlePlayEnhanced } from './listAction'

export interface MusicListType {
  loadList: (source: LX.OnlineSource, listId: string) => void
}

export default forwardRef<MusicListType, {}>((props, ref) => {
  const theme = useTheme()
  const listRef = useRef<OnlineListType>(null)
  const isUnmountedRef = useRef(false)
  const loadRequestIdRef = useRef(0)
  const currentListIdRef = useRef('')
  const rawListRef = useRef<LX.Music.MusicInfoOnline[]>([])
  const displayedListRef = useRef<LX.Music.MusicInfoOnline[]>([])
  const flacOnlyRef = useRef(false)

  const [flacOnly, setFlacOnly] = useState(false)
  const [totalCount, setTotalCount] = useState(0)
  const [flacCount, setFlacCount] = useState(0)
  const [hasBoard, setHasBoard] = useState(false)

  const syncDisplayedList = useCallback((rawList: LX.Music.MusicInfoOnline[], append = false) => {
    const safeRaw = Array.isArray(rawList) ? rawList : []
    rawListRef.current = safeRaw
    const fCount = safeRaw.filter(hasFlac).length
    const displayed = flacOnlyRef.current ? safeRaw.filter(hasFlac) : safeRaw
    displayedListRef.current = displayed
    setTotalCount(safeRaw.length)
    setFlacCount(fCount)
    listRef.current?.setList(displayed, append)
  }, [])

  const applyListResult = useCallback((requestId: number, listId: string, page: number, result: typeof boardState.listDetailInfo, append = false) => {
    if (isUnmountedRef.current) return
    if (requestId != loadRequestIdRef.current) return
    if (listId != currentListIdRef.current) return
    setHasBoard(Boolean(listId))
    requestAnimationFrame(() => {
      syncDisplayedList(result.list, append)
      listRef.current?.setStatus(boardState.listDetailInfo.maxPage <= page ? 'end' : 'idle')
    })
  }, [syncDisplayedList])

  const handleLoadFirstPage = useCallback(async(id: string, requestId: number) => {
    const page = 1
    setListDetailInfo(id)

    let listDetail = await getListDetail(id, page)
    let result = setListDetail(listDetail, id, page)
    if (!result.list.length) {
      clearListDetail()
      setListDetailInfo(id)
      listDetail = await getListDetail(id, page, true)
      result = setListDetail(listDetail, id, page)
    }

    applyListResult(requestId, id, page, result)
  }, [applyListResult])

  useImperativeHandle(ref, () => ({
    async loadList(source, id) {
      const requestId = ++loadRequestIdRef.current
      currentListIdRef.current = id
      setHasBoard(Boolean(id))
      const listDetailInfo = boardState.listDetailInfo
      rawListRef.current = []
      displayedListRef.current = []
      setTotalCount(0)
      setFlacCount(0)
      listRef.current?.setList([])
      if (listDetailInfo.id == id && listDetailInfo.source == source && listDetailInfo.list.length) {
        applyListResult(requestId, id, listDetailInfo.page, listDetailInfo)
      } else {
        listRef.current?.setStatus('loading')
        return handleLoadFirstPage(id, requestId).catch(() => {
          if (boardState.listDetailInfo.list.length) clearListDetail()
          if (requestId != loadRequestIdRef.current) return
          listRef.current?.setStatus('error')
        })
      }
    },
  }), [applyListResult, handleLoadFirstPage])

  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])

  const handlePlayList: OnlineListProps['onPlayList'] = (index) => {
    const listDetailInfo = boardState.listDetailInfo
    void handlePlayEnhanced(listDetailInfo.id, displayedListRef.current, {
      index,
      flacOnly: flacOnlyRef.current,
      shuffle: false,
    })
  }

  const handleRefresh: OnlineListProps['onRefresh'] = () => {
    const requestId = ++loadRequestIdRef.current
    currentListIdRef.current = boardState.listDetailInfo.id
    const page = 1
    listRef.current?.setStatus('refreshing')
    getListDetail(boardState.listDetailInfo.id, page, true).then((listDetail) => {
      const result = setListDetail(listDetail, boardState.listDetailInfo.id, page)
      applyListResult(requestId, boardState.listDetailInfo.id, page, result)
    }).catch(() => {
      if (boardState.listDetailInfo.list.length && page == 1) clearListDetail()
      if (requestId != loadRequestIdRef.current) return
      listRef.current?.setStatus('error')
    })
  }

  const handleLoadMore: OnlineListProps['onLoadMore'] = () => {
    const requestId = loadRequestIdRef.current
    const listId = boardState.listDetailInfo.id
    listRef.current?.setStatus('loading')
    const page = boardState.listDetailInfo.list.length ? boardState.listDetailInfo.page + 1 : 1
    getListDetail(listId, page).then((listDetail) => {
      const result = setListDetail(listDetail, listId, page)
      applyListResult(requestId, listId, page, result, true)
    }).catch(() => {
      if (boardState.listDetailInfo.list.length && page == 1) clearListDetail()
      if (requestId != loadRequestIdRef.current || listId != currentListIdRef.current) return
      listRef.current?.setStatus('error')
    })
  }

  const handlePlayAll = useCallback(() => {
    void handlePlayEnhanced(boardState.listDetailInfo.id, displayedListRef.current, {
      shuffle: false,
      flacOnly: flacOnlyRef.current,
    })
  }, [])

  const handleShufflePlay = useCallback(() => {
    void handlePlayEnhanced(boardState.listDetailInfo.id, displayedListRef.current, {
      shuffle: true,
      flacOnly: flacOnlyRef.current,
    })
  }, [])

  const handleCollectBoard = useCallback(() => {
    const id = boardState.listDetailInfo.id
    const source = boardState.listDetailInfo.source
    if (!id || !source) return
    const boards = boardState.boards[source]?.list
    const hit = Array.isArray(boards) ? boards.find(b => b.id == id) : null
    const boardName = hit?.name || id
    void handleCollect(id, boardName, source)
  }, [])

  const handleToggleFlac = useCallback(() => {
    const next = !flacOnlyRef.current
    flacOnlyRef.current = next
    setFlacOnly(next)
    syncDisplayedList(rawListRef.current, false)
    toast(next ? '已开启排行榜无损 FLAC 筛选' : '已显示排行榜全部歌曲')
  }, [syncDisplayedList])

  const visibleCount = flacOnly ? flacCount : totalCount

  return (
    <View style={styles.container}>
      <View style={{ ...styles.actionBar, borderBottomColor: theme['c-border-background'] }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={styles.actionBarContent}
        >
          <TouchableOpacity
            activeOpacity={0.7}
            disabled={visibleCount === 0}
            onPress={handlePlayAll}
            style={{
              ...styles.btn,
              backgroundColor: theme['c-primary-background-active'],
              opacity: visibleCount === 0 ? 0.45 : 1,
            }}
          >
            <Text size={12} color={theme['c-primary-font-active']}>▶ 播放全部</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            disabled={visibleCount === 0}
            onPress={handleShufflePlay}
            style={{
              ...styles.btn,
              backgroundColor: theme['c-button-background'],
              opacity: visibleCount === 0 ? 0.45 : 1,
            }}
          >
            <Text size={12} color={theme['c-button-font']}>🔀 随机播放</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            disabled={!hasBoard}
            onPress={handleCollectBoard}
            style={{
              ...styles.btn,
              backgroundColor: theme['c-button-background'],
              opacity: !hasBoard ? 0.45 : 1,
            }}
          >
            <Text size={12} color={theme['c-button-font']}>⭐ 收藏榜单</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleToggleFlac}
            style={{
              ...styles.btn,
              backgroundColor: flacOnly ? theme['c-primary-background-active'] : theme['c-button-background'],
            }}
          >
            <Text size={12} color={flacOnly ? theme['c-primary-font-active'] : theme['c-button-font']}>
              {totalCount > 0 ? `🎵 只看无损 ${flacCount}/${totalCount}` : '🎵 只看无损 FLAC'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
      <View style={styles.listWrap}>
        <OnlineList
          ref={listRef}
          onPlayList={handlePlayList}
          onRefresh={handleRefresh}
          onLoadMore={handleLoadMore}
          checkHomePagerIdle
          rowType="medium"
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
    borderBottomWidth: BorderWidths.normal,
  },
  actionBarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  btn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 13,
  },
  listWrap: {
    flex: 1,
  },
})
