import { View, Text } from '@tarojs/components'
import { SaveStatus } from '../services/storage'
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
  onDisplay: () => void
  onBack: () => void
}

export default function TopBar({ flagCount, townCount, saveStatus, dirty, onDisplay, onBack }: Props) {
  return (
    <View className='topbar'>
      <View className='topbar__left'>
        <View className='topbar__back' onClick={onBack}>
          <Text className='topbar__back-text'>‹</Text>
        </View>
        <View className='topbar__title'>
          <Text className='topbar__name'>熊坑规划工具</Text>
          <Text className='topbar__claim'>玩家自制 · 非官方</Text>
        </View>
      </View>
      <View className='topbar__stats'>
        <View className='topbar__display' onClick={onDisplay}>
          <Text className='topbar__display-text'>显示</Text>
        </View>
        <Text className='topbar__stat'>旗帜 {flagCount}</Text>
        <Text className='topbar__stat'>城镇 {townCount}</Text>
        {dirty && <Text className='topbar__save topbar__save--dirty'>未存方案</Text>}
        {!dirty && saveStatus !== 'idle' && (
          <Text className={`topbar__save topbar__save--${saveStatus}`}>{SAVE_TEXT[saveStatus]}</Text>
        )}
      </View>
    </View>
  )
}
