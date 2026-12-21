import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, ScrollView, TextInput, TouchableOpacity, View } from 'react-native'
import Dialog, { type DialogType } from '@/components/common/Dialog'
import Text from '@/components/common/Text'
import Button from '@/components/common/Button'
import { useTheme } from '@/store/theme/hook'
import { createStyle, toast } from '@/utils/tools'
import playerState from '@/store/player/state'
import { pause } from '@/core/player/player'
import type { KtvModalHost } from '@/core/ktv'
import { openMvPlayerNative } from '@/utils/nativeModules/ktv'
import {
  MV_SOURCE_LABEL,
  MV_SOURCE_ORDER,
  resolveMvStreams,
  searchAllMvs,
  subscribeMvModal,
  type MvCandidate,
  type MvSourceId,
  type MvStreamQuality,
} from '@/core/ktv/mvService'

interface Props {
  host: KtvModalHost
}

export default ({ host }: Props) => {
  const theme = useTheme()
  const dialogRef = useRef<DialogType>(null)
  const seqRef = useRef(0)

  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [candidates, setCandidates] = useState<MvCandidate[]>([])
  const [activeSource, setActiveSource] = useState<'all' | MvSourceId>('all')
  const [selected, setSelected] = useState<MvCandidate | null>(null)
  const [streams, setStreams] = useState<MvStreamQuality[]>([])

  const resolveCandidate = useCallback(async(item: MvCandidate, mySeq: number) => {
    setSelected(item)
    setStreams([])
    setResolving(true)
    setErrorMsg('')
    try {
      const list = await resolveMvStreams(item)
      if (seqRef.current !== mySeq) return
      setStreams(list)
      if (!list.length) {
        setErrorMsg(`该 ${MV_SOURCE_LABEL[item.source]} MV 暂无直链，请切换其他来源`)
      }
    } catch (err: any) {
      if (seqRef.current !== mySeq) return
      setErrorMsg(`解析失败：${err?.message || '请切换其他来源重试'}`)
    } finally {
      if (seqRef.current === mySeq) setResolving(false)
    }
  }, [])

  const runSearch = useCallback(async(qRaw: string, singerHint?: string) => {
    const q = qRaw.trim()
    if (!q) {
      setCandidates([])
      setSelected(null)
      setStreams([])
      setErrorMsg('请输入歌名或歌手搜索 MV')
      return
    }
    const mySeq = ++seqRef.current
    setLoading(true)
    setResolving(false)
    setErrorMsg('')
    setCandidates([])
    setSelected(null)
    setStreams([])
    setActiveSource('all')
    try {
      const results = await searchAllMvs(q, singerHint)
      if (seqRef.current !== mySeq) return
      setCandidates(results)
      if (!results.length) {
        setErrorMsg('未找到相关 MV，请尝试简化关键词')
        return
      }
      await resolveCandidate(results[0], mySeq)
    } catch (err: any) {
      if (seqRef.current !== mySeq) return
      setErrorMsg(`搜索失败：${err?.message || '请检查网络后重试'}`)
    } finally {
      if (seqRef.current === mySeq) setLoading(false)
    }
  }, [resolveCandidate])

  useEffect(() => {
    return subscribeMvModal(host, req => {
      setKeyword(req.keyword)
      dialogRef.current?.setVisible(true)
      if (req.keyword) {
        void runSearch(req.keyword, req.singer)
      } else {
        setCandidates([])
        setSelected(null)
        setStreams([])
        setErrorMsg('请输入歌名或歌手搜索 MV（支持酷狗 / QQ音乐 / 网易云 / B站）')
      }
    })
  }, [host, runSearch])

  const counts = useMemo(() => {
    const c: Record<'all' | MvSourceId, number> = { all: candidates.length, kg: 0, tx: 0, wy: 0, bili: 0 }
    for (const item of candidates) c[item.source] += 1
    return c
  }, [candidates])

  const visibleCandidates = useMemo(() => {
    if (activeSource === 'all') return candidates
    return candidates.filter(c => c.source === activeSource)
  }, [candidates, activeSource])

  const handlePlayStream = useCallback(async(stream: MvStreamQuality) => {
    if (!stream?.url) return
    try {
      if (playerState.isPlay) {
        await pause()
      }
      const title = selected ? `${selected.name}${selected.singer ? ' - ' + selected.singer : ''}` : '观看 MV'
      await openMvPlayerNative(stream.url, title, stream.headers)
    } catch (err: any) {
      toast(err?.message || '启动 MV 播放器失败')
    }
  }, [selected])

  const handleSelectCandidate = useCallback((item: MvCandidate) => {
    const mySeq = ++seqRef.current
    void resolveCandidate(item, mySeq)
  }, [resolveCandidate])

  return (
    <Dialog ref={dialogRef} bgHide title="观看 MV（酷狗 / QQ / 网易云 / B站）">
      <View style={styles.body}>
        <View style={styles.searchRow}>
          <TextInput
            value={keyword}
            onChangeText={setKeyword}
            placeholder="输入歌名 / 歌手搜 MV"
            placeholderTextColor={theme['c-500']}
            returnKeyType="search"
            onSubmitEditing={() => { void runSearch(keyword) }}
            style={{
              ...styles.input,
              color: theme['c-font'],
              borderColor: theme['c-border-background'],
            }}
          />
          <Button
            onPress={() => { void runSearch(keyword) }}
            style={{ ...styles.searchBtn, backgroundColor: theme['c-primary-background-active'] }}
          >
            <Text size={12} color={theme['c-primary-font-active']}>搜 MV</Text>
          </Button>
        </View>

        <View style={styles.tabsWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={styles.tabsRow}>
            {MV_SOURCE_ORDER.map(src => {
              const active = activeSource === src
              const label = src === 'all' ? '全部' : MV_SOURCE_LABEL[src]
              return (
                <TouchableOpacity
                  key={src}
                  activeOpacity={0.7}
                  onPress={() => { setActiveSource(src) }}
                  style={{
                    ...styles.tabChip,
                    backgroundColor: active ? theme['c-primary-background-active'] : theme['c-button-background'],
                  }}
                >
                  <Text size={11} color={active ? theme['c-primary-font-active'] : theme['c-button-font']}>
                    {`${label} (${counts[src]})`}
                  </Text>
                </TouchableOpacity>
              )
            })}
          </ScrollView>
        </View>

        {(resolving || streams.length > 0) ? (
          <View style={{ ...styles.qualityBox, borderColor: theme['c-border-background'] }}>
            <Text size={12} color={theme['c-font']} numberOfLines={1}>
              {selected ? `当前选择：${selected.name}（${MV_SOURCE_LABEL[selected.source]}）` : '选择清晰度播放'}
            </Text>
            {resolving ? (
              <View style={styles.inlineLoading}>
                <ActivityIndicator size="small" color={theme['c-primary']} />
                <Text size={11.5} color={theme['c-500']}>正在解析直链地址…</Text>
              </View>
            ) : (
              <View style={styles.qualityRow}>
                {streams.map((st, idx) => (
                  <TouchableOpacity
                    key={`${st.label}_${idx}`}
                    activeOpacity={0.75}
                    onPress={() => { void handlePlayStream(st) }}
                    style={{
                      ...styles.qualityBtn,
                      backgroundColor: idx === 0 ? theme['c-primary-background-active'] : theme['c-button-background'],
                    }}
                  >
                    <Text size={11.5} color={idx === 0 ? theme['c-primary-font-active'] : theme['c-button-font']}>
                      {`▶ ${st.label}${st.sizeText ? ' (' + st.sizeText + ')' : ''}`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={theme['c-primary']} />
            <Text size={12} color={theme['c-500']} style={styles.statusText}>
              正在聚合搜索四大平台 MV…
            </Text>
          </View>
        ) : errorMsg && !streams.length ? (
          <Text size={12} color={theme['c-500']} style={styles.errorText}>
            {errorMsg}
          </Text>
        ) : null}

        <ScrollView style={styles.listScroll} showsVerticalScrollIndicator={true} keyboardShouldPersistTaps="always">
          {visibleCandidates.map(item => {
            const isSel = selected?.key === item.key
            return (
              <TouchableOpacity
                key={item.key}
                activeOpacity={0.7}
                onPress={() => { handleSelectCandidate(item) }}
                style={{
                  ...styles.item,
                  backgroundColor: isSel ? theme['c-primary-background-active'] : 'transparent',
                }}
              >
                <View style={styles.itemMain}>
                  <Text
                    size={13}
                    numberOfLines={2}
                    color={isSel ? theme['c-primary-font-active'] : theme['c-font']}
                  >
                    {item.name}
                  </Text>
                  <Text size={11} color={isSel ? theme['c-primary-font-active'] : theme['c-500']}>
                    {`[${MV_SOURCE_LABEL[item.source]}] ${item.singer || '未知歌手'}`}
                  </Text>
                </View>
                <Text size={12} color={isSel ? theme['c-primary-font-active'] : theme['c-500']}>
                  {isSel ? '已选' : '选择'}
                </Text>
              </TouchableOpacity>
            )
          })}
        </ScrollView>
      </View>
    </Dialog>
  )
}

const styles = createStyle({
  body: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    minWidth: 290,
    maxWidth: 380,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 36,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  searchBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabsWrap: {
    marginTop: 8,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tabChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  qualityBox: {
    marginTop: 8,
    padding: 8,
    borderWidth: 1,
    borderRadius: 8,
    gap: 6,
  },
  inlineLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  qualityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  qualityBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  centerBox: {
    paddingVertical: 16,
    alignItems: 'center',
    gap: 6,
  },
  statusText: {
    textAlign: 'center',
  },
  errorText: {
    paddingVertical: 8,
    textAlign: 'center',
  },
  listScroll: {
    marginTop: 8,
    maxHeight: 240,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 9,
    borderRadius: 6,
    marginBottom: 4,
    gap: 8,
  },
  itemMain: {
    flex: 1,
    gap: 2,
  },
})
