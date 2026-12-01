import { View, Text } from '@tarojs/components'
import { PlanSlot } from '../services/storage'
import './PlanSheet.scss'

interface Props {
  slots: (PlanSlot | null)[]
  dirty: boolean
  onSave: (index: number) => void
  onLoad: (index: number) => void
  onRename: (index: number) => void
  onDelete: (index: number) => void
  /** 复制该方案为方案码（分享给好友 / 跨设备迁移） */
  onCopyCode: (index: number) => void
  /** 从剪贴板粘贴方案码导入 */
  onImport: () => void
  onClose: () => void
}

function fmtTime(ts: number) {
  if (!ts) return ''
  const d = new Date(ts)
  const p = (n: number) => (n < 10 ? `0${n}` : `${n}`)
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export default function PlanSheet(props: Props) {
  return (
    <View className='plan-mask' onClick={props.onClose}>
      <View className='plan-sheet' onClick={(e) => e.stopPropagation()}>
        <View className='plan-sheet__head'>
          <Text className='plan-sheet__title'>方案管理</Text>
          <Text className='plan-sheet__hint'>
            {props.dirty ? '当前画布有未保存的改动' : '最多保存 3 个方案'}
          </Text>
        </View>

        {props.slots.map((slot, i) => (
          <View key={i} className='plan-row'>
            <View className='plan-row__info'>
              <Text className='plan-row__name'>{slot ? slot.name : `方案${i + 1} · 空槽位`}</Text>
              <Text className='plan-row__meta'>
                {slot
                  ? `${slot.doc.gridN}×${slot.doc.gridN} · ${slot.doc.comps.length - 1} 个组件 · ${fmtTime(slot.savedAt)}`
                  : '保存后可随时提取使用'}
              </Text>
            </View>
            <View className='plan-row__acts'>
              {slot && (
                <View className='plan-btn' onClick={() => props.onLoad(i)}>
                  <Text className='plan-btn__text'>载入</Text>
                </View>
              )}
              {slot && (
                <View className='plan-btn' onClick={() => props.onRename(i)}>
                  <Text className='plan-btn__text'>改名</Text>
                </View>
              )}
              {slot && (
                <View className='plan-btn' onClick={() => props.onCopyCode(i)}>
                  <Text className='plan-btn__text'>分享码</Text>
                </View>
              )}
              {slot && (
                <View className='plan-btn' onClick={() => props.onDelete(i)}>
                  <Text className='plan-btn__text plan-btn__text--danger'>删除</Text>
                </View>
              )}
              <View className='plan-btn plan-btn--primary' onClick={() => props.onSave(i)}>
                <Text className='plan-btn__text plan-btn__text--primary'>
                  {slot ? '保存' : '存入'}
                </Text>
              </View>
            </View>
          </View>
        ))}

        <View className='plan-sheet__import' onClick={props.onImport}>
          <Text className='plan-sheet__import-text'>粘贴方案码导入</Text>
        </View>

        <View className='plan-sheet__close' onClick={props.onClose}>
          <Text className='plan-sheet__close-text'>完成</Text>
        </View>
      </View>
    </View>
  )
}
