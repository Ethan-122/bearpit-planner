import { View, Text, Switch } from '@tarojs/components'
import { GRID_SIZES } from '../core/model'
import './SettingsSheet.scss'

interface Props {
  gridN: number
  showMask: boolean
  onPickGrid: (n: number) => void
  onToggleMask: () => void
  onClose: () => void
}

export default function SettingsSheet(props: Props) {
  return (
    <View className='sheet-mask' onClick={props.onClose}>
      <View className='sheet' onClick={(e) => e.stopPropagation()}>
        <Text className='sheet__title'>设置</Text>

        <View className='sheet__row'>
          <Text className='sheet__label'>网格规模</Text>
        </View>
        <View className='sheet__grids'>
          {GRID_SIZES.map((size) => (
            <View
              key={size}
              className={`sheet__grid${props.gridN === size ? ' sheet__grid--active' : ''}`}
              onClick={() => props.onPickGrid(size)}
            >
              <Text className='sheet__grid-text'>{size}×{size}</Text>
            </View>
          ))}
        </View>

        <View className='sheet__row'>
          <Text className='sheet__label'>显示势力范围</Text>
          <Switch checked={props.showMask} color='#0ea5e9' onChange={props.onToggleMask} />
        </View>

        <View className='sheet__close' onClick={props.onClose}>
          <Text className='sheet__close-text'>完成</Text>
        </View>
      </View>
    </View>
  )
}
