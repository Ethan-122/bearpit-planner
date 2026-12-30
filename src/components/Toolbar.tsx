import { View, Text } from '@tarojs/components'
import './Toolbar.scss'

interface Props {
  canUndo: boolean
  canRedo: boolean
  hasSelection: boolean
  exporting: boolean
  onUndo: () => void
  onRedo: () => void
  onDelete: () => void
  onSettings: () => void
  onExport: () => void
  onPlans: () => void
}

function item(disabled: boolean) {
  return `toolbar__item${disabled ? ' toolbar__item--disabled' : ''}`
}

/** 底部操作栏：常用编辑 + 设置，导出为唯一主操作 */
export default function Toolbar(props: Props) {
  return (
    <View className='toolbar'>
      <View className='toolbar__item' onClick={props.onPlans}>
        <Text className='toolbar__text'>方案</Text>
      </View>
      <View className={item(!props.canUndo)} onClick={props.onUndo}>
        <Text className='toolbar__text'>撤销</Text>
      </View>
      <View className={item(!props.canRedo)} onClick={props.onRedo}>
        <Text className='toolbar__text'>重做</Text>
      </View>
      <View className={item(!props.hasSelection)} onClick={props.onDelete}>
        <Text className={`toolbar__text${props.hasSelection ? ' toolbar__text--danger' : ''}`}>删除</Text>
      </View>
      <View className='toolbar__item' onClick={props.onSettings}>
        <Text className='toolbar__text'>设置</Text>
      </View>
      <View
        className={`toolbar__item toolbar__item--primary${props.exporting ? ' toolbar__item--disabled' : ''}`}
        onClick={props.onExport}
      >
        <Text className='toolbar__text toolbar__text--primary'>
          {props.exporting ? '导出中' : '导出'}
        </Text>
      </View>
    </View>
  )
}
