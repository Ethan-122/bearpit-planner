import { View, Text } from '@tarojs/components'
import { EarthRangeMode } from '../core/model'
import './DisplaySheet.scss'

interface Props {
  earthRangeMode: EarthRangeMode
  showMask: boolean
  onEarthRangeMode: (mode: EarthRangeMode) => void
  onToggleMask: () => void
  onClose: () => void
}

const EARTH_OPTIONS: { value: EarthRangeMode; label: string }[] = [
  { value: 'always', label: '显示' },
  { value: 'selected', label: '仅选中时' },
  { value: 'hidden', label: '隐藏' },
]

/** 显示设置：地球加成（三选一）与联盟旗帜范围（显示/隐藏） */
export default function DisplaySheet({
  earthRangeMode,
  showMask,
  onEarthRangeMode,
  onToggleMask,
  onClose,
}: Props) {
  return (
    <View className='display-mask' onClick={onClose}>
      <View className='display' onClick={(e) => e.stopPropagation()}>
        <Text className='display__title'>显示设置</Text>

        <View className='display__row'>
          <Text className='display__label'>地球加成</Text>
        </View>
        <View className='display__options'>
          {EARTH_OPTIONS.map((option) => (
            <View
              key={option.value}
              className={`display__option${earthRangeMode === option.value ? ' display__option--active' : ''}`}
              onClick={() => onEarthRangeMode(option.value)}
            >
              <Text className='display__option-text'>{option.label}</Text>
            </View>
          ))}
        </View>

        <View className='display__row'>
          <Text className='display__label'>旗帜范围</Text>
        </View>
        <View className='display__options'>
          <View
            className={`display__option${showMask ? ' display__option--active' : ''}`}
            onClick={() => {
              if (!showMask) onToggleMask()
            }}
          >
            <Text className='display__option-text'>显示</Text>
          </View>
          <View
            className={`display__option${!showMask ? ' display__option--active' : ''}`}
            onClick={() => {
              if (showMask) onToggleMask()
            }}
          >
            <Text className='display__option-text'>隐藏</Text>
          </View>
        </View>

        <View className='display__close' onClick={onClose}>
          <Text className='display__close-text'>完成</Text>
        </View>
      </View>
    </View>
  )
}
