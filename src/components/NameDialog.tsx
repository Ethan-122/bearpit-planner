import { useState } from 'react'
import { View, Text, Input } from '@tarojs/components'
import { TOWN_NAME_MAX } from '../core/model'
import './NameDialog.scss'

interface Props {
  initial: string
  onConfirm: (name: string) => void
  onCancel: () => void
}

/** 城镇命名弹窗：按字符数限制 8（中文/emoji 各计 1） */
export default function NameDialog({ initial, onConfirm, onCancel }: Props) {
  const [value, setValue] = useState(initial || '')

  const handleInput = (e: any) => {
    const raw = String(e.detail.value || '')
    const chars = Array.from(raw)
    setValue(chars.slice(0, TOWN_NAME_MAX).join(''))
  }

  return (
    <View className='namedlg-mask' onClick={onCancel}>
      <View className='namedlg' onClick={(e) => e.stopPropagation()}>
        <Text className='namedlg__title'>城镇名称</Text>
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
        <View className='namedlg__actions'>
          <View className='namedlg__btn' onClick={onCancel}>
            <Text className='namedlg__btn-text'>取消</Text>
          </View>
          <View
            className='namedlg__btn namedlg__btn--primary'
            onClick={() => onConfirm(value)}
          >
            <Text className='namedlg__btn-text namedlg__btn-text--primary'>确定</Text>
          </View>
        </View>
      </View>
    </View>
  )
}
