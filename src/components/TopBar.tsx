import { View, Text } from '@tarojs/components'
import { SaveStatus } from '../services/storage'
import { useSystemInsets } from '../hooks/useSystemInsets'
import './TopBar.scss'

const SAVE_TEXT: Record<SaveStatus, string> = {
  idle: '',
  saving: '保存中…',
  saved: '已保存',
  error: '保存失败',
}

interface Props {
  flagCount: number
  townCount: number
  saveStatus: SaveStatus
  dirty: boolean
  onBack: () => void
}

/**
 * 自绘沉浸式导航：状态栏留白 + 胶囊行。
 * 右侧必须为微信胶囊预留宽度，因此所有内容都排在胶囊左侧。
 */
export default function TopBar({ flagCount, townCount, saveStatus, dirty, onBack }: Props) {
  const { statusBarHeight, navBarHeight, capsuleRight } = useSystemInsets()
  const saveText = dirty ? '未存方案' : SAVE_TEXT[saveStatus]
  const meta = [`旗帜 ${flagCount}`, `城镇 ${townCount}`, saveText].filter(Boolean).join(' · ')

  return (
    <View
      className='topbar'
      style={{ paddingTop: `${statusBarHeight}px`, paddingRight: `${capsuleRight}px` }}
    >
      <View className='topbar__row' style={{ height: `${navBarHeight}px` }}>
        <View className='topbar__back' onClick={onBack}>
          <Text className='topbar__back-text'>‹</Text>
        </View>
        <View className='topbar__title'>
          <Text className='topbar__name'>熊坑规划工具</Text>
          <Text className={`topbar__meta${dirty ? ' topbar__meta--dirty' : ''}`}>{meta}</Text>
        </View>
      </View>
    </View>
  )
}
