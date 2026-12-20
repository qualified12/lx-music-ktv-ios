import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform, View, ScrollView } from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'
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
  const [checkStatus, setCheckStatus] = useState<string>('')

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

  const runSelfCheck = useCallback((port: number, ip: string) => {
    if (ip === '127.0.0.1') {
      setCheckStatus('未检测到 Wi-Fi 局域网 IP，请先连接路由器 Wi-Fi')
      return
    }
    setCheckStatus('正在自检点歌服务...')
    const controller = new AbortController()
    const timer = setTimeout(() => { controller.abort() }, 3500)
    fetch(`http://127.0.0.1:${port}/api/status`, { signal: controller.signal })
      .then(r => r.json())
      .then((d: any) => {
        if (d && d.ok) {
          setCheckStatus(
            Platform.OS === 'ios'
              ? '本机服务正常 · 如连不上请在系统设置开启「本地网络」权限'
              : '本机服务正常 · 请用另一台手机浏览器扫码打开'
          )
        } else {
          setCheckStatus('服务响应异常，请点击「刷新地址」重试')
        }
      })
      .catch(() => {
        setCheckStatus('本机自检超时，请尝试停止后重新启动服务')
      })
      .finally(() => {
        clearTimeout(timer)
      })
  }, [])

  const refreshAndStart = useCallback(() => {
    setStarting(true)
    void ensureKtvServerStarted(23335)
      .then(info => {
        runSelfCheck(info.port, info.ip)
      })
      .catch((err: any) => {
        setCheckStatus(err?.message || '启动扫码点歌服务失败')
        toast(err?.message || '启动扫码点歌服务失败')
      })
      .finally(() => {
        setStarting(false)
      })
  }, [runSelfCheck])

  useEffect(() => {
    return subscribeKtvModal(host, () => {
      setQueueLen(playerState.tempPlayList.length)
      if (!visible) {
        setVisible(true)
        requestAnimationFrame(() => {
          dialogRef.current?.setVisible(true)
          refreshAndStart()
        })
      } else {
        dialogRef.current?.setVisible(true)
        refreshAndStart()
      }
    })
  }, [host, visible, refreshAndStart])

  const handleToggleServer = () => {
    if (ktv.serverRunning) {
      void shutdownKtvServer().then(() => {
        setCheckStatus('点歌服务已停止')
        toast('已停止扫码点歌服务')
      })
    } else {
      refreshAndStart()
    }
  }

  const handleCopyUrl = () => {
    if (!ktv.serverRunning) return
    Clipboard.setString(ktv.serverUrl)
    toast(`已复制：${ktv.serverUrl}`)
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
            <QrCodeView value={ktv.serverUrl} size={174} />
          ) : (
            <View style={{ ...styles.placeholder, borderColor: theme['c-border-background'] }}>
              <Text size={13} color={theme['c-font-label']}>
                {starting ? '正在启动局域网点歌服务...' : '点歌服务已停止'}
              </Text>
            </View>
          )}
        </View>

        <Text size={14} color={theme['c-primary-font']} style={styles.url}>
          {ktv.serverRunning ? ktv.serverUrl : '请点击下方按钮开启服务'}
        </Text>
        {checkStatus ? (
          <Text size={11} color={theme['c-font-label']} style={styles.status}>
            {checkStatus}
          </Text>
        ) : null}
        <Text size={11} color={theme['c-font-label']} style={styles.tip}>
          请用另一部手机连接同一 Wi-Fi，用{' '}
          <Text size={11} color={theme['c-primary-font']}>系统相机 / Safari / 浏览器</Text>{' '}
          扫码或输入上方网址（不要用微信扫一扫；当前已点 {queueLen} 首）
        </Text>

        <View style={styles.row}>
          <Button
            style={{ ...styles.actionBtn, backgroundColor: theme['c-button-background'] }}
            onPress={handleCopyUrl}
            disabled={!ktv.serverRunning}
          >
            <Text size={13} color={theme['c-button-font']}>复制网址</Text>
          </Button>
          <Button
            style={{ ...styles.actionBtn, backgroundColor: theme['c-button-background'] }}
            onPress={refreshAndStart}
            disabled={starting}
          >
            <Text size={13} color={theme['c-button-font']}>
              {starting ? '刷新中...' : '刷新地址'}
            </Text>
          </Button>
        </View>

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
    paddingTop: 12,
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
    marginBottom: 4,
    textAlign: 'center',
  },
  status: {
    textAlign: 'center',
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  tip: {
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 10,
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
