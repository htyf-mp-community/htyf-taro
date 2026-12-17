import type { PickerViewProps as AntProps } from '@ant-design/react-native/lib/picker-view'
import type { PickerValue } from '@ant-design/react-native/lib/picker-view/PropsType'
import type { PickerViewProps as TaroProps } from '@tarojs/components/types/PickerView'

export interface PickerViewProps extends Omit<TaroProps, 'ref' | 'onChange' | 'indicatorStyle' | 'style'> {
  data?: AntProps['data']
  style?: string | AntProps['style']
  indicatorStyle?: string | AntProps['indicatorStyle']
  onChange?: (event: { detail: { value: PickerValue[] } }) => void
}
