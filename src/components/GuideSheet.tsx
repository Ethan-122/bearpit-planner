import { View, Text } from '@tarojs/components'
import Sheet from './ui/Sheet'
import './GuideSheet.scss'

interface Props {
  onClose: () => void
}

const TIPS: { title: string; desc: string }[] = [
  { title: '放置组件', desc: '点空白格 → 底部出现放置面板 → 选组件 → 画布出现虚影，可单指拖动虚影到目标格，点 √ 确认落位，点 × 返回选组件' },
  { title: '选中与改名', desc: '点已有组件即选中；再点一次城镇可命名（最多 8 字，自动换行显示）' },
  { title: '长按拖动', desc: '长按组件 0.35 秒进入拖动，松手放置；红框=冲突不可放，会回弹' },
  { title: '平移与缩放', desc: '单指拖动平移画布，双指捏合缩放（0.4~3 倍），缩放以两指中点为中心' },
  { title: '网格中心', desc: '网格正中已高亮，挪走熊坑后该格仍作为中心参考点，无法取消' },
  { title: '网格与势力范围', desc: '点「设置」切换 21/31/41/51 网格，熊坑始终居中；可调整地球加成与旗帜范围显示' },
  { title: '清空与新建', desc: '清空：保留熊坑位置，只移除其余组件；新建：熊坑回到中心格，所有组件清空（均在「设置」里）' },
  { title: '撤销与导出', desc: '撤销/重做最多 30 步；点「导出」把完整布局图（含视口外区域）保存到相册' },
]

export default function GuideSheet(props: Props) {
  return (
    <Sheet title='操作指南' footerText='我知道了' onClose={props.onClose}>
      <View className='guide-list'>
        {TIPS.map((t, i) => (
          <View className='guide-item' key={t.title}>
            <Text className='guide-item__index'>{i + 1}</Text>
            <View className='guide-item__body'>
              <Text className='guide-item__title'>{t.title}</Text>
              <Text className='guide-item__desc'>{t.desc}</Text>
            </View>
          </View>
        ))}
      </View>
    </Sheet>
  )
}
