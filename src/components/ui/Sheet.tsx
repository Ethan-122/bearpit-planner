import { View, Text } from '@tarojs/components'
import './Sheet.scss'

interface Props {
  title: string
  onClose: () => void
  /** 标题右侧的补充说明 */
  hint?: string
  /** 底部主按钮文案，默认「完成」 */
  footerText?: string
  children?: any
}

/**
 * 通用底部抽屉：所有设置/方案/指南类弹层共用，统一遮罩、圆角、标题与主按钮。
 * 只负责外壳，内容由 children 决定。
 */
export default function Sheet({ title, onClose, hint, footerText = '完成', children }: Props) {
  return (
    <View className='sheet-mask' onClick={onClose}>
      <View className='sheet' onClick={(e) => e.stopPropagation()}>
        <View className='sheet__head'>
          <Text className='sheet__title'>{title}</Text>
          {hint ? <Text className='sheet__hint'>{hint}</Text> : null}
        </View>
        {children}
        <View className='sheet__close' onClick={onClose}>
          <Text className='sheet__close-text'>{footerText}</Text>
        </View>
      </View>
    </View>
  )
}
