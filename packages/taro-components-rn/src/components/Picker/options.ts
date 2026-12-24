// Taro identifies an option by its column index. Labels need not be unique.
export function options (items: any[] = [], rangeKey = '') {
  return items.map((item, index) => ({
    value: index,
    label: item && typeof item === 'object' ? item[rangeKey] : item
  }))
}
