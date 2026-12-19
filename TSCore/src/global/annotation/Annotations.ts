/** @internal */
const CLASS_NAME_SYMBOL = Symbol.for("tsCore:className")

/**
 * 获取类的规范名称
 *
 * 解析优先级：
 * 1. 优先读取类自身通过 `Object.prototype.hasOwnProperty` 挂载的 `Symbol.for("tsCore:className")`
 * 2. 其次兼容旧版 `Reflect.getMetadata("class:name", cls)`（仅在 `Reflect.getMetadata` 可用时读取）
 * 3. 最终回退至 `cls.name`
 *
 * @param cls - 目标类的构造函数（非函数类型将返回空字符串）
 * @returns 类的规范名称字符串；若无法解析则为空字符串 `""`
 */
function getMetaClassName(cls: unknown): string {
    if (typeof cls !== "function") return ""
    if (Object.prototype.hasOwnProperty.call(cls, CLASS_NAME_SYMBOL)) {
        const symName = (cls as unknown as Record<symbol, unknown>)[CLASS_NAME_SYMBOL]
        if (typeof symName === "string" && symName.length > 0) return symName
    }
    const reflectObj = typeof Reflect !== "undefined" ? (Reflect as { getMetadata?: (key: string, target: unknown) => unknown }) : undefined
    const meta = typeof reflectObj?.getMetadata === "function" ? reflectObj.getMetadata("class:name", cls) : undefined
    if (typeof meta === "string" && meta.length > 0) return meta
    return cls.name || ""
}

/**
 * 获取一个指定名称或类型的Bean实例。
 * @param name - Bean的名称或构造函数。
 * @returns T 返回指定的Bean实例。
 */
function getBean<T>(name?: string | { new(): T }): T {
    // @ts-ignore
    return tsCore.App.inst.getBean(name)
}

/**
 * Lazy 属性装饰器工厂
 * 用于延迟初始化类的属性，仅在属性值首次被访问时执行初始化
 * 初始化完成后属性会被固化为只读值（writable: false）
 *
 * ### 生效前提：
 * - 无特殊前提，任意类的属性均可使用
 *
 * @param {() => T} callback 一个无参数的回调函数，用于生成属性的值（this 指向类实例）
 */
function Lazy<T>(callback: () => T): any {
    return function (targetPrototype: any, propertyKey: string): PropertyDescriptor {
        return {
            configurable: false,
            get() {
                const bean = callback.call(this)
                Object.defineProperty(this, propertyKey, {
                    value: bean,
                    configurable: false,
                    writable: false
                })
                if (!bean) {
                    // @ts-ignore
                    tsCore.Log.warn(`[Lazy] Callback for property "${propertyKey}" returned null.`);
                }
                return bean
            }
        }
    }
}

/**
 * CallLater 方法装饰器
 * 延迟执行被装饰的方法，使其在当前逻辑帧结束后执行（复用 Laya.timer.callLater）
 *
 * ### 生效前提：
 * - 被装饰的必须是方法，不能是属性或其他类型
 *
 * @param targetPrototype 被装饰的类的原型
 * @param propertyKey 被装饰的方法的名称
 * @param descriptor 方法的属性描述符
 * @returns 返回修改后的属性描述符
 */
function CallLater(targetPrototype: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;
    descriptor.value = function (...args: any[]) {
        Laya.timer.callLater(this, originalMethod, args)
    }
    return descriptor;
}

/**
 * 检查目标对象是否仍然存活（未销毁）
 * @internal
 */
function isTargetAlive(target: unknown): boolean {
    if (!target || typeof target !== "object") return false
    if (typeof fgui !== "undefined" && target instanceof fgui.GObject) {
        return !target.isDisposed
    }
    if (typeof Laya !== "undefined" && target instanceof Laya.Node) {
        return !target.destroyed
    }
    const state = target as { isDisposed?: boolean; destroyed?: boolean }
    return state.isDisposed !== true && state.destroyed !== true
}

/**
 * CallDelay 方法装饰器工厂
 * 延迟执行被装饰的方法，使其在指定的毫秒数后执行（复用 Laya.timer.once）
 *
 * ### 生效前提：
 * - 被装饰的必须是方法，不能是属性或其他类型
 *
 * @param num 延迟的毫秒数；传入 RandomTimer 实例则每次执行时在 [min,max] 区间取随机延迟
 * @param clearBeforeCall 是否在调度前清除当前实例上该方法的未执行延迟回调（防重），默认 false
 * @returns 返回一个装饰器，用于装饰方法
 */
function CallDelay(num: number | RandomTimer, clearBeforeCall: boolean = false) {
    return function (_targetPrototype: unknown, _propertyKey: string, descriptor: PropertyDescriptor) {
        const originalMethod = descriptor.value as Function;
        const guardedMethod = function (this: unknown, ...args: unknown[]) {
            if (!isTargetAlive(this)) return;
            return originalMethod.apply(this, args);
        };
        descriptor.value = function (this: unknown, ...args: unknown[]) {
            const delay = typeof num !== "number" ? num.getNumber() : num;
            if (clearBeforeCall) {
                Laya.timer.clear(this, guardedMethod);
            }
            Laya.timer.once(delay, this, guardedMethod, args);
        };
        return descriptor;
    }
}

/**
 * CallDelayByFrame 方法装饰器工厂
 * 延迟执行被装饰的方法，使其在指定的帧数后执行（复用 Laya.timer.frameOnce）
 *
 * ### 生效前提：
 * - 被装饰的必须是方法，不能是属性或其他类型
 *
 * @param num 延迟的帧数；传入 RandomTimer 实例则每次执行时在 [min,max] 区间取随机帧数
 * @param clearBeforeCall 是否在调度前清除当前实例上该方法的未执行延迟回调（防重），默认 false
 * @returns 返回一个装饰器，用于装饰方法
 */
function CallDelayByFrame(num: number | RandomTimer, clearBeforeCall: boolean = false) {
    return function (_targetPrototype: unknown, _propertyKey: string, descriptor: PropertyDescriptor) {
        const originalMethod = descriptor.value as Function;
        const guardedMethod = function (this: unknown, ...args: unknown[]) {
            if (!isTargetAlive(this)) return;
            return originalMethod.apply(this, args);
        };
        descriptor.value = function (this: unknown, ...args: unknown[]) {
            const delay = typeof num !== "number" ? num.getNumber() : num;
            if (clearBeforeCall) {
                Laya.timer.clear(this, guardedMethod);
            }
            Laya.timer.frameOnce(delay, this, guardedMethod, args);
        };
        return descriptor;
    }
}


/**
 * AppMain 类装饰器
 * 设置应用程序的主类
 *
 * ### 生效前提：
 * - 需要在应用入口调用 runApplication()，主类才会被实例化并启动整个依赖注入流程
 *
 * @param value - 一个构造函数类型，用于创建实现IRunApplication接口的应用实例
 *                该构造函数可以接受任意数量和类型的参数
 */
function AppMain(value: { new(...args: any[]): IRunApplication }) {
    // @ts-ignore
    tsCore.App.appMainClass = value
}


