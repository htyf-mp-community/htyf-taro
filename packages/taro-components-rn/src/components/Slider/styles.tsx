import { StyleSheet } from 'react-native'

export default StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bar: {
    flex: 1,
    flexShrink: 1
  },
  info: {
    marginLeft: 12,
    minWidth: 36,
    textAlign: 'right',
  }
})
