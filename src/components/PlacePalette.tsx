import { View, Text } from '@tarojs/components'
import {
  EARTH_TIERS,
  EarthTier,
  PALETTE_PRIMARY,
  PALETTE_TERRAIN,
  PaletteKey,
  earthTierLabel,
  paletteItem,
} from '../core/model'
import './PlacePalette.scss'

interface Props {
  cell: { c: number; r: number }
  pendingKey: PaletteKey | null
  pendingTier: EarthTier | null
  onPick: (key: PaletteKey) => void
  onPickTier: (tier: EarthTier) => void
  onConfirm: () => void
  onBack: () => void
  onCancel: () => void
}

/**
 * 放置面板：固定在工具栏上方，不随格子定位。
 *
 * 三态：
 *  - 选组件：旗帜 / 城镇 / 地球 / 矿场 + 山水堆叠列
 *  - 地球选阶：1–6 阶，展示各自加成范围
 *  - 确认落位：显示「放置 X (W×H)」+ ×（返回）和 √（确认）
 */
export default function PlacePalette({
  cell,
  pendingKey,
  pendingTier,
  onPick,
  onPickTier,
  onConfirm,
  onBack,
  onCancel,
}: Props) {
  const head = (
    <View className='palette__head'>
      <Text className='palette__title'>
        第 {cell.r + 1} 行 · 第 {cell.c + 1} 列
      </Text>
      <View className='palette__cancel' onClick={onCancel}>
        <Text className='palette__cancel-text'>取消</Text>
      </View>
    </View>
  )

  // 地球：先选等级
  if (pendingKey === 'earth' && !pendingTier) {
    return (
      <View className='palette'>
        {head}
        <View className='palette__tier-title'>
          <Text className='palette__tier-title-text'>选择地球等级</Text>
        </View>
        <View className='palette__row'>
          {EARTH_TIERS.map((tier) => (
            <View key={tier} className='palette__tier' onClick={() => onPickTier(tier)}>
              <Text className='palette__tier-name'>{earthTierLabel(tier)}</Text>
            </View>
          ))}
        </View>
        <View className='palette__back-row' onClick={onBack}>
          <Text className='palette__back-text'>‹ 返回组件</Text>
        </View>
      </View>
    )
  }

  // 已选组件：确认落位
  if (pendingKey) {
    const item = paletteItem(pendingKey)
    const isEarthKey = pendingKey === 'earth' && pendingTier != null
    const title = isEarthKey ? `地球·${earthTierLabel(pendingTier as EarthTier)}` : item.label
    return (
      <View className='palette'>
        {head}
        <View className='palette__confirm-row'>
          <View className='palette__confirm-title'>
            <Text className='palette__confirm-label'>放置 {title}</Text>
            <Text className='palette__confirm-size'>
              {item.w}×{item.h}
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

  // 组件列表：山体与水域缩小并上下堆叠，给地球腾出一列
  return (
    <View className='palette'>
      {head}
      <View className='palette__row'>
        {PALETTE_PRIMARY.map((key) => {
          const item = paletteItem(key)
          return (
            <View key={key} className={`palette__item palette__item--${key}`} onClick={() => onPick(key)}>
              <Text className='palette__label'>{item.label}</Text>
              <Text className='palette__size'>
                {item.w}×{item.h}
              </Text>
            </View>
          )
        })}
        <View className='palette__stack'>
          {PALETTE_TERRAIN.map((key) => {
            const item = paletteItem(key)
            return (
              <View
                key={key}
                className={`palette__stack-item palette__item--${key}`}
                onClick={() => onPick(key)}
              >
                <Text className='palette__stack-label'>{item.label}</Text>
              </View>
            )
          })}
        </View>
      </View>
    </View>
  )
}