/**
 * Component 类装饰器（装饰器工厂，支持直接 @Component 调用）
 * 用于创建和配置组件类，是依赖注入体系的核心入口
 *
 * ### 生效方式：
 * - 默认（不传或传空字符串）：应用启动时自动实例化，并以 "class:name 元数据 || 类名" 为 key
 *   注册进 Bean 池（首字母大写与小写两种形式同时注册）
 * - 传 `null`、`false` 或 `{isJoinBean:false}`：替换为代理类，不注册进 Bean 池、
 *   应用启动时也不会自动实例化；但手动 new 时仍会初始化 @Actions/@OnResize/@Timer* 等事件绑定
 * - 传 `{autoInit:false}`：启动时不自动实例化，但手动 new 的实例会注册进 Bean 池
 * - 传 `{createUi:"ui://..."}` 或 `{createUi:"res/layout/xxx.json"}` / `{createUi:"ViewName"}`：
 *   启动时保留现有 Bean 注册与生命周期，并按路径格式自动接入双 UI 框架创建实例（仅在 `autoInit !== false` 且 `isJoinBean !== false` 时生效）：
 *   - 以 `"ui://"` 或 `"//"` 开头：通过 `fgui.UIPackage.createObjectFromURL` 创建 FGUI 组件实例；
 *   - 其他路径或无路径注册标识（如 `"res/layout/mainView.json"` 或 `"MainView"`）：通过 `tsCore.UIFactory.createFromConfig` 创建 UIFactory 组件实例。
 *   **【前置强制要求】必须保证该类所使用的 UI 资源（FGUI 资源包或 UIFactory 布局配置/合包）在执行 `runApplication()` 前已经加载/注册完成，否则将直接抛出 Error 报错！**
 * - 多个组件按 `order` 升序创建，值越小越先初始化，默认 0
 *
 * ### 生效前提：
 * - 传入的 Bean 名称为空白字符串时不会报错，会自动回退为按类名注册
 *
 * @template T 限制为构造函数类型
 * @param {string | T | ComponentOptions} value - 组件标识符(Bean名称)、目标构造函数或组件配置
 *                                               （对象配置的所有字段均可省略，见 ComponentOptions）
 * @returns any 返回装饰后的类。
 */
function Component<T extends { new(...args: any[]): {} }>(value: string | false | T | ComponentOptions = "") {
    let decorator: any = function (classTarget: T) {
        if (value == null || value == false) {
            return proxyClass(classTarget)
        }
        let data: ComponentData = {classTarget: classTarget, key: ""}
        if (typeof value === "object") {
            Object.assign(data, value)
            value = classTarget
        }
        data.isJoinBean ??= true
        if (!data.isJoinBean) {
            return proxyClass(classTarget)
        }
        data.autoInit ??= true
        if (typeof value === "string" && value.trim().length > 0) {
            data.key = value
        } else if (!data.key) {
            data.key = getMetaClassName(classTarget)
            data.keyIgnoreCase = true
        }
        if (!data.autoInit) {
            return proxyClass(classTarget, typeof value === "string" ? value : data.key)
        }
        const proxiedClass = proxyClass(classTarget, data.key, Boolean(data.keyIgnoreCase))
        data.classTarget = proxiedClass
        beanClassComponent.push(data)
        return proxiedClass
    }
    if (value && typeof value == "function") {
        decorator = decorator(value)
    }
    return decorator
}

/**
 * Resource 属性装饰器（装饰器工厂，支持直接 @Resource 调用）
 * 自动解析并绑定 Bean 实例到类属性上
 * 首次访问属性时从全局 Bean 池查找，命中后将值固化到当前实例的同名属性上
 *
 * ### 支持以下写法：
 * - `@Resource`                         // 直接装饰属性，使用属性名作为 Bean 名称
 * - `@Resource()`                       // 与无括号写法等效
 * - `@Resource("customName")`           // 使用指定名称查找 Bean
 *
 * ### 生效前提：
 * - 目标属性必须有类型注解（依赖编译期 design:type 元数据，需启用 emitDecoratorMetadata），
 *   否则抛出 Error: "class type null"
 * - 待注入的 Bean 必须已注册进全局 Bean 池（通常由 @Component 或 App.addBean 注册），
 *   否则属性值为 undefined
 *
 * ### 注意事项：
 * - 找不到对应的 Bean 时不会抛异常，仅打印警告日志
 * - 默认以属性名（首字母小写约定）查找，与 @Component 默认注册的首字母双形式 Bean 匹配
 *
 * ### 示例代码：
 * ```
 * // 假设已经有一个组件类 MyService 并且已经被注册为 Bean
 *  @Component
 *  class MyService {
 *      sayHello() {
 *          console.log("Hello from MyService");
 *      }
 *  }
 *
 * // 使用 Resource 注入 MyService
 *  @Component
 *  class MyComponent {
 *      @Resource // 使用默认属性名 "myService" 查找 Bean
 *      private myService: MyService;
 *      init() {
 *          this.myService.sayHello(); // 输出：Hello from MyService
 *      }
 *  }
 *
 * // 或者自定义 Bean 名称
 *  @Component
 *  class MyCustomNamedComponent {
 *      @Resource("customName") // 使用指定名称 "customName" 查找 Bean
 *      private service: MyService;
 *  }
 * ```
 * @param args
 */
function Resource(...args: any[]): any {
    // 作为装饰器工厂调用 @Resource("name")
    if (args.length === 1 && typeof args[0] === 'string') {
        const name = args[0];
        return function (target: any, propertyKey: string) {
            return _Resource(name, target, propertyKey)
        };
    }
    // 作为直接装饰器调用 @Resource
    if (args.length >= 2 && typeof args[0] === 'object' && typeof args[1] === 'string') {
        const [targetPrototype, propertyKey] = args;
        return _Resource(undefined, targetPrototype, propertyKey)
    }
}

/**
 * @internal
 */
function _Resource(name: Nullable<string>, targetPrototype: any, propertyKey: string): PropertyDescriptor {
    const classTarget = Reflect.getMetadata("design:type", targetPrototype, propertyKey)
    if (classTarget) {
        return {
            configurable: true,
            get() {
                // 从bean池中获取指定的值 || 长度为0的字符串也会跳过
                const bean = getBean<any>(name || propertyKey)
                // 在类实例上定义属性，值为获取到底bean，以便后续调用
                Object.defineProperty(this, propertyKey, {
                    value: bean,
                    configurable: true,
                    writable: true
                })
                if (!bean) {
                    // @ts-ignore
                    tsCore.Log.warn(`[Resource] Failed to resolve bean for property "${propertyKey}".`);
                }
                return bean
            }
        }
    } else throw Error(`[@Resource] Property "${propertyKey}" on class "${getMetaClassName(targetPrototype?.constructor)}" is missing type metadata (design:type). Declare an explicit type for the property and make sure emitDecoratorMetadata is enabled in tsconfig.json`)
}

/**
 * BindThis 方法装饰器
 * 自动绑定类方法的 this 上下文到类实例，方法内的 this 不会因调用方式不同而改变
 * 首次访问时生成绑定后的函数并固化到类实例上
 *
 * ### 生效前提：
 * - 被装饰的必须是方法，不能是属性或其他类型
 *
 * @throws {TypeError} 如果装饰的不是方法，抛出类型错误
 */
