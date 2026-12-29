import { useState } from 'react'
import { View, Text, Input } from '@tarojs/components'
import { EARTH_TIERS, EarthTier, TOWN_NAME_MAX, earthTierLabel } from '../core/model'
import './NameDialog.scss'

interface Props {
  initial: string
  isEarth: boolean
  tier: EarthTier | null
  onConfirm: (name: string, tier: EarthTier | null) => void
  onCancel: () => void
}

/**
 * 城镇编辑弹窗：改名 + 装扮切换（普通城镇 / 地球）+ 地球等级。
 * 地球是城镇的一种装扮，所以两者共用同一弹窗。
 */
export default function NameDialog({ initial, isEarth, tier, onConfirm, onCancel }: Props) {
  const [value, setValue] = useState(initial || '')
  const [earth, setEarth] = useState(isEarth)
  const [earthTier, setEarthTier] = useState<EarthTier>(tier || 3)

  const handleInput = (e: any) => {
    const raw = String(e.detail.value || '')
    const chars = Array.from(raw)
    setValue(chars.slice(0, TOWN_NAME_MAX).join(''))
  }

  return (
    <View className='namedlg-mask' onClick={onCancel}>
      <View className='namedlg' onClick={(e) => e.stopPropagation()}>
        <Text className='namedlg__title'>{earth ? '地球' : '城镇'}</Text>
        <Input
          className='namedlg__input'
          value={value}
          focus
          placeholder='未命名'
          maxlength={TOWN_NAME_MAX}
          onInput={handleInput}
        />
        <Text className='namedlg__hint'>
          {Array.from(value).length}/{TOWN_NAME_MAX} 字符，留空显示「未命名」
        </Text>

        <View className='namedlg__section'>
          <Text className='namedlg__section-label'>装扮</Text>
          <View className='namedlg__chips'>
            <View
              className={`namedlg__chip${earth ? '' : ' namedlg__chip--active'}`}
              onClick={() => setEarth(false)}
            >
              <Text className='namedlg__chip-text'>普通城镇</Text>
            </View>
            <View
              className={`namedlg__chip${earth ? ' namedlg__chip--active' : ''}`}
              onClick={() => setEarth(true)}
            >
              <Text className='namedlg__chip-text'>地球</Text>
            </View>
          </View>
        </View>

        {earth && (
          <View className='namedlg__section'>
            <Text className='namedlg__section-label'>等级</Text>
            <View className='namedlg__tiers'>
              {EARTH_TIERS.map((t) => (
                <View
                  key={t}
                  className={`namedlg__tier${earthTier === t ? ' namedlg__tier--active' : ''}`}
                  onClick={() => setEarthTier(t)}
                >
                  <Text className='namedlg__tier-text'>{earthTierLabel(t)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        <View className='namedlg__actions'>
          <View className='namedlg__btn' onClick={onCancel}>
            <Text className='namedlg__btn-text'>取消</Text>
          </View>
          <View
            className='namedlg__btn namedlg__btn--primary'
            onClick={() => onConfirm(value, earth ? earthTier : null)}
          >
            <Text className='namedlg__btn-text namedlg__btn-text--primary'>确定</Text>
          </View>
        </View>
      </View>
    </View>
  )
}
