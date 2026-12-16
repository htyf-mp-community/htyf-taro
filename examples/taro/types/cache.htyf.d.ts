import '@tarojs/taro'

declare module '@tarojs/taro' {
  namespace CacheManager {
    interface RequestRule extends Partial<RuleObject> { url: string | RegExp }
    interface RequestEvent {
      url: string
      method: string
      data?: unknown
      request(): Promise<request.SuccessCallbackResult>
    }
  }
  interface CacheManager {
    addRule(rule: string | RegExp | CacheManager.RequestRule | { rule: string | RegExp | CacheManager.RequestRule }): string
    addRules(rules: Array<string | RegExp | CacheManager.RequestRule> | { rules: Array<string | RegExp | CacheManager.RequestRule> }): string[]
    match(evt: CacheManager.RequestEvent | { evt: CacheManager.RequestEvent }): CacheManager.MatchResult | undefined
    on(event: 'request', handler: (evt: CacheManager.RequestEvent) => unknown): void
  }
  namespace request { interface SuccessCallbackResult<T = any> { fromCache?: boolean } }
  namespace getSetting { interface SuccessCallbackResult { fromCache?: boolean } }
  namespace login { interface SuccessCallbackResult { fromCache?: boolean } }
  interface TaroStatic {
    createCacheManager(options?: createCacheManager.Option): CacheManager
    checkSession(options?: checkSession.Option): Promise<TaroGeneral.CallbackResult & { fromCache?: boolean }>
  }
}