function BindThis<T extends Function>(targetPrototype: any, propertyKey: string, descriptor: TypedPropertyDescriptor<T>) {
    // 检查descriptor是否存在且为函数，因为只有函数可以被此装饰器装饰
    if (!descriptor || (typeof descriptor.value !== 'function')) {
        throw new TypeError(`Only methods can be decorated with @BindThis. <${propertyKey}> is not a method!`);
    }
    return {
        configurable: true,
        get(this: T): T {
            // 将方法绑定到当前类实例，确保方法内的this指向正确
            const bound: T = descriptor.value!.bind(this)
            // 在类实例上定义属性，值为绑定后的函数，以便后续调用
            Object.defineProperty(this, propertyKey, {
                value: bound,
                configurable: true,
                writable: true
            })
            // 返回绑定后的函数
            return bound
        }
    }
}

/**
 * 绑定的类
 * 类名 -> 类 class
 *
 * @internal
 */
let beanClassComponent: ComponentData[] = []
/**
 * `@Bean` 工厂方法注册条目
 * @internal
 */
interface BeanFactoryEntry {
    key: string
    fun: Function
    keyIgnoreCase: boolean
    order: number
}

/**
 * 绑定的方法
 * 类名 -> 工厂方法注册条目
 * @internal
 */
let beanClassFunction = new Map<string, BeanFactoryEntry>()
/**
 * 绑定事件处理方法
 * @internal
 */
let beanActionsFunction: ActionsData[] = []
/**
 * 按原型分组的 @Actions 索引表（增量维护）
 * @internal
 */
const beanActionsProtoMap = new Map<object, ActionsData[]>()
/** @internal */
let beanActionsIndexedCount = 0
/**
 * 暂存延迟至 UI 构建完成后再注册的 @Actions 绑定数据（按实例索引）
 * @internal
 */
const pendingUIActions = new WeakMap<object, ActionsData[]>()
/**
 * 已完成 UI 延迟 @Actions 绑定的实例集合，防止重复注册
 * @internal
 */
const flushedUIActionInstances = new WeakSet<object>()
/**
 * 绑定监听事件处理方法
 * @internal
 */
let beanEventFunction: EventData[] = []
/**
 * 按原型分组的事件索引表（增量维护）
 * @internal
 */
const beanEventMap = new Map<object, EventData[]>()
/** @internal */
let beanEventIndexedCount = 0
/**
 * 记录每个 GObject 实例已绑定过事件的原型集合，防止多层构造链重复绑定
 * @internal
 */
const boundEventProtos = new WeakMap<fgui.GObject, Set<object>>()
/**
 * 列表渲染器处理方法列表
 * @internal
 */
let beanListRendererFunction: ListRendererData[] = []
/**
 * 按原型分组的列表渲染器索引表（增量维护）
 * @internal
 */
const beanListRendererMap = new Map<object, ListRendererData[]>()
/** @internal */
let beanListRendererIndexedCount = 0
/**
 * 记录每个 GObject 实例已绑定过列表渲染器的原型集合，防止重复绑定
 * @internal
 */
const boundListRendererProtos = new WeakMap<fgui.GObject, Set<object>>()
/**
 * 实例级销毁清理回调集合（如 @ListRenderer 的 Laya.Handler 回收）
 * @internal
 */
const instanceDisposeCleanups = new WeakMap<object, (() => void)[]>()
/**
 * 已挂载 dispose 清理包装的原型集合
 * @internal
 */
const disposeHookedProtos = new WeakSet<object>()
/**
 * 绑定监听resize事件处理方法
 * @internal
 */
let beanResizeFunction: ResizeData[] = []
/**
 * 按原型分组的 @OnResize 索引表（增量维护）
 * @internal
 */
const beanResizeProtoMap = new Map<object, ResizeData[]>()
/** @internal */
let beanResizeIndexedCount = 0
/**
 * 按原型分组的 @TimerLoop / @TimerFrameLoop 任务索引表（增量维护）
 * @internal
 */
// @ts-ignore
const regTaskProtoMap = new Map<object, tsCore.TaskHandler[]>()
/** @internal */
let regTaskIndexedCount = 0
/**
 * 记录每个 Bean 实例已完成 initBean 绑定的原型集合，防止多层构造或重复调用重复绑定
 * @internal
 */
const initializedBeanProtos = new WeakMap<object, Set<object>>()
/**
 * 监听依赖注入整个生命周期
 * @internal
 */
// @ts-ignore
let appRunListeners: tsCore.IAppRunListener[] = []
/**
 * 资源准备好后立即执行
 */
let readyFunction: Nullable<Map<any, Function[]>>

/**
 * Ready 方法装饰器
 * 被注解的方法会在所有 Bean 都初始化完成、应用完全启动后才被调用，
 * 适用于需要访问完整应用上下文的初始化逻辑，且整个生命周期内只会执行一次
 *
 * ### 生效前提：
 * - 所在类必须由框架自动实例化才会触发（即被 @Component 默认方式管理，或作为 @AppMain 主类）
 * - 被装饰的必须是方法，不能是属性或其他类型
 */
function Ready(target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    if (!descriptor || (typeof descriptor.value !== 'function')) {
        throw new TypeError(`Only methods can be decorated with @Ready. <${propertyKey}> is not a method!`);
    }
    readyFunction ??= new Map()
    const values = readyFunction.getOrDefault(target, [])
    values.push(descriptor.value)
    readyFunction.set(target, values)
}

/**
 * Bean 方法装饰器（支持无参、自定义名称或 BeanOptions 配置）
 * 标记类方法为返回 Bean 实例的工厂方法
 * 应用启动（runApplication）时按 `order` 升序调用一次，返回值以指定 key 注册进全局 Bean 池，
 * 可通过 getBean("方法名") 或 @Resource 获取
 *
 * ### 支持以下写法：
 * - `@Bean`                                    // 按方法名注册，keyIgnoreCase: false，order: 0
 * - `@Bean()`                                  // 与无参 @Bean 等效
 * - `@Bean("customName")`                      // 使用自定义 Bean 名称注册
 * - `@Bean({ name, keyIgnoreCase, order })`    // 完整配置选项
 *
 * ### 生效前提：
 * - 被装饰的必须是方法，不能是属性或其他类型
 * - 方法必须声明**显式的返回类型**（依赖编译期 returntype 元数据，需启用 emitDecoratorMetadata），
 *   否则抛出 Error
 */
function Bean(target: any, propertyKey: string, descriptor: PropertyDescriptor): void;
function Bean(nameOrOptions?: string | BeanOptions): MethodDecorator;
function Bean(targetOrOptions?: unknown, propertyKey?: string, descriptor?: PropertyDescriptor): MethodDecorator | void {
    const registerFactory = (
        target: object,
        propKey: string | symbol,
        desc: PropertyDescriptor,
        customKey: string,
        keyIgnoreCase: boolean,
        order: number
    ): void => {
        const keyStr = String(propKey)
        if (!desc || (typeof desc.value !== 'function')) {
            throw new TypeError(`Only methods can be decorated with @Bean. <${keyStr}> is not a method!`);
        }
        const returnTarget = Reflect.getMetadata("design:returntype", target, propKey)
        if (returnTarget) {
            beanClassFunction.set(customKey, {
                key: customKey,
                fun: desc.value,
                keyIgnoreCase,
                order
            })
        } else {
            throw Error(`[@Bean] Method "${keyStr}" on class "${getMetaClassName((target as { constructor?: unknown })?.constructor)}" is missing return type metadata (design:returntype). Declare an explicit return type for the method and make sure emitDecoratorMetadata is enabled in tsconfig.json`)
        }
    }

    if (typeof propertyKey === "string" && descriptor !== undefined) {
        registerFactory(targetOrOptions as object, propertyKey, descriptor, propertyKey, false, 0)
        return
    }

    return function (target: object, propKey: string | symbol, desc: PropertyDescriptor): void {
        const propName = String(propKey)
        let customKey = propName
        let keyIgnoreCase = false
        let order = 0
        if (typeof targetOrOptions === "string") {
            if (targetOrOptions.length > 0) {
                customKey = targetOrOptions
            }
        } else if (targetOrOptions && typeof targetOrOptions === "object") {
            const opts = targetOrOptions as BeanOptions
            customKey = opts.name || propName
            keyIgnoreCase = Boolean(opts.keyIgnoreCase)
            order = opts.order ?? 0
        }
        registerFactory(target, propKey, desc, customKey, keyIgnoreCase, order)
    }
}

