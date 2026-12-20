import { useCallback, useEffect, useRef, useState } from 'react'
import { View, ScrollView } from 'react-native'
import Dialog, { type DialogType } from '@/components/common/Dialog'
import Text from '@/components/common/Text'
import Button from '@/components/common/Button'
import QrCodeView from './QrCodeView'
import {
  ensureKtvServerStarted,
  getKtvState,
  searchAndPlayAccompaniment,
  shutdownKtvServer,
  subscribeKtvModal,
  subscribeKtvState,
  toggleVocalRemoval,
  type KtvModalHost,
  type KtvUiState,
} from '@/core/ktv'
import playerState from '@/store/player/state'
import { useTheme } from '@/store/theme/hook'
import { createStyle, toast } from '@/utils/tools'

interface Props {
  host: KtvModalHost
}

export default ({ host }: Props) => {
  const theme = useTheme()
  const dialogRef = useRef<DialogType>(null)
  const [visible, setVisible] = useState(false)
  const [ktv, setKtv] = useState<KtvUiState>(() => getKtvState())
  const [queueLen, setQueueLen] = useState(() => playerState.tempPlayList.length)
  const [starting, setStarting] = useState(false)

  useEffect(() => {
    return subscribeKtvState(setKtv)
  }, [])

  useEffect(() => {
    const onQueueChange = () => {
      setQueueLen(playerState.tempPlayList.length)
    }
    global.state_event.on('playTempPlayListChanged', onQueueChange)
    return () => {
      global.state_event.off('playTempPlayListChanged', onQueueChange)
    }
  }, [])

  const startIfStopped = useCallback(() => {
    if (getKtvState().serverRunning) return
    setStarting(true)
    void ensureKtvServerStarted(23335)
      .catch((err: any) => {
        toast(err?.message || '启动扫码点歌服务失败')
      })
      .finally(() => {
        setStarting(false)
      })
  }, [])

  useEffect(() => {
    return subscribeKtvModal(host, () => {
      setQueueLen(playerState.tempPlayList.length)
      if (!visible) {
        setVisible(true)
        requestAnimationFrame(() => {
          dialogRef.current?.setVisible(true)
          startIfStopped()
        })
      } else {
        dialogRef.current?.setVisible(true)
        startIfStopped()
      }
    })
  }, [host, visible, startIfStopped])

  const handleToggleServer = () => {
    if (ktv.serverRunning) {
      void shutdownKtvServer().then(() => {
        toast('已停止扫码点歌服务')
      })
    } else {
      setStarting(true)
      void ensureKtvServerStarted(23335)
        .then(info => {
          toast(`点歌台已开启：${info.url}`)
        })
        .catch((err: any) => {
          toast(err?.message || '启动失败')
        })
        .finally(() => {
          setStarting(false)
        })
    }
  }

  const handleToggleVocal = () => {
    void toggleVocalRemoval().catch(() => {})
  }

  const handleSearchAcc = () => {
    void searchAndPlayAccompaniment()
  }

  const handleClose = () => {
    dialogRef.current?.setVisible(false)
  }

  if (!visible) return null

  return (
    <Dialog ref={dialogRef} title="KTV 扫码点歌与伴唱" bgHide={true}>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.qrWrap}>
          {ktv.serverRunning ? (
            <QrCodeView value={ktv.serverUrl} size={198} />
          ) : (
            <View style={{ ...styles.placeholder, borderColor: theme['c-border-background'] }}>
              <Text size={13} color={theme['c-font-label']}>
                {starting ? '正在启动局域网点歌服务...' : '点歌服务已停止'}
              </Text>
            </View>
          )}
        </View>

        <Text size={13} color={theme['c-primary-font']} style={styles.url}>
          {ktv.serverRunning ? ktv.serverUrl : '请点击下方按钮开启服务'}
        </Text>
        <Text size={11} color={theme['c-font-label']} style={styles.tip}>
          用另一部手机连接同一 Wi-Fi，微信或浏览器扫码即可搜歌、点歌、插播、切歌和切换伴唱（当前已点 {queueLen} 首）
        </Text>

        <View style={styles.row}>
          <Button
            style={{
              ...styles.actionBtn,
              backgroundColor: ktv.vocalRemoval ? theme['c-primary'] : theme['c-button-background'],
            }}
            onPress={handleToggleVocal}
          >
            <Text size={13} color={ktv.vocalRemoval ? '#ffffff' : theme['c-button-font']}>
              {ktv.vocalRemoval ? '伴唱中 · 切原唱' : '原唱 · 开伴唱'}
            </Text>
          </Button>
          <Button
            style={{ ...styles.actionBtn, backgroundColor: theme['c-button-background'] }}
            onPress={handleSearchAcc}
            disabled={ktv.searchingAccompaniment}
          >
            <Text size={13} color={theme['c-button-font']}>
              {ktv.searchingAccompaniment ? '搜伴奏中...' : '搜官方伴奏'}
            </Text>
          </Button>
        </View>

        <View style={styles.row}>
          <Button
            style={{ ...styles.actionBtn, backgroundColor: theme['c-button-background'] }}
            onPress={handleToggleServer}
            disabled={starting}
          >
            <Text size={13} color={theme['c-button-font']}>
              {ktv.serverRunning ? '停止点歌服务' : (starting ? '启动中...' : '启动点歌服务')}
            </Text>
          </Button>
          <Button
            style={{ ...styles.actionBtn, backgroundColor: theme['c-button-background'] }}
            onPress={handleClose}
          >
            <Text size={13} color={theme['c-button-font']}>关闭</Text>
          </Button>
        </View>
      </ScrollView>
    </Dialog>
  )
}

const styles = createStyle({
  body: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    alignItems: 'center',
    minWidth: 270,
  },
  qrWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  placeholder: {
    width: 210,
    height: 210,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  url: {
    marginBottom: 6,
    textAlign: 'center',
  },
  tip: {
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  row: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
