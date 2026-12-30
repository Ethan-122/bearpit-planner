import { View, Text } from '@tarojs/components'
import { useSystemInsets } from '../hooks/useSystemInsets'
import './Landing.scss'

interface Props {
  /** 点击「熊坑规划」入口（按下反馈播完后再由调用方切页） */
  onEnter: () => void
}

/**
 * 起始页视图：品牌问候 + 功能入口气泡。
 * 独立组件，新增功能入口只需在此扩展，不牵动画布页逻辑。
 */
export default function Landing({ onEnter }: Props) {
  const { statusBarHeight, navBarHeight } = useSystemInsets()
  // 起始页没有自绘导航，但右上角仍有微信胶囊，内容需从胶囊下方开始，避免重合
  const paddingTop = statusBarHeight + navBarHeight + 24
  return (
    <View className='landing' style={{ paddingTop: `${paddingTop}px` }}>
      {/* 顶部问候区 */}
      <View className='landing__hero'>
        <View className='landing__hero-text'>
          <Text className='landing__hero-title'>热爱生活，热爱游戏</Text>
          <Text className='landing__hero-sub'>又是为爱发电的一天 ~</Text>
        </View>
        <View className='landing__avatar'>
          <Text className='landing__avatar-emoji'>🐻</Text>
        </View>
      </View>

      {/* 功能入口气泡 */}
      <View className='landing__cards'>
        <View className='landing__card landing__card--primary' onClick={onEnter}>
          <View className='landing__card-icon landing__card-icon--bear'>
            <Text className='landing__card-emoji'>🐻</Text>
          </View>
          <View className='landing__card-body'>
            <Text className='landing__card-title'>熊坑规划</Text>
            <Text className='landing__card-desc'>等轴测布局 · 圈层配色 · 高清导出</Text>
          </View>
          <View className='landing__card-arrow'>›</View>
        </View>

        <View className='landing__card landing__card--disabled'>
          <View className='landing__card-icon landing__card-icon--tool'>
            <Text className='landing__card-emoji'>🎨</Text>
          </View>
          <View className='landing__card-body'>
            <Text className='landing__card-title'>图案设计</Text>
            <Text className='landing__card-desc'>旗帜设计 · 创意图案</Text>
          </View>
          <View className='landing__card-badge'>开发中</View>
        </View>
      </View>

      {/* 底部声明 */}
      <Text className='landing__foot'>玩家自制工具</Text>
    </View>
  )
}