/**
 * 注册事件监听方法
 *
 * 该装饰器用于将方法注册为事件监听器，当指定事件触发时会调用被装饰的方法
 * 事件处理方法会被添加到全局事件函数列表中，并根据配置的分组和优先级执行
 *
 * ### 支持以下写法：
 * - `@Actions("eventName")`                            // 使用事件名称注册监听器
 * - `@Actions("eventName", "groupName")`               // 指定事件名称和分组
 * - `@Actions("eventName", "groupName", 200)`          // 指定事件名称、分组和执行优先级
 * - `@Actions("eventName", { defer: true })`           // UI 组件延后至构建完成后再注册
 * - `@Actions("eventName", { group: "g", order: 200, defer: true })`
 * - `@Actions("eventName", "groupName", 200, true)`    // 第 4 参数指定是否延后至 UI 构建完成
 *
 * ### 使用说明：
 * - 该装饰器只能用在被 `@Component` 注解管理的类中。
 * - 该装饰器只能用在方法上，被装饰的方法会作为事件处理函数
 * - `order` 参数控制执行顺序，值越大越后执行，默认值为 100
 * - 默认与既有行为一致：在组件 `initBean` 时（自动实例化后或代理类 `constructor` 内）立即注册；
 * - 对继承自 `fgui.GObject` 的 UI 组件，传入 `defer: true` 可延后至 UI 构建完成（`constructFromResource` / `Window.onInit` / `UIFactory.onNodeConstructed`）后再注册，避免 UI 节点未就绪时提前触发回调
 *
 * ### 注意事项：
 * - 被装饰的必须是方法，不能是属性或其他类型
 * - 事件监听器在组件实例化时按类名匹配注册，因此必须配合 @Component 使用才会生效
 *
 * ### 示例代码：
 * ```
 * @Component
 * class MyComponent {
 *   // 注册事件监听器，监听自定义事件
 *   @Actions("myCustomEvent")
 *   onMyEvent(data: any) {
 *     console.log("事件触发，数据:", data);
 *   }
 *
 *   // 带分组和优先级的事件监听器
 *   @Actions("gameStart", "game", 150)
 *   onGameStart() {
 *     console.log("游戏开始处理逻辑");
 *   }
 * }
 * ```
 * @param {number | string} action 事件名称或标识符，用于指定监听的事件类型
 * @param {string | ActionsOptions} groupOrOptions 可选参数，事件分组名称或配置对象（包含 group/order/defer）
 * @param {number} order 可选参数，执行优先级，数值越大越晚执行，默认为 100
 * @param {boolean} defer 可选参数，是否延后至 UI 构建完成后再注册（仅对 fgui.GObject 子类生效，默认 false）
 */
function Actions(action: number | string, group?: string, order?: number, defer?: boolean): (targetPrototype: any, propertyKey: string, descriptor: PropertyDescriptor) => void;
function Actions(action: number | string, options?: ActionsOptions): (targetPrototype: any, propertyKey: string, descriptor: PropertyDescriptor) => void;
function Actions(action: number | string, groupOrOptions?: string | ActionsOptions, order?: number, defer?: boolean) {
    let group: Nullable<string>
    let finalOrder = order
    let finalDefer = defer
    if (groupOrOptions && typeof groupOrOptions === "object") {
        group = groupOrOptions.group
        finalOrder = groupOrOptions.order
        finalDefer = groupOrOptions.defer
    } else {
        group = groupOrOptions
    }
    return function (targetPrototype: any, propertyKey: string, descriptor: PropertyDescriptor) {
        if (!descriptor || (typeof descriptor.value !== 'function')) {
            throw new TypeError(`Only methods can be decorated with @Actions. <${propertyKey}> is not a method!`);
        }
        const targetClass = targetPrototype.constructor
        const className = getMetaClassName(targetClass)
        const fun = descriptor.value
        beanActionsFunction.push({className, targetClass, targetProto: targetPrototype, fun, action, group, order: finalOrder, defer: finalDefer})
    }
}

/**
 * OnResize 方法装饰器
 * 监听屏幕大小变化（Laya.Event.RESIZE），屏幕尺寸改变时自动调用被装饰的方法
 *
 * ### 生效前提：
 * - 只能用在被 `@Component` 注解管理的类中（组件实例化时按类名匹配注册）
 * - 被装饰的必须是方法，不能是属性或其他类型
 */
function OnResize(targetPrototype: any, propertyKey: string, descriptor: PropertyDescriptor) {
    if (!descriptor || (typeof descriptor.value !== 'function')) {
        throw new TypeError(`Only methods can be decorated with @OnResize. <${propertyKey}> is not a method!`);
    }
    const targetClass = targetPrototype.constructor
    const className = getMetaClassName(targetClass)
    beanResizeFunction.push({className, targetClass, targetProto: targetPrototype, fun: descriptor.value})
}

/**
 * ClickOn 方法装饰器（装饰器工厂，支持直接 @ClickOn 调用）
 * 在FGUI的GObject上注册点击事件 Laya.Event.CLICK 监听，将事件委托给被装饰的方法处理
 * 可指定子节点名称或点号分隔的嵌套路径，将点击事件绑定到指定子组件上
 *
 * ### 生效前提：
 * - 被装饰的类必须继承自 fgui.GObject（或其子类），否则装饰器不生效（仅输出 debug 日志）
 * - 同时支持 FGUI 二进制包（`constructFromResource` / `Window.onInit`）与 `UIFactory` 布局构建（容器 `onConstruct` 后及叶子节点构建完成时自动绑定）
 * - 被装饰的必须是方法，不能是属性或其他类型
 *
 * @param childName 子节点名称或点号分隔的嵌套路径（如 `"header.closeBtn"`），可选
 * @param args 附加参数，可选
 */
function ClickOn(): MethodDecorator;
function ClickOn(childName: string, args?: unknown[]): MethodDecorator;
function ClickOn(targetPrototype: Object, propertyKey: string | symbol, descriptor: PropertyDescriptor): void;
function ClickOn(childName?: string | Object, args?: unknown[] | string | symbol, _descriptor?: PropertyDescriptor): any {
    // 作为无参装饰器工厂调用 @ClickOn()（绑定到当前组件实例自身）
    if (arguments.length === 0 || (arguments.length === 1 && arguments[0] === undefined)) {
        return EventOn(Laya.Event.CLICK)
    }
    // 作为装饰器工厂调用 @ClickOn("name") 或者  @ClickOn("name", [1,2])
    if (
        (arguments.length == 1 && typeof arguments[0] === 'string') ||
        (arguments.length == 2 && typeof arguments[0] === 'string' && Array.isArray(arguments[1]))
    ) {
        return EventOn(Laya.Event.CLICK, childName as string, args as unknown[])
    }
    // 作为直接装饰器调用 @ClickOn
    if (arguments.length > 2 && typeof arguments[0] === 'object' && typeof arguments[1] === 'string') {
        const [targetPrototype, propertyKey, descriptor] = arguments;
        _eventOn(targetPrototype, propertyKey, descriptor, Laya.Event.CLICK)
        return
    }
    throw new TypeError(`[@ClickOn] Invalid decorator arguments: expected @ClickOn, @ClickOn(), or @ClickOn(childName, args?)`)
}

