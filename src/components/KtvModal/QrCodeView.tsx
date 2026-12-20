import { memo, useMemo } from 'react'
import { View } from 'react-native'
import { generateQrMatrix } from '@/core/ktv/qrcode'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'

interface Props {
  value: string
  size?: number
}

export default memo(({ value, size = 200 }: Props) => {
  const matrix = useMemo(() => {
    try {
      return generateQrMatrix(value)
    } catch {
      return null
    }
  }, [value])

  if (!matrix) {
    return (
      <View style={{ ...styles.fallback, width: size, height: size }}>
        <Text size={12} color="#666">{value}</Text>
      </View>
    )
  }

  const count = matrix.length
  const cellSize = Math.floor(size / count)
  const actualSize = cellSize * count

  return (
    <View style={styles.card}>
      <View style={{ width: actualSize, height: actualSize, backgroundColor: '#ffffff' }}>
        {matrix.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((dark, c) => (
              <View
                key={c}
                style={{
                  width: cellSize,
                  height: cellSize,
                  backgroundColor: dark ? '#111111' : '#ffffff',
                }}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  )
})

const styles = createStyle({
  card: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
  },
  fallback: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
