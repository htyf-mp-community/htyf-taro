// Register through the Taro hook. The CLI supplies its own modifyAppConfig option.
module.exports = ctx => ctx.modifyAppConfig(({ appConfig: app }) => {
  const prefix = 'playground/pages/explore/charts/pages/'
  const pages = app.pages
  const groups = pages.filter(p => p.startsWith(prefix)).map(p => p.slice(0, p.lastIndexOf('/')))
  const roots = [...new Set(groups), 'playground/pages/explore/animate',
    'playground/pages/components/pages', 'playground/pages/apis/pages', 'playground/pages/demos']
  app.pages = pages.filter(page => !roots.some(root => page.startsWith(root + '/')))
  app.subPackages = roots.map(root => ({
    root,
    pages: pages.filter(page => page.startsWith(root + '/')).map(page => page.slice(root.length + 1))
  }))
  delete app.htyf
  app.requiredPrivateInfos = app.requiredPrivateInfos.filter(name => name !== 'getFuzzyLocation')
  app.permission = { 'scope.userLocation': { desc: '用于位置示例中展示当前位置和选择地点' } }
})