/**
 * EventOn 方法装饰器工厂
 * 通用事件监听装饰器，为 FGUI 的 GObject 或 Controller 动态添加任意类型的事件监听（区别于 ClickOn 仅限点击）
 *
 * ### 生效前提：
 * - 被装饰的类必须继承自 fgui.GObject（或其子类），否则装饰器不生效（仅输出 debug 日志）
 * - 同时支持 FGUI 二进制包（`constructFromResource` / `Window.onInit`）与 `UIFactory` 布局构建（容器 `onConstruct` 后及叶子节点构建完成时自动绑定）
 * - 被装饰的必须是方法，不能是属性或其他类型
 *
 * @param eventName 要监听的事件名称
 * @param childName 子节点或控制器名称，或点号分隔的嵌套路径（如 `"tabCtrl"`、`"header.closeBtn"`、`"slideCardContainer.transPageCtrl"`），可选
 * @param args 附加参数，可选
 */
function EventOn(eventName: string, childName?: string, args?: any[]): any {
    return function (targetPrototype: any, propertyKey: string, descriptor: PropertyDescriptor) {
        _eventOn(targetPrototype, propertyKey, descriptor, eventName, childName, args)
    }
}

/**
 * @internal
 */
function _eventOn(targetPrototype: any, propertyKey: string, descriptor: PropertyDescriptor, eventName: string, childName?: string, args?: any[], filter?: StateFilter) {
    if (!descriptor || (typeof descriptor.value !== 'function')) {
        throw new TypeError(`Only methods can be decorated with @EventOn. <${propertyKey}> is not a method!`);
    }
    // 确保目标是一个FGUI的GObject实例
    if (targetPrototype instanceof fgui.GObject) {
        const className = getMetaClassName(targetPrototype.constructor)
        const fun = descriptor.value
        // 将事件处理信息推送到全局列表中
        beanEventFunction.push({target: targetPrototype, className, fun, eventName, childName, args, filter})
        // 兼容未显式调用 runApplication() 的 UIFactory 独立使用场景
        // @ts-ignore
        if (typeof tsCore !== "undefined" && tsCore.UIFactory && !tsCore.UIFactory.onNodeConstructed) {
            // @ts-ignore
            tsCore.UIFactory.onNodeConstructed = bindUIFactoryNodeEvents
        }
    } else {
        // 如果目标不是FGUI的GObject实例，输出调试日志
        // @ts-ignore
        tsCore.Log.debug("[click] Can only be used in fgui.GObject = " + targetPrototype)
    }
}


/**
 * 幂等刷新暂存的 UI 延迟 @Actions 监听
 * @internal
 */
function flushDeferredUIActions(target: object): void {
    if (flushedUIActionInstances.has(target)) return
    flushedUIActionInstances.add(target)
    const pending = pendingUIActions.get(target)
    if (!pending || pending.length === 0) return
    pendingUIActions.delete(target)
    pending.forEach((actionData: ActionsData) => {
        // @ts-ignore
        tsCore.App.inst.regAction(actionData.action, target, actionData.fun, actionData.group || tsCore.App.GAME_GROUP, actionData.order)
    })
}

/**
 * 增量构建按原型分组的 @Actions 索引表
 * @internal
 */
function getBeanActionsProtoMap(): Map<object, ActionsData[]> {
    while (beanActionsIndexedCount < beanActionsFunction.length) {
        const data = beanActionsFunction[beanActionsIndexedCount++]
        const proto = data.targetProto ?? data.targetClass?.prototype
        if (!proto) continue
        let list = beanActionsProtoMap.get(proto)
        if (!list) {
            list = []
            beanActionsProtoMap.set(proto, list)
        }
        list.push(data)
    }
    return beanActionsProtoMap
}

/**
 * 增量构建按原型分组的 @OnResize 索引表
 * @internal
 */
function getBeanResizeProtoMap(): Map<object, ResizeData[]> {
    while (beanResizeIndexedCount < beanResizeFunction.length) {
        const data = beanResizeFunction[beanResizeIndexedCount++]
        const proto = data.targetProto ?? data.targetClass?.prototype
        if (!proto) continue
        let list = beanResizeProtoMap.get(proto)
        if (!list) {
            list = []
            beanResizeProtoMap.set(proto, list)
        }
        list.push(data)
    }
    return beanResizeProtoMap
}

/**
 * 增量构建按原型分组的 @TimerLoop / @TimerFrameLoop 任务索引表
 * @internal
 */
// @ts-ignore
function getRegTaskProtoMap(): Map<object, tsCore.TaskHandler[]> {
    // @ts-ignore
    const tasks = tsCore.TimerKit.REG_TASK
    while (regTaskIndexedCount < tasks.length) {
        const task = tasks[regTaskIndexedCount++]
        const proto = task?.targetClassProperty as Nullable<object>
        if (!proto || task.target != null) continue
        let list = regTaskProtoMap.get(proto)
        if (!list) {
            list = []
            regTaskProtoMap.set(proto, list)
        }
        list.push(task)
    }
    return regTaskProtoMap
}

/**
 * @internal
 */
function initBean(target: any, _name: string) {
    if (!target || typeof target !== "object") return
    let boundProtos = initializedBeanProtos.get(target)
    if (!boundProtos) {
        boundProtos = new Set<object>()
        initializedBeanProtos.set(target, boundProtos)
    }

    const gObjectProto = typeof fgui !== "undefined" ? fgui.GObject.prototype : null
    const protos: object[] = []
    let proto: Nullable<object> = Object.getPrototypeOf(target)
    while (proto && proto !== gObjectProto && proto !== Object.prototype) {
        protos.push(proto)
        proto = Object.getPrototypeOf(proto)
    }
    protos.reverse()

    const isGObject = typeof fgui !== "undefined" && target instanceof fgui.GObject
    const alreadyFlushed = flushedUIActionInstances.has(target)
    const actionsMap = getBeanActionsProtoMap()
    const resizeMap = getBeanResizeProtoMap()
    const taskMap = getRegTaskProtoMap()

    for (const p of protos) {
        if (boundProtos.has(p)) continue
        boundProtos.add(p)

        const actions = actionsMap.get(p)
        if (actions) {
            for (const actionData of actions) {
                if (actionData.defer === true && isGObject && !alreadyFlushed) {
                    let list = pendingUIActions.get(target)
                    if (!list) {
                        list = []
                        pendingUIActions.set(target, list)
                    }
                    list.push(actionData)
                } else {
                    // @ts-ignore
                    tsCore.App.inst.regAction(actionData.action, target, actionData.fun, actionData.group || tsCore.App.GAME_GROUP, actionData.order)
                }
            }
        }

        const resizes = resizeMap.get(p)
        if (resizes) {
            for (const data of resizes) {
                // @ts-ignore
                tsCore.App.inst.regOnResize(target, data.fun)
            }
        }

        const tasks = taskMap.get(p)
        if (tasks) {
            for (const t of tasks) {
                const ta = t.copy()
                ta.target = target
                // @ts-ignore
                tsCore.TimerKit.addTask(ta)
            }
        }
    }
}


