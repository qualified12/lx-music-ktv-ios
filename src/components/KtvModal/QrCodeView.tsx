import { memo, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { generateQrMatrix } from '@/core/ktv/qrcode'
import Text from '@/components/common/Text'

interface Props {
  value: string
  size?: number
}

export default memo(({ value, size = 196 }: Props) => {
  const matrix = useMemo(() => {
    try {
      return generateQrMatrix(value)
    } catch {
      return null
    }
  }, [value])

  if (!matrix) {
    return (
      <View style={[styles.fallback, { width: size + 48, height: size + 48 }]}>
        <Text size={12} color="#333333">{value}</Text>
      </View>
    )
  }

  const count = matrix.length
  const cellSize = Math.max(4, Math.floor(size / count))
  const actualSize = cellSize * count
  // ISO/IEC 18004 requires a 4-module quiet zone around the QR code for reliable scanning
  const quietZone = Math.max(24, cellSize * 4)

  return (
    <View style={[styles.card, { padding: quietZone }]}>
      <View style={{ width: actualSize, height: actualSize, backgroundColor: '#ffffff' }}>
        {matrix.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((dark, c) => (
              <View
                key={c}
                style={{
                  width: cellSize,
                  height: cellSize,
                  backgroundColor: dark ? '#000000' : '#ffffff',
                }}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  card: {
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
  },
  fallback: {
    padding: 16,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
