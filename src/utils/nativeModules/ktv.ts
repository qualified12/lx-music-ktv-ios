import { NativeEventEmitter, NativeModules } from 'react-native'

const { KtvModule } = NativeModules

export interface KtvServerInfo {
  running: boolean
  ip: string
  port: number
  url: string
}

export interface KtvApiRequestEvent {
  reqId: string
  method: string
  path: string
  queryString: string
  body: string
}

export const startKtvServer = async(port = 23335): Promise<KtvServerInfo> => {
  if (!KtvModule) throw new Error('KtvModule not available')
  return KtvModule.startServer(port) as Promise<KtvServerInfo>
}

export const stopKtvServer = async(): Promise<KtvServerInfo> => {
  if (!KtvModule) return { running: false, ip: '127.0.0.1', port: 23335, url: 'http://127.0.0.1:23335' }
  return KtvModule.stopServer() as Promise<KtvServerInfo>
}

export const getKtvServerInfo = async(): Promise<KtvServerInfo> => {
  if (!KtvModule) return { running: false, ip: '127.0.0.1', port: 23335, url: 'http://127.0.0.1:23335' }
  return KtvModule.getServerInfo() as Promise<KtvServerInfo>
}

export const resolveKtvApiRequest = (reqId: string, statusCode: number, jsonBody: string): void => {
  if (!KtvModule) return
  KtvModule.resolveApiRequest(reqId, statusCode, jsonBody)
}

export const setVocalRemovalNative = async(enabled: boolean): Promise<boolean> => {
  if (!KtvModule) throw new Error('KtvModule not available')
  return KtvModule.setVocalRemoval(enabled) as Promise<boolean>
}

export const isVocalRemovalEnabledNative = async(): Promise<boolean> => {
  if (!KtvModule) return false
  return KtvModule.isVocalRemovalEnabled() as Promise<boolean>
}

export const openMvPlayerNative = async(
  url: string,
  title: string,
  headers: Record<string, string> = {},
): Promise<boolean> => {
  if (!KtvModule?.openMvPlayer) throw new Error('原生 MV 播放器暂不可用')
  return KtvModule.openMvPlayer(url, title, headers) as Promise<boolean>
}

export const onKtvApiRequest = (handler: (event: KtvApiRequestEvent) => void): () => void => {
  if (!KtvModule) return () => {}
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const emitter = new NativeEventEmitter(KtvModule)
  const sub = emitter.addListener('ktv-api-request', (event: KtvApiRequestEvent) => {
    handler(event)
  })
  return () => {
    sub.remove()
  }
}
