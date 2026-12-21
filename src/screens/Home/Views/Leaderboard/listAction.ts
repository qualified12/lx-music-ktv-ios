import { createList, setTempList } from '@/core/list'
import { playList } from '@/core/player/player'
import { getListDetail, getListDetailAll } from '@/core/leaderboard'
import { LIST_IDS } from '@/config/constant'
import listState from '@/store/list/state'
import syncSourceList from '@/core/syncSourceList'
import { confirmDialog, toMD5, toast } from '@/utils/tools'
import { updateSetting } from '@/core/common'
import { hasFlac } from '@/core/ktv/enhanceUtils'


const getListId = (id: string) => `board__${id}`

export const handlePlay = async(id: string, list?: LX.Music.MusicInfoOnline[], index = 0) => {
  let isPlayingList = false
  // console.log(list)
  const listId = getListId(id)
  if (!list?.length) list = (await getListDetail(id, 1)).list
  if (list?.length) {
    await setTempList(listId, [...list])
    void playList(LIST_IDS.TEMP, index)
    isPlayingList = true
  }
  const fullList = await getListDetailAll(id)
  if (!fullList.length) return
  if (isPlayingList) {
    if (listState.tempListMeta.id == listId) {
      await setTempList(listId, [...fullList])
    }
  } else {
    await setTempList(listId, [...fullList])
    void playList(LIST_IDS.TEMP, index)
  }
}

export const handleCollect = async(id: string, name: string, source: LX.OnlineSource) => {
  const listId = getListId(id)
  const targetList = listState.userList.find(l => l.sourceListId == listId)
  if (targetList) {
    const confirm = await confirmDialog({
      message: global.i18n.t('duplicate_list_tip', { name: targetList.name }),
      cancelButtonText: global.i18n.t('list_import_part_button_cancel'),
      confirmButtonText: global.i18n.t('confirm_button_text'),
    })
    if (!confirm) return
    void syncSourceList(targetList)
    return
  }

  const list = await getListDetailAll(id)
  await createList({
    name,
    id: `${source}_${toMD5(listId)}`,
    list,
    source,
    sourceListId: listId,
  })
  toast(global.i18n.t('collect_success'))
}

export const handlePlayEnhanced = async(
  id: string,
  visibleList: LX.Music.MusicInfoOnline[],
  options?: { shuffle?: boolean, flacOnly?: boolean, index?: number },
) => {
  const shuffle = Boolean(options?.shuffle)
  const flacOnly = Boolean(options?.flacOnly)
  const isActionBarTrigger = options?.index == null

  if (!id) return
  if (!visibleList.length) {
    toast(flacOnly ? '当前页暂无支持 FLAC 无损的歌曲' : '当前榜单暂无歌曲')
    return
  }

  if (shuffle) {
    updateSetting({ 'player.togglePlayMethod': 'random' })
  }

  const startIndex = shuffle ? Math.floor(Math.random() * visibleList.length) : (options?.index ?? 0)
  const listId = getListId(id)
  await setTempList(listId, [...visibleList])
  void playList(LIST_IDS.TEMP, startIndex)

  if (isActionBarTrigger) {
    toast(shuffle ? '已开启随机播放（正在加载完整榜单…）' : '已开始播放当前榜单（正在加载全部分页…）')
  }

  try {
    const fullRaw = await getListDetailAll(id)
    if (!Array.isArray(fullRaw) || !fullRaw.length) return
    const targetFull = flacOnly ? fullRaw.filter(hasFlac) : fullRaw
    if (targetFull.length && listState.tempListMeta.id == listId) {
      await setTempList(listId, [...targetFull])
      if (isActionBarTrigger) {
        toast(`${shuffle ? '随机连播' : '播放全部'}就绪：已加载 ${targetFull.length} 首${flacOnly ? '无损' : ''}歌曲`)
      }
    }
  } catch (err: any) {
    if (isActionBarTrigger) {
      toast(`完整榜单加载提示：${err?.message || '已播放当前页歌曲'}`)
    }
  }
}
