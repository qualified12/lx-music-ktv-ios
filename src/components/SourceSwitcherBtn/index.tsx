import { memo, useCallback, useMemo, useRef, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import Dialog, { type DialogType } from '@/components/common/Dialog'
import Text from '@/components/common/Text'
import Button from '@/components/common/Button'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useStatus, useUserApiList } from '@/store/userApi'
import { setApiSource } from '@/core/apiSource'
import { updateOnlineSources } from '@/core/ktv/sourceUpdater'
import { shortSourceName } from '@/core/ktv/enhanceUtils'
import { createStyle, toast } from '@/utils/tools'

interface Props {
  compact?: boolean
}

export default memo(({ compact = false }: Props) => {
  const theme = useTheme()
  const dialogRef = useRef<DialogType>(null)
  const userApiList = useUserApiList()
  const apiStatus = useStatus()
  const currentApiId = useSettingValue('common.apiSource')
  const [updating, setUpdating] = useState(false)

  const currentIdx = useMemo(
    () => userApiList.findIndex(item => item.id === currentApiId),
    [userApiList, currentApiId],
  )
  const currentItem = currentIdx >= 0 ? userApiList[currentIdx] : null

  const dotColor = useMemo(() => {
    if (currentApiId && /^user_api/.test(currentApiId)) {
      if (apiStatus.status) return '#2ecc71'
      if (apiStatus.message && apiStatus.message !== 'initing') return '#e74c3c'
      return '#f0ad4e'
    }
    return '#2ecc71'
  }, [currentApiId, apiStatus.status, apiStatus.message])

  const label = useMemo(() => {
    if (currentItem) {
      return `${shortSourceName(currentItem.name, compact ? 5 : 9)} ${currentIdx + 1}/${userApiList.length}`
    }
    if (userApiList.length > 0) {
      return `切源(${userApiList.length})`
    }
    return '无音源'
  }, [currentItem, currentIdx, userApiList.length, compact])

  const handleQuickSwitch = useCallback(() => {
    if (!userApiList.length) {
      toast('暂无自定义音源，长按可尝试在线更新')
      return
    }
    const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % userApiList.length : 0
    const next = userApiList[nextIdx]
    setApiSource(next.id)
    toast(`已切换音源：${next.name} (${nextIdx + 1}/${userApiList.length})`)
  }, [userApiList, currentIdx])

  const handleOpenList = useCallback(() => {
    dialogRef.current?.setVisible(true)
  }, [])

  const handleSelectItem = useCallback((id: string, name: string, idx: number) => {
    setApiSource(id)
    dialogRef.current?.setVisible(false)
    toast(`已切换音源：${name} (${idx + 1}/${userApiList.length})`)
  }, [userApiList.length])

  const handleUpdateAll = useCallback(() => {
    if (updating) return
    setUpdating(true)
    void updateOnlineSources().finally(() => {
      setUpdating(false)
    })
  }, [updating])

  const getItemStatusText = (id: string) => {
    if (id !== currentApiId) return ''
    if (apiStatus.status) return '已就绪'
    if (apiStatus.message === 'initing') return '初始化中'
    return '初始化失败'
  }

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={handleQuickSwitch}
        onLongPress={handleOpenList}
        delayLongPress={320}
        style={{ ...styles.pill, backgroundColor: theme['c-button-background'] }}
      >
        <View style={{ ...styles.dot, backgroundColor: dotColor }} />
        <Text size={11} color={theme['c-button-font']} numberOfLines={1}>
          {label}
        </Text>
      </TouchableOpacity>

      <Dialog ref={dialogRef} bgHide title="切换备用音源">
        <View style={styles.dialogBody}>
          <Text size={12} color={theme['c-500']} style={styles.hint}>
            提示：短按顶部音源按钮可快速切换下一个备用源，长按打开本列表
          </Text>
          <ScrollView style={styles.listScroll} showsVerticalScrollIndicator={true}>
            {userApiList.length === 0 ? (
              <Text size={13} color={theme['c-500']} style={styles.empty}>
                暂无已导入的自定义音源，可点击下方按钮在线更新
              </Text>
            ) : (
              userApiList.map((item, idx) => {
                const isActive = item.id === currentApiId
                const statusText = getItemStatusText(item.id)
                const versionText = item.version
                  ? (/^\d/.test(item.version) ? `v${item.version}` : item.version)
                  : ''
                return (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.7}
                    onPress={() => { handleSelectItem(item.id, item.name, idx) }}
                    style={{
                      ...styles.item,
                      backgroundColor: isActive ? theme['c-primary-background-active'] : 'transparent',
                    }}
                  >
                    <View style={styles.itemLeft}>
                      <Text
                        size={13}
                        color={isActive ? theme['c-primary-font-active'] : theme['c-font']}
                        numberOfLines={1}
                      >
                        {`${idx + 1}. ${item.name}`}
                      </Text>
                      {(versionText || statusText) ? (
                        <Text size={11} color={theme['c-500']}>
                          {[versionText, statusText].filter(Boolean).join(' · ')}
                        </Text>
                      ) : null}
                    </View>
                    <Text size={14} color={isActive ? theme['c-primary-font-active'] : 'transparent'}>
                      ✓
                    </Text>
                  </TouchableOpacity>
                )
              })
            )}
          </ScrollView>
          <View style={styles.footer}>
            <Button
              disabled={updating}
              onPress={handleUpdateAll}
              style={{ ...styles.updateBtn, backgroundColor: theme['c-button-background'] }}
            >
              <Text size={13} color={theme['c-button-font']}>
                {updating ? '正在更新音源...' : '🔄 一键在线更新全部音源'}
              </Text>
            </Button>
          </View>
        </View>
      </Dialog>
    </>
  )
})

const styles = createStyle({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    marginRight: 5,
    maxWidth: 135,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 4,
  },
  dialogBody: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 14,
    minWidth: 270,
  },
  hint: {
    marginBottom: 8,
  },
  listScroll: {
    maxHeight: 340,
  },
  empty: {
    paddingVertical: 20,
    textAlign: 'center',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 6,
    marginBottom: 4,
  },
  itemLeft: {
    flex: 1,
    paddingRight: 8,
  },
  footer: {
    marginTop: 10,
    paddingTop: 8,
  },
  updateBtn: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignItems: 'center',
  },
})
