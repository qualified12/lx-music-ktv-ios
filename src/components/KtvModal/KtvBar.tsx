import { memo, useEffect, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import {
  getKtvState,
  openKtvModal,
  searchAndPlayAccompaniment,
  subscribeKtvState,
  toggleVocalRemoval,
  type KtvModalHost,
  type KtvUiState,
} from '@/core/ktv'
import { openMvModal } from '@/core/ktv/mvService'
import playerState from '@/store/player/state'

interface Props {
  host: KtvModalHost
  compact?: boolean
}

export default memo(({ host, compact = false }: Props) => {
  const theme = useTheme()
  const [ktv, setKtv] = useState<KtvUiState>(() => getKtvState())

  useEffect(() => {
    return subscribeKtvState(setKtv)
  }, [])

  const onVocalPress = () => {
    void toggleVocalRemoval().catch(() => {})
  }

  const onAccPress = () => {
    void searchAndPlayAccompaniment()
  }

  const onQrPress = () => {
    openKtvModal(host)
  }

  const onMvPress = () => {
    const raw = playerState.playMusicInfo.musicInfo
    const song = raw ? ('progress' in raw ? raw.metadata.musicInfo : raw) : null
    openMvModal(host, song)
  }

  return (
    <View style={compact ? styles.compactWrap : styles.wrap}>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={onMvPress}
        style={{
          ...(compact ? styles.compactBtn : styles.btn),
          backgroundColor: theme['c-button-background'],
        }}
      >
        <Text size={compact ? 11 : 12} color={theme['c-button-font']}>
          MV
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={onVocalPress}
        style={{
          ...(compact ? styles.compactBtn : styles.btn),
          backgroundColor: ktv.vocalRemoval ? theme['c-primary'] : theme['c-button-background'],
        }}
      >
        <Text size={compact ? 11 : 12} color={ktv.vocalRemoval ? '#ffffff' : theme['c-button-font']}>
          {ktv.vocalRemoval ? '伴唱中' : '原/伴唱'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.7}
        onPress={onAccPress}
        disabled={ktv.searchingAccompaniment}
        style={{
          ...(compact ? styles.compactBtn : styles.btn),
          backgroundColor: theme['c-button-background'],
        }}
      >
        <Text size={compact ? 11 : 12} color={theme['c-button-font']}>
          {ktv.searchingAccompaniment ? '搜伴奏...' : '搜伴奏'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.7}
        onPress={onQrPress}
        style={{
          ...(compact ? styles.compactBtn : styles.btn),
          backgroundColor: ktv.serverRunning ? theme['c-primary-light-400-alpha-700'] : theme['c-button-background'],
        }}
      >
        <Text size={compact ? 11 : 12} color={theme['c-button-font']}>
          扫码点歌
        </Text>
      </TouchableOpacity>
    </View>
  )
})

const styles = createStyle({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 8,
  },
  compactWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginRight: 4,
  },
  btn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
  },
  compactBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
})