/**
 * 增量构建按原型分组的事件映射表
 * @internal
 */
function getBeanEventMap(): Map<object, EventData[]> {
    while (beanEventIndexedCount < beanEventFunction.length) {
        const data = beanEventFunction[beanEventIndexedCount++]
        if (!data.target) continue
        let list = beanEventMap.get(data.target)
        if (!list) {
            list = []
            beanEventMap.set(data.target, list)
        }
        list.push(data)
    }
    return beanEventMap
}

/**
 * 实例级幂等绑定指定原型层级的事件，避免多层继承或多次构建重复注册
 * @internal
 */
function bindPrototypeEvents(proto: object, target: fgui.GObject, events: EventData[]): void {
    let boundSet = boundEventProtos.get(target)
    if (boundSet && boundSet.has(proto)) return
    if (!boundSet) {
        boundSet = new Set<object>()
        boundEventProtos.set(target, boundSet)
    }
    boundSet.add(proto)
    proxyComponentEvent(events, target)
}

/**
 * 增量构建按原型分组的列表渲染器映射表
 * @internal
 */
function getBeanListRendererMap(): Map<object, ListRendererData[]> {
    while (beanListRendererIndexedCount < beanListRendererFunction.length) {
        const data = beanListRendererFunction[beanListRendererIndexedCount++]
        if (!data.target) continue
        let list = beanListRendererMap.get(data.target)
        if (!list) {
            list = []
            beanListRendererMap.set(data.target, list)
        }
        list.push(data)
    }
    return beanListRendererMap
}

/**
 * 执行并清空指定实例登记的销毁清理回调
 * @internal
 */
function runInstanceDisposeCleanups(instance: object): void {
    const cleanups = instanceDisposeCleanups.get(instance)
    if (!cleanups || cleanups.length === 0) return
    instanceDisposeCleanups.delete(instance)
    for (const cleanup of cleanups) {
        cleanup()
    }
}

/**
 * 确保给定原型链上幂等挂载了 dispose 清理钩子（覆盖未标注 @Component 的 View/GComponent 实例）
 * @internal
 */
function ensureProtoDisposeCleanupHook(proto: Nullable<object>): void {
    if (!proto || proto === Object.prototype) return
    let cursor: Nullable<object> = proto
    while (cursor && cursor !== Object.prototype) {
        if (disposeHookedProtos.has(cursor)) return
        cursor = Object.getPrototypeOf(cursor)
    }
    const originalDispose = (proto as Record<string, unknown>)["dispose"]
    Object.defineProperty(proto, "dispose", {
        configurable: true,
        writable: true,
        value: function (this: object, ...args: unknown[]): unknown {
            runInstanceDisposeCleanups(this)
            if (typeof originalDispose === "function") {
                return (originalDispose as (...a: unknown[]) => unknown).apply(this, args)
            }
            return undefined
        }
    })
    disposeHookedProtos.add(proto)
}

/**
 * 登记实例级销毁清理回调并确保原型链 dispose 已挂钩
 * @internal
 */
function registerInstanceDisposeCleanup(instance: object, cleanup: () => void): void {
    let cleanups = instanceDisposeCleanups.get(instance)
    if (!cleanups) {
        cleanups = []
        instanceDisposeCleanups.set(instance, cleanups)
    }
    cleanups.push(cleanup)
    ensureProtoDisposeCleanupHook(Object.getPrototypeOf(instance))
}

/**
 * 实例级幂等绑定指定原型层级的 @ListProvider（可选）与 @ListRenderer 列表钩子
 * 绑定顺序：先挂载 itemProvider，再挂载 itemRenderer，最后当 numItems > 0 时触发一次补刷
 * @internal
 */
function bindPrototypeListRenderers(proto: object, target: fgui.GObject, renderers: ListRendererData[]): void {
    let boundSet = boundListRendererProtos.get(target)
    if (boundSet && boundSet.has(proto)) return
    if (!boundSet) {
        boundSet = new Set<object>()
        boundListRendererProtos.set(target, boundSet)
    }
    boundSet.add(proto)

    const ordered = [
        ...renderers.filter(item => item.kind === "provider"),
        ...renderers.filter(item => item.kind !== "provider")
    ]
    const listsToRefresh = new Set<fgui.GList>()
    const providerBoundLists = new Set<fgui.GList>()

    for (const data of ordered) {
        const isProvider = data.kind === "provider"
        const decoName = isProvider ? "@ListProvider" : "@ListRenderer"
        const resolved = data.listPath
            ? (target instanceof fgui.GComponent ? findEventTarget(target, data.listPath) : null)
            : target
        if (!(resolved instanceof fgui.GList)) {
            // @ts-ignore
            tsCore.Log.warn(`[${decoName}] Target "${data.listPath || "self"}" is missing or not a fgui.GList on "${getMetaClassName(target.constructor)}"`)
            continue
        }
        const list = resolved
        const handler = Laya.Handler.create(target, data.fun, undefined, false)
        if (isProvider) {
            list.itemProvider = handler
            providerBoundLists.add(list)
        } else {
            list.itemRenderer = handler
        }
        if (list.numItems > 0) {
            listsToRefresh.add(list)
        }
        registerInstanceDisposeCleanup(target, () => {
            if (isProvider) {
                if (list.itemProvider === handler) {
                    (list as { itemProvider: Nullable<Laya.Handler> }).itemProvider = null
                }
            } else if (list.itemRenderer === handler) {
                (list as { itemRenderer: Nullable<Laya.Handler> }).itemRenderer = null
            }
            handler.recover()
        })
    }

    listsToRefresh.forEach(list => {
        const len = list.numItems
        if (len > 0) {
            if (list.virtual) {
                list.refreshVirtualList()
            } else {
                if (providerBoundLists.has(list)) {
                    list.numItems = 0
                }
                list.numItems = len
            }
        }
    })
}

/**
 * 为 UIFactory 构建完成的 GObject 沿原型链向上逐层绑定 @ClickOn / @EventOn / @OnState / @OnListItemClick / @ListProvider / @ListRenderer
 * @internal
 */
function bindUIFactoryNodeEvents(node: fgui.GObject): void {
    flushDeferredUIActions(node)
    const eventMap = getBeanEventMap()
    const rendererMap = getBeanListRendererMap()
    if (eventMap.size === 0 && rendererMap.size === 0) return
    let proto: Nullable<object> = Object.getPrototypeOf(node)
    while (proto && proto !== fgui.GObject.prototype && proto !== Object.prototype) {
        const events = eventMap.get(proto)
        if (events) {
            bindPrototypeEvents(proto, node, events)
        }
        const renderers = rendererMap.get(proto)
        if (renderers) {
            bindPrototypeListRenderers(proto, node, renderers)
        }
        proto = Object.getPrototypeOf(proto)
    }
}

/**
 * 在容器组件中查找事件目标（支持直接子节点、控制器及 "." 分隔的嵌套子节点或嵌套控制器）
 * @internal
 */
