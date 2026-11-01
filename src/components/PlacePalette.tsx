import { View, Text } from '@tarojs/components'
import { ADDABLE_TYPES, COMP_SPECS, CompType } from '../core/model'
import './PlacePalette.scss'

interface Props {
  cell: { c: number; r: number }
  pendingType: CompType | null
  onPick: (type: CompType) => void
  onConfirm: () => void
  onBack: () => void
  onCancel: () => void
}

/**
 * 放置面板：固定在工具栏上方，不随格子定位，
 * 因此物理上不可能遮挡被选中的格子（目标格始终在画布上可见）。
 *
 * 两态：
 *  - 选组件态（pendingType 为空）：列出 4 种可放置组件 + 取消
 *  - 确认态（pendingType 已选）：显示「放置 X (W×H)」+ ×（返回选组件）和 √（确认落位）
 */
export default function PlacePalette({ cell, pendingType, onPick, onConfirm, onBack, onCancel }: Props) {
  if (pendingType) {
    const spec = COMP_SPECS[pendingType]
    return (
      <View className='palette'>
        <View className='palette__head'>
          <Text className='palette__title'>
            第 {cell.r + 1} 行 · 第 {cell.c + 1} 列
          </Text>
          <View className='palette__cancel' onClick={onCancel}>
            <Text className='palette__cancel-text'>取消</Text>
          </View>
        </View>
        <View className='palette__confirm-row'>
          <View className='palette__confirm-title'>
            <Text className='palette__confirm-label'>放置 {spec.label}</Text>
            <Text className='palette__confirm-size'>
              {spec.w}×{spec.h}
            </Text>
          </View>
          <View className='palette__actions'>
            <View className='palette__action palette__action--back' onClick={onBack}>
              <Text className='palette__action-text'>×</Text>
            </View>
            <View className='palette__action palette__action--ok' onClick={onConfirm}>
              <Text className='palette__action-text palette__action-text--ok'>√</Text>
            </View>
          </View>
        </View>
      </View>
    )
  }

  return (
    <View className='palette'>
      <View className='palette__head'>
        <Text className='palette__title'>
          第 {cell.r + 1} 行 · 第 {cell.c + 1} 列
        </Text>
        <View className='palette__cancel' onClick={onCancel}>
          <Text className='palette__cancel-text'>取消</Text>
        </View>
      </View>
      <View className='palette__row'>
        {ADDABLE_TYPES.map((type) => (
          <View
            key={type}
            className={`palette__item palette__item--${type}`}
            onClick={() => onPick(type)}
          >
            <Text className='palette__label'>{COMP_SPECS[type].label}</Text>
            <Text className='palette__size'>
              {COMP_SPECS[type].w}×{COMP_SPECS[type].h}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}
