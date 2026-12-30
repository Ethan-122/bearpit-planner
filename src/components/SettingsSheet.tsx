import { View, Text } from '@tarojs/components'
import { EarthRangeMode, GRID_SIZES } from '../core/model'
import Sheet from './ui/Sheet'
import './SettingsSheet.scss'

interface Props {
  gridN: number
  showMask: boolean
  earthRangeMode: EarthRangeMode
  onPickGrid: (n: number) => void
  onToggleMask: () => void
  onEarthRangeMode: (mode: EarthRangeMode) => void
  onGuide: () => void
  onClear: () => void
  onReset: () => void
  onClose: () => void
}

const EARTH_OPTIONS: { value: EarthRangeMode; label: string }[] = [
  { value: 'always', label: '显示' },
  { value: 'selected', label: '仅选中' },
  { value: 'hidden', label: '隐藏' },
]

/**
 * 统一设置面板：网格规模 + 显示项（地球加成 / 旗帜范围）+ 画布操作（指南 / 新建 / 清空）。
 * 外壳复用通用 Sheet，只保留本面板特有的分段选择与操作列表样式。
 */
export default function SettingsSheet(props: Props) {
  return (
    <Sheet title='设置' onClose={props.onClose}>
      {/* 画布 */}
      <View className='set-section'>
        <Text className='set-label'>网格规模</Text>
        <View className='set-seg'>
          {GRID_SIZES.map((size) => (
            <View
              key={size}
              className={`set-seg__item${props.gridN === size ? ' set-seg__item--active' : ''}`}
              onClick={() => props.onPickGrid(size)}
            >
              <Text className='set-seg__text'>{size}×{size}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* 显示 */}
      <View className='set-section'>
        <Text className='set-label'>地球加成范围</Text>
        <View className='set-seg'>
          {EARTH_OPTIONS.map((option) => (
            <View
              key={option.value}
              className={`set-seg__item${
                props.earthRangeMode === option.value ? ' set-seg__item--active' : ''
              }`}
              onClick={() => props.onEarthRangeMode(option.value)}
            >
              <Text className='set-seg__text'>{option.label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View className='set-section'>
        <Text className='set-label'>旗帜势力范围</Text>
        <View className='set-seg'>
          <View
            className={`set-seg__item${props.showMask ? ' set-seg__item--active' : ''}`}
            onClick={() => {
              if (!props.showMask) props.onToggleMask()
            }}
          >
            <Text className='set-seg__text'>显示</Text>
          </View>
          <View
            className={`set-seg__item${!props.showMask ? ' set-seg__item--active' : ''}`}
            onClick={() => {
              if (props.showMask) props.onToggleMask()
            }}
          >
            <Text className='set-seg__text'>隐藏</Text>
          </View>
        </View>
      </View>

      {/* 操作 */}
      <View className='set-actions'>
        <View className='set-action' onClick={props.onGuide}>
          <Text className='set-action__text'>操作指南</Text>
          <Text className='set-action__arrow'>›</Text>
        </View>
        <View
          className='set-action'
          onClick={() => {
            props.onReset()
            props.onClose()
          }}
        >
          <Text className='set-action__text'>新建空画布</Text>
          <Text className='set-action__arrow'>›</Text>
        </View>
        <View
          className='set-action'
          onClick={() => {
            props.onClear()
            props.onClose()
          }}
        >
          <Text className='set-action__text set-action__text--danger'>清空组件</Text>
          <Text className='set-action__arrow'>›</Text>
        </View>
      </View>
    </Sheet>
  )
}