function findEventTarget(root: fgui.GComponent, path: string): Nullable<fgui.GObject | fgui.Controller> {
    const direct = root.getChild(path) || root.getController(path)
    if (direct) return direct
    const dotIdx = path.lastIndexOf(".")
    if (dotIdx === -1) return null
    const child = root.getChildByPath(path)
    if (child) return child
    const parent = root.getChildByPath(path.substring(0, dotIdx))
    if (parent instanceof fgui.GComponent) {
        return parent.getController(path.substring(dotIdx + 1))
    }
    return null
}

/**
 * 为指定事件目标绑定事件监听，按需应用 @OnState 过滤谓词
 * @internal
 */
function bindTargetEvent(eventTarget: fgui.GObject | fgui.Controller, target: fgui.GObject, data: EventData): void {
    const filter = data.filter
    if (filter === undefined) {
        eventTarget.on(data.eventName, target, data.fun, data.args)
        return
    }
    const wrapped = function (this: fgui.GObject, ...evtArgs: unknown[]): void {
        if (typeof filter === "number") {
            if ((eventTarget as { selectedIndex?: number }).selectedIndex !== filter) return
        } else if (typeof filter === "boolean") {
            if ((eventTarget as { selected?: boolean }).selected !== filter) return
        } else if (typeof filter === "function") {
            if (!filter.call(this, eventTarget, ...evtArgs)) return
        }
        data.fun.apply(this, evtArgs)
    }
    eventTarget.on(data.eventName, target, wrapped, data.args)
}

/**
 * 代理组件事件
 *
 * 此函数用于遍历事件数据数组，并为每个事件数据绑定相应的事件处理函数
 * 它主要通过检查事件数据中的子组件名称来决定是为子组件/控制器还是当前组件绑定事件
 *
 * @param events 事件数据数组，包含了需要绑定的事件信息
 * @param target 当前组件
 * @internal
 */
function proxyComponentEvent(events: EventData[], target: fgui.GObject) {
    // 遍历每个事件数据项
    events.forEach((data: EventData) => {
        // 检查事件数据中是否包含子组件或控制器名称
        if (data.childName) {
            const eventTarget = target instanceof fgui.GComponent
                ? findEventTarget(target, data.childName)
                : null
            if (eventTarget) bindTargetEvent(eventTarget, target, data)
            else {
                // 如果未找到目标子节点或控制器，则输出调试日志
                // @ts-ignore
                tsCore.Log.debug(`[${data.eventName}] not find child or controller name = ${data.childName}`)
            }
        } else {
            // 如果事件数据中不包含子组件名称，则直接为当前组件绑定事件处理函数
            bindTargetEvent(target, target, data)
        }
    })
}

/** @internal */
interface ClassProxyEnhancer {
    enhanceProto?: (classTarget: Constructor, proto: object, enhancedSet: WeakSet<object>) => void
    onConstruct?: (instance: object, classTarget: Constructor) => void
}

/** @internal */
const classProxyEnhancers: ClassProxyEnhancer[] = []

/** @internal */
const enhancedProtosByEnhancer = new WeakMap<ClassProxyEnhancer, WeakSet<object>>()

/** @internal */
function registerProxyEnhancer(enhancer: ClassProxyEnhancer): void {
    classProxyEnhancers.push(enhancer)
}

/**
 * 沿原型链检查祖先原型是否已被同一增强器处理
 * @internal
 */
function isAncestorProtoEnhanced(proto: object, enhancedSet: WeakSet<object>): boolean {
    let parent: Nullable<object> = Object.getPrototypeOf(proto)
    while (parent) {
        if (enhancedSet.has(parent)) return true
        parent = Object.getPrototypeOf(parent)
    }
    return false
}

// 销毁清理增强器：在 destroy / dispose 时自动注销框架事件与 Resize 回调
registerProxyEnhancer({
    enhanceProto(_classTarget: Constructor, proto: object, enhancedSet: WeakSet<object>): void {
        for (const methodName of ["destroy", "dispose"] as const) {
            if (!Object.prototype.hasOwnProperty.call(proto, methodName) && isAncestorProtoEnhanced(proto, enhancedSet)) {
                continue
            }
            const originalMethod = (proto as Record<string, unknown>)[methodName]
            Object.defineProperty(proto, methodName, {
                configurable: true,
                writable: true,
                value: function (this: object, ...args: unknown[]): unknown {
                    pendingUIActions.delete(this)
                    runInstanceDisposeCleanups(this)
                    // @ts-ignore
                    if (typeof tsCore !== "undefined" && tsCore.App && tsCore.App.inst) {
                        // @ts-ignore
                        tsCore.App.inst.removeTargetAll(this)
                        // @ts-ignore
                        tsCore.App.inst.removeOnResize(this)
                    }
                    if (typeof originalMethod === "function") {
                        return (originalMethod as (...a: unknown[]) => unknown).apply(this, args)
                    }
                    return undefined
                }
            })
        }
    }
})

// FGUI/UIFactory 生命周期增强器：触发延迟 @Actions 并兜底挂载 UIFactory 节点构造钩子
registerProxyEnhancer({
    enhanceProto(classTarget: Constructor, proto: object, enhancedSet: WeakSet<object>): void {
        if (typeof fgui === "undefined" || !(classTarget.prototype instanceof fgui.GObject)) {
            return
        }
        const hookName = fgui.Window.prototype.isPrototypeOf(proto) ? "onInit" : "constructFromResource"
        if (!Object.prototype.hasOwnProperty.call(proto, hookName) && isAncestorProtoEnhanced(proto, enhancedSet)) {
            return
        }
        const originalHook = (proto as Record<string, unknown>)[hookName]
        Object.defineProperty(proto, hookName, {
            configurable: true,
            writable: true,
            value: function (this: object, ...args: unknown[]): unknown {
                const res = typeof originalHook === "function"
                    ? (originalHook as (...a: unknown[]) => unknown).apply(this, args)
                    : undefined
                flushDeferredUIActions(this)
                return res
            }
        })
    },
    onConstruct(instance: object): void {
        if (typeof fgui !== "undefined" && instance instanceof fgui.GObject) {
            // 兼容未显式调用 runApplication() 的 UIFactory 独立使用场景
            // @ts-ignore
            if (typeof tsCore !== "undefined" && tsCore.UIFactory && !tsCore.UIFactory.onNodeConstructed) {
                // @ts-ignore
                tsCore.UIFactory.onNodeConstructed = bindUIFactoryNodeEvents
            }
        }
    }
})

/**
 * 包装成代理类
 * @param classTarget 目标类构造函数
 * @param beanName 如果传入 将会被缓存到bean集合中 否则不存
 * @param keyIgnoreCase 注册 Bean 时是否同时注册首字母大小写双形式，默认 true
 * @internal
 */
function proxyClass<T extends Constructor>(classTarget: T, beanName?: string, keyIgnoreCase: boolean = true): T {
    const proto = classTarget.prototype as object
    Object.defineProperty(proto, "isBean", {
        configurable: true,
        get(): boolean {
            return beanName != null
        }
    })

    for (const enhancer of classProxyEnhancers) {
        let enhancedSet = enhancedProtosByEnhancer.get(enhancer)
        if (!enhancedSet) {
            enhancedSet = new WeakSet<object>()
            enhancedProtosByEnhancer.set(enhancer, enhancedSet)
        }
        if (enhancedSet.has(proto)) continue
        enhancer.enhanceProto?.(classTarget, proto, enhancedSet)
        enhancedSet.add(proto)
    }

    return new Proxy(classTarget, {
        construct(target, args, newTarget): object {
            const instance = Reflect.construct(target, args, newTarget) as object
            for (const enhancer of classProxyEnhancers) {
                enhancer.onConstruct?.(instance, target)
            }
            const name = getMetaClassName(target)
            initBean(instance, name)
            if (beanName != null) {
                const regKey = beanName || name
                // @ts-ignore
                if (!tsCore.App.inst.hasBean(regKey)) {
                    if (keyIgnoreCase) {
                        addBeanIgnoreCase(regKey, instance)
                    } else {
                        // @ts-ignore
                        tsCore.App.inst.addBean(regKey, instance)
                    }
                }
            }
            return instance
        }
    })
}

function addAppRunListeners(
    // @ts-ignore
    ...args: tsCore.IAppRunListener[]
) {
    appRunListeners.push(...args)
}

/**
 * 运行应用程序，并初始化所有Bean实例。
 * @param classTarget - 应用程序主类的构造函数。
 */
function runApplication<T>(classTarget?: { new(...args: any[]): T }): T {
    // 通知开始初始化
    appRunListeners.forEach(listener => listener.onStartInitialize?.());

    const eventMap = getBeanEventMap()
    const rendererMap = getBeanListRendererMap()
    const uiProtos = new Set<object>([...eventMap.keys(), ...rendererMap.keys()])
    uiProtos.forEach((key) => {
        const events = eventMap.get(key)
        const renderers = rendererMap.get(key)
        const proto = key as { onInit?: Function; constructFromResource?: Function }
        if (fgui.Window.prototype.isPrototypeOf(proto)) { // 特殊处理window 因为他不走 constructFromResource
            const onInit = proto.onInit
            Object.defineProperty(proto, "onInit", {
                configurable: true,
                writable: true,
                value: function (this: fgui.GObject, ...args: any[]) {
                    const res = onInit?.apply(this, args)
                    if (events) bindPrototypeEvents(proto, this, events)
                    if (renderers) bindPrototypeListRenderers(proto, this, renderers)
                    return res
                }
            })
        } else {
            // 劫持constructFromResource方法以确保在构造GObject时注册事件与列表渲染器
            const constructFromResource = proto.constructFromResource
            Object.defineProperty(proto, "constructFromResource", {
                configurable: true,
                writable: true,
                value: function (this: fgui.GObject, ...args: any[]) {
                    const res = constructFromResource?.apply(this, args)
                    if (events) bindPrototypeEvents(proto, this, events)
                    if (renderers) bindPrototypeListRenderers(proto, this, renderers)
                    return res
                }
            })
        }
    })

    // @ts-ignore
    tsCore.UIFactory.onNodeConstructed = bindUIFactoryNodeEvents

    if (lazyInitUIBindView.length > 0) {
        for (const [key, classCtor] of lazyInitUIBindView) {
            // @ts-ignore
            tsCore.UIFactory.setExtension(key, classCtor)
        }
        lazyInitUIBindView.length = 0
    }

    appRunListeners.forEach(listener => listener.onProxyComponentComplete?.());

    // @ts-ignore
    const mainClass: any = classTarget ?? tsCore.App.appMainClass;
    if (!mainClass) {
        // 应用程序的主类未定义，请使用 @AppMain 装饰器指定主类
        throw new Error("Application main class is not defined. Please use @AppMain to specify the main class.");
    }


    const app = new mainClass()
    const mainName: string = getMetaClassName(mainClass)
    // @ts-ignore
    if (!tsCore.App.inst.hasBean(mainName)) {
        addBeanIgnoreCase(mainName, app)
    }

    appRunListeners.forEach(listener => listener.onCreateMain?.(app));

    appRunListeners.forEach(listener => listener.onBeanFuncInitializing?.());

    Array.from(beanClassFunction.values())
        .sort((a, b) => a.order - b.order)
        .forEach((entry) => {
            // @ts-ignore
            if (!tsCore.App.inst.hasBean(entry.key)) {
                const target = entry.fun()
                if (entry.keyIgnoreCase) {
                    addBeanIgnoreCase(entry.key, target)
                } else {
                    // @ts-ignore
                    tsCore.App.inst.addBean(entry.key, target, false)
                }
            }
        })

    appRunListeners.forEach(listener => listener.onComponentInitializing?.());

    beanClassComponent
        .sort((a, b) => (a.order || 0) - (b.order || 0))
        .forEach((value: ComponentData) => {
            // @ts-ignore
            if (!tsCore.App.inst.hasBean(value.key)) {
                const classTargetName = getMetaClassName(value.classTarget)
                let target: any
                if (value.createUi) {
                    if (value.createUi.startsWith("ui://") || value.createUi.startsWith("//")) {
                        target = fgui.UIPackage.createObjectFromURL(value.createUi, value.classTarget)
                        if (!target) {
                            throw new Error(`[@Component({ createUi })] FGUI 资源 "${value.createUi}" 尚未加载或不存在（组件类: ${classTargetName}）。请确保在执行 runApplication() 前已完成对应 FGUI 资源包加载！`)
                        }
                    } else {
                        // @ts-ignore
                        target = tsCore.UIFactory.createFromConfig(value.createUi, undefined, undefined, undefined, value.classTarget)
                        if (!target) {
                            throw new Error(`[@Component({ createUi })] UIFactory 布局资源 "${value.createUi}" 尚未加载或未注册（组件类: ${classTargetName}）。请确保在执行 runApplication() 前已完成 UIFactory.registerConfig / loadBundle 或 JSON 资源预加载！`)
                        }
                    }
                } else target = new value.classTarget()
                appRunListeners.forEach(listener => listener.onComponentProgress?.(target));
            }
        })

    // 通知主应用即将初始化
    appRunListeners.forEach(listener => listener.onMainAppInitializing?.());

    initBean(app, mainName)

    if (typeof app["start"] == "function") {
        app["start"]()
    }

    if (readyFunction) {
        readyFunction.forEach((value, key) => {
            // key 为类原型，须用其构造函数按类名查找 Bean 实例，否则 thisArg 恒为 undefined
            // @ts-ignore
            const thisArg = tsCore.App.inst.getBean(key.constructor)
            if (!thisArg) {
                // @ts-ignore
                tsCore.Log.warn(`[Ready] No bean instance found for class "${getMetaClassName(key?.constructor)}", @Ready methods will be invoked with this=undefined`)
            }
            value.forEach(value1 => value1.call(thisArg))
        })

    }
    readyFunction = undefined

    // 通知完成
    appRunListeners.forEach(listener => listener.onComplete?.());

    return app

}

/**
 * 添加key 首字母大小写都存在的Bean
 * @param key
 * @param target
 * @internal
 */
function addBeanIgnoreCase(key: string, target: any): any {
    const first = key.charAt(0)
    if (/^[A-Z]/.test(first)) {
        // @ts-ignore
        tsCore.App.inst.addBean(key, target)
        // @ts-ignore
        tsCore.App.inst.addBean(key.firstLowerCase(), target)
    } else {
        // @ts-ignore
        tsCore.App.inst.addBean(key, target)
        // @ts-ignore
        tsCore.App.inst.addBean(key.firstUpperCase(), target)
    }
}