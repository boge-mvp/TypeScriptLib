/**
 * Fgui 属性装饰器工厂
 * 简化FGUI组件的访问：通过名称字符串来定位并返回FGUI组件、控制器或过渡动画
 * 首次访问命中后将值固化为只读属性；未命中时返回 null 并打印警告
 *
 * ### 生效前提：
 * - 装饰的类底层需具备 fgui.GComponent 能力（内部通过 this.getChild/getController/getTransition 查找）；普通页面与复合容器扩展类按需继承 tsCore.View 或 tsCore.EView，不使用裸 fgui.GComponent
 * - 属性类型必须是 fgui.GObject / fgui.Controller / fgui.Transition 或其子类
 *   （按编译期 design:type 元数据分派查找方式，需启用 emitDecoratorMetadata），
 *   否则永远返回 null 并在每次访问时打印警告
 *
 * ### 示例代码：
 * ```
 * // 假设你有一个组件类 MyComponent，它继承自 tsCore.View（独立通用页面可继承 tsCore.EView）
 * class MyComponent extends tsCore.View {
 *     // 使用 @Fgui 注解来注入一个子组件
 *     @Fgui("panel.button")
 *     private myButton: fgui.GButton;
 *
 *     // 使用 @Fgui 注解来注入一个控制器
 *     @Fgui("panel.controller")
 *     private myController: fgui.Controller;
 *
 *     // 使用 @Fgui 注解来注入一个过渡动画
 *     @Fgui("panel.transition")
 *     private myTransition: fgui.Transition;
 *
 *     // 构造函数或其他初始化逻辑
 *     constructor() {
 *         super();
 *         // 初始化逻辑...
 *     }
 *
 *     // 示例方法：点击按钮时触发的动作
 *     public initEvents(): void {
 *         this.myButton.onClick(this.onButtonClick, this);
 *     }
 *
 *     private onButtonClick(): void {
 *         console.log("Button clicked!");
 *         // 使用控制器切换状态
 *         if (this.myController) {
 *             this.myController.selectedIndex = 1;
 *         }
 *         // 播放过渡动画
 *         if (this.myTransition) {
 *             this.myTransition.play();
 *         }
 *     }
 * }
 * ```
 * @param name 组件的名称路径，使用点号分隔
 */
function Fgui(name: string): any {
    const pathSegments = name.split(".")
    const parentSegments = pathSegments.length > 1 ? pathSegments.slice(0, -1) : null
    const leafName = pathSegments[pathSegments.length - 1]
    return function (targetPrototype: any, propertyKey: string) {
        const classTarget = Reflect.getMetadata("design:type", targetPrototype, propertyKey)
        if (!classTarget) {
            throw new Error(`[@Fgui] Property "${propertyKey}" on class "${getMetaClassName(targetPrototype?.constructor)}" is missing type metadata (design:type). Declare an explicit type and ensure emitDecoratorMetadata is enabled in tsconfig.json`)
        }
        const kind: "object" | "controller" | "transition" | "unknown" =
            (classTarget == fgui.GObject || classTarget.prototype instanceof fgui.GObject) ? "object"
            : (classTarget == fgui.Controller || classTarget.prototype instanceof fgui.Controller) ? "controller"
            : (classTarget == fgui.Transition || classTarget.prototype instanceof fgui.Transition) ? "transition"
            : "unknown"
        if (kind === "unknown") {
            // @ts-ignore
            tsCore.Log.warn(`[@Fgui] Property "${propertyKey}" on class "${getMetaClassName(targetPrototype?.constructor)}" has unsupported or erased design:type (${classTarget.name || "unknown"}). Avoid union types like "| null" and use an explicit FGUI type (e.g. fgui.GButton)!`)
        }
        const warnedTargets = new WeakSet<object>()
        return {
            configurable: true,
            get(this: fgui.GComponent) {
                let current: Nullable<fgui.GObject> = this
                let obj: Nullable<fgui.GObject | fgui.Controller | fgui.Transition> = null
                switch (kind) {
                    case "object":
                        obj = fguiFindChild(this, pathSegments)
                        break
                    case "controller":
                        if (parentSegments) {
                            current = fguiFindChild(this, parentSegments)
                            if (current && current instanceof fgui.GComponent) {
                                obj = current.getController(leafName)
                            }
                        } else obj = this.getController(leafName)
                        break
                    case "transition":
                        if (parentSegments) {
                            current = fguiFindChild(this, parentSegments)
                            if (current && current instanceof fgui.GComponent) {
                                obj = current.getTransition(leafName)
                            }
                        } else obj = this.getTransition(leafName)
                        break
                }
                if (obj) {
                    Object.defineProperty(this, propertyKey, {
                        value: obj,
                        configurable: true,
                        writable: false
                    })
                } else if (!warnedTargets.has(this)) {
                    warnedTargets.add(this)
                    // @ts-ignore
                    tsCore.Log.warn(`[Fgui] Component not found for property "${propertyKey}" in class "${getMetaClassName(this.constructor)}"`);
                }
                return obj
            }
        }
    }
}

/**
 * @internal
 * 递归查找FGUI组件的子对象
 * @param target - 要查找的目标FGUI组件
 * @param childs - 子对象名称数组，按层级顺序排列
 * @returns GObject - 返回找到的最深层子对象，如果查找失败则返回null
 *
 * @example
 * // 假设有一个FGUI组件结构: panel > container > button
 * const panel = fgui.UIPackage.createObject("package", "panel") as fgui.GComponent;
 * const button = fguiFindChild(panel, ["container", "button"]);
 * if (button) {
 *     // 找到了button对象，可以进行操作
 *     button.onClick(() => console.log("Button clicked"));
 * }
 */
function fguiFindChild(target: fgui.GComponent, childs: string[]) {
    let obj: Nullable<fgui.GObject> = target
    // 遍历子对象名称数组，逐层查找子对象
    for (const child of childs) {
        if (obj instanceof fgui.GComponent) {
            obj = obj.getChild(child)
        } else {
            obj = null
            break
        }
    }
    return obj
}

/**
 * TimerLoop 方法装饰器工厂
 * 定时循环执行装饰器，使被装饰的方法按照指定时间间隔循环执行
 *
 * ### 生效前提：
 * - 只能用在被 `@Component` 注解管理的类中（组件实例化时按类名匹配注册任务）
 * - 所在类必须继承自 fgui.GObject（任务目标为显示对象，依赖可见性检查）
 * - 被装饰的必须是方法，不能是属性或其他类型
 *
 * ### 执行条件：
 * - 默认仅当目标组件挂载在显示列表且可见（parent 存在、alpha > 0、internalVisible2）时才会执行
 * - custom 返回 true 时忽略 interval 时间间隔立即尝试执行，但仍受上述可见性条件约束（非强制执行）
 *
 * @param interval - 执行间隔时间(毫秒)
 * @param custom - 自定义调度条件函数，返回 true 时忽略时间间隔，见"执行条件"说明
 * @returns function - 装饰器函数
 *
 * ```
 * class GameLoop {
 *     // 每1000毫秒执行一次update方法
 *     @TimerLoop(1000)
 *     update() {
 *         console.log("Game update");
 *     }
 *
 *     // 传入全局状态条件函数，返回 true 时忽略间隔立即尝试执行
 *     @TimerLoop(500, () => GameState.isAccelerated)
 *     render() {
 *         console.log("Game render");
 *     }
 * }
 * ```
 */
function TimerLoop(interval: number, custom?: () => boolean) {
    return function (targetProperty: any, propertyKey: string, descriptor: PropertyDescriptor) {
        // @ts-ignore
        tsCore.TimerKit.REG_TASK.push(tsCore.TimerKit.getNewTask().initData(
            null,
            descriptor.value,
            interval,
            custom
        ).setTargetClass(targetProperty))
    }
}

/**
 * TimerFrameLoop 方法装饰器工厂
 * 定时(按帧)循环执行装饰器，使被装饰的方法按照指定帧数间隔循环执行（每 frame 帧触发一次）
 *
 * ### 生效前提：
 * - 只能用在被 `@Component` 注解管理的类中（组件实例化时按类名匹配注册任务）
 * - 所在类必须继承自 fgui.GObject（任务目标为显示对象，依赖可见性检查）
 * - 被装饰的必须是方法，不能是属性或其他类型
 *
 * ### 执行条件：
 * - 与 @TimerLoop 一致：默认仅当目标组件在显示列表且可见时才会执行；
 *   custom 返回 true 时忽略帧数间隔立即尝试执行（仍受可见性约束）
 *
 * @param frame - 执行间隔帧数
 * @param custom - 自定义调度条件函数
 */
function TimerFrameLoop(frame: number, custom?: () => boolean) {
    return function (targetProperty: any, propertyKey: string, descriptor: PropertyDescriptor) {
        // @ts-ignore
        tsCore.TimerKit.REG_TASK.push(tsCore.TimerKit.getNewTask().initData(
            null,
            descriptor.value,
            0,
            custom
        ).setTargetClass(targetProperty).setFrame(frame))
    }
}

class RandomTimer {

    protected min: number
    protected max: number

    static create(min: number = 0, max: number = 100) {
        return new RandomTimer(min, max)
    }

    protected constructor(min: number = 0, max: number = 100) {
        this.min = min
        this.max = max
    }

    getNumber(): number {
        return random(this.min, this.max)
    }

}

class RandomTimerSingle extends RandomTimer {

    protected value?: number

    static override create(min: number = 0, max: number = 100) {
        return new RandomTimerSingle(min, max)
    }

    override getNumber(): number {
        return this.value ? this.value : (this.value = super.getNumber())
    }

}

/**
 * UIBindView 类装饰器（装饰器工厂，支持直接 @UIBindView 调用）
 * 将自定义 UI 类绑定到 UIFactory 的布局路径或配置标识上（底层注册至 `tsCore.UIFactory.setExtension`）
 *
 * ### 生效前提：
 * - 被装饰的类必须继承自 `fgui.GComponent`（不支持非 `GComponent` 原子组件，如 `GImage` / `GTextField` / `GGraph` / `GLoader` 等）：普通页面与复合容器扩展类按需继承 `tsCore.View` 或 `tsCore.EView`（不使用裸 `fgui.GComponent`），专用复合控件继承 `fgui.GButton` / `fgui.GList` 等 `GComponent` 子类
 * - 未显式传入路径/标识时，将依次从 `Symbol.for("tsCore:className")`、`"class:name"` 元数据及类名回退取值
 * - 与 `@FguiBindView` 正交共存：`@FguiBindView` 对应传统 FGUI 包，`@UIBindView` 对应纯代码 `UIFactory`
 *
 * ### 支持以下写法：
 * 1. 绑定单个 UIFactory 布局路径或注册标识：
 *    ```ts
 *    @UIBindView("res/layout/mainView.json")
 *    class MainView extends tsCore.EView {
 *    }
 *
 *    @UIBindView("MainView")
 *    class MainView extends tsCore.EView {
 *    }
 *    ```
 * 2. 绑定多个 UIFactory 布局路径或注册标识：
 *    ```ts
 *    @UIBindView(["res/layout/panelA.json", "res/layout/panelB.json"])
 *    class SharedPanel extends tsCore.View {
 *    }
 *    ```
 * 3. 无参直接装饰（自动依次从 `Symbol.for("tsCore:className")`、`"class:name"` 元数据及类名回退取值作为绑定键）：
 *    ```ts
 *    @UIBindView
 *    class MainView extends tsCore.EView {
 *    }
 *    ```
 *
 * @param target 可选参数，UIFactory 布局路径/标识（`string | string[]`）或被装饰的类本身
 * @see {@link tsCore.UIFactory.setExtension}
 */
function UIBindView<T extends { new(...args: any[]): fgui.GComponent }>(target: T): void;
function UIBindView(target?: string | string[]): <T extends { new(...args: any[]): fgui.GComponent }>(classTarget: T) => void;
function UIBindView<T extends { new(...args: any[]): fgui.GComponent }>(target?: string | string[] | T): void | (<U extends { new(...args: any[]): fgui.GComponent }>(classTarget: U) => void) {
    if (target == null) {
        return function <U extends { new(...args: any[]): fgui.GComponent }>(classTarget: U) {
            _UIBindView(classTarget);
        };
    }
    if (typeof target === "string") {
        const url = target;
        return function <U extends { new(...args: any[]): fgui.GComponent }>(classTarget: U) {
            _UIBindView(classTarget, url);
        };
    } else if (Array.isArray(target)) {
        const urls = target;
        return function <U extends { new(...args: any[]): fgui.GComponent }>(classTarget: U) {
            for (const url of urls) {
                _UIBindView(classTarget, url);
            }
        };
    } else {
        _UIBindView(target);
    }
}

/**
 * _UIBindView 是 UIBindView 装饰器的辅助函数
 * 若 `tsCore.UIFactory` 已就绪则立即注册扩展映射，否则暂存至队列待 `runApplication()` 阶段统一冲刷
 * @param classTarget 被装饰的类构造函数（必须继承自 fgui.GComponent）
 * @param url 可选，布局路径或配置标识
 * @internal
 */
function _UIBindView<T extends { new(...args: any[]): fgui.GComponent }>(classTarget: T, url?: string): void {
    if (typeof fgui !== "undefined" && fgui.GComponent) {
        const ctor: unknown = classTarget;
        if (typeof classTarget !== "function" || !classTarget.prototype || (ctor !== fgui.GComponent && !(classTarget.prototype instanceof fgui.GComponent))) {
            throw new Error(`[@UIBindView] 类 "${getMetaClassName(classTarget)}" 必须继承自 fgui.GComponent 或其子类`);
        }
    }
    const key: string = url || getMetaClassName(classTarget);
    // @ts-ignore
    if (typeof tsCore !== "undefined" && tsCore.UIFactory) {
        // @ts-ignore
        tsCore.UIFactory.setExtension(key, classTarget);
    } else {
        lazyInitUIBindView.push([key, classTarget]);
    }
}

/**
 * @internal
 */
const lazyInitUIBindView: [string, { new(...args: any[]): fgui.GComponent }][] = [];

/**
 * 判断参数是否为合法的 @OnState 状态过滤条件
 * @internal
 */
function isStateFilterValue(val: unknown): val is StateFilter {
    return typeof val === "number" || typeof val === "boolean" || typeof val === "function";
}

/**
 * OnState 方法装饰器（实验性 · 支持无参直接装饰或工厂调用）
 * 声明式监听 `fgui.Events.STATE_CHANGED`（支持 `fgui.Controller` 切页、`fgui.GButton` 勾选、`GComboBox` 等）
 *
 * ### 支持写法：
 * - `@OnState` / `@OnState()` — 监听宿主组件自身状态变化
 * - `@OnState("tabCtrl")` — 监听指定子节点/控制器/`"."` 嵌套路径的状态变化
 * - `@OnState("tabCtrl", 1)` — 仅当 `selectedIndex === 1` 时触发
 * - `@OnState("chkAuto", true)` — 仅当 `selected === true` 时触发
 * - `@OnState("tabCtrl", (target) => ...)` — 按自定义谓词过滤触发
 * - `@OnState(1)` / `@OnState(true)` — 省略路径，对当前组件自身进行状态过滤
 */
function OnState(): MethodDecorator;
function OnState(targetPath: string, filter?: StateFilter, args?: unknown[]): MethodDecorator;
function OnState(filter: StateFilter, args?: unknown[]): MethodDecorator;
function OnState(targetPrototype: Object, propertyKey: string | symbol, descriptor: PropertyDescriptor): void;
function OnState(
    arg0?: string | StateFilter | Object,
    arg1?: StateFilter | unknown[] | string | symbol,
    arg2?: unknown[] | PropertyDescriptor
): any {
    if (arguments.length === 0 || (arguments.length === 1 && arg0 === undefined)) {
        return function (targetPrototype: Object, propertyKey: string, descriptor: PropertyDescriptor) {
            _eventOn(targetPrototype, propertyKey, descriptor, fgui.Events.STATE_CHANGED);
        };
    }
    if (typeof arg0 === "string") {
        const targetPath = arg0;
        const filter = isStateFilterValue(arg1) ? arg1 : undefined;
        const args = Array.isArray(arg2) ? arg2 : (Array.isArray(arg1) ? arg1 : undefined);
        return function (targetPrototype: Object, propertyKey: string, descriptor: PropertyDescriptor) {
            _eventOn(targetPrototype, propertyKey, descriptor, fgui.Events.STATE_CHANGED, targetPath, args, filter);
        };
    }
    if (isStateFilterValue(arg0)) {
        const filter = arg0;
        const args = Array.isArray(arg1) ? arg1 : undefined;
        return function (targetPrototype: Object, propertyKey: string, descriptor: PropertyDescriptor) {
            _eventOn(targetPrototype, propertyKey, descriptor, fgui.Events.STATE_CHANGED, undefined, args, filter);
        };
    }
    if (arguments.length >= 3 && typeof arg0 === "object" && arg0 !== null && typeof arg1 === "string") {
        _eventOn(arg0, arg1, arg2 as PropertyDescriptor, fgui.Events.STATE_CHANGED);
        return;
    }
    throw new TypeError("[@OnState] Invalid decorator arguments: expected @OnState, @OnState(), @OnState(targetPath, filter?, args?), or @OnState(filter, args?)");
}

/**
 * ListRenderer 方法装饰器（支持直接装饰或传入列表路径）
 * 为指定 `fgui.GList` / `tsCore.PureList` 自动绑定可复用 `Laya.Handler` 渲染器，
 * 并在宿主组件 `dispose()` 时自动置空 `itemRenderer` 与调用 `handler.recover()` 回收
 *
 * 注意：因 `@ListRenderer` 在 `onConstruct()` 之后的 `onNodeConstructed` 阶段才完成挂载，
 * 切勿在 `onConstruct()` 内直接调用 `list.setVirtual()`（会抛出 `"set itemRenderer first!"`），
 * 应在组件挂载完成后或 `@CallLater` 中再调用 `setVirtual()`。
 *
 * @param listPath 目标列表节点名称或点号嵌套路径；省略时要求宿主类自身继承自 `fgui.GList`
 */
function ListRenderer(): MethodDecorator;
function ListRenderer(listPath: string): MethodDecorator;
function ListRenderer(targetPrototype: Object, propertyKey: string | symbol, descriptor: PropertyDescriptor): void;
function ListRenderer(
    arg0?: string | Object,
    arg1?: string | symbol,
    arg2?: PropertyDescriptor
): any {
    const register = (targetPrototype: Object, propertyKey: string, descriptor: PropertyDescriptor, listPath?: string): void => {
        if (!descriptor || typeof descriptor.value !== "function") {
            throw new TypeError(`Only methods can be decorated with @ListRenderer. <${propertyKey}> is not a method!`);
        }
        if (typeof fgui !== "undefined" && targetPrototype instanceof fgui.GObject) {
            const className = getMetaClassName((targetPrototype as { constructor: Function }).constructor);
            beanListRendererFunction.push({
                target: targetPrototype,
                className,
                fun: descriptor.value,
                listPath
            });
            // @ts-ignore
            if (typeof tsCore !== "undefined" && tsCore.UIFactory && !tsCore.UIFactory.onNodeConstructed) {
                // @ts-ignore
                tsCore.UIFactory.onNodeConstructed = bindUIFactoryNodeEvents;
            }
        } else {
            // @ts-ignore
            tsCore.Log.debug("[@ListRenderer] Can only be used in fgui.GObject = " + String(targetPrototype));
        }
    };

    if (arguments.length === 0 || (arguments.length === 1 && arg0 === undefined)) {
        return function (targetPrototype: Object, propertyKey: string, descriptor: PropertyDescriptor) {
            register(targetPrototype, propertyKey, descriptor);
        };
    }
    if (typeof arg0 === "string") {
        const listPath = arg0;
        return function (targetPrototype: Object, propertyKey: string, descriptor: PropertyDescriptor) {
            register(targetPrototype, propertyKey, descriptor, listPath);
        };
    }
    if (arguments.length >= 3 && typeof arg0 === "object" && arg0 !== null && typeof arg1 === "string") {
        register(arg0, arg1, arg2 as PropertyDescriptor);
        return;
    }
    throw new TypeError("[@ListRenderer] Invalid decorator arguments: expected @ListRenderer, @ListRenderer(), or @ListRenderer(listPath)");
}

/**
 * ListProvider 可选方法装饰器（语义化封装 `fgui.GList.itemProvider`）
 * 仅在需要多模板/异构子项动态路由时按需使用；未标注时列表按默认 `defaultItem` 渲染
 * 若与 `@ListRenderer` 共存于同一列表，挂载时自动保证先绑定 `itemProvider` 再绑定 `itemRenderer`，并在宿主 `dispose()` 时一并回收
 * 若目标为 `tsCore.PureList`，支持直接返回纯 JSON 布局路径（如 `"res/layout/card.json"`），底层将透明编码为 `pure://` 并注入 `resourceURL` 以支持虚拟异构复用
 * 被装饰方法默认接收 `(index: number) => string`
 *
 * @param listPath 目标列表名称或点号嵌套路径；省略时绑定宿主自身（如继承自 `fgui.GList` 的扩展类）
 */
function ListProvider(): MethodDecorator;
function ListProvider(listPath: string): MethodDecorator;
function ListProvider(targetPrototype: Object, propertyKey: string | symbol, descriptor: PropertyDescriptor): void;
function ListProvider(
    arg0?: string | Object,
    arg1?: string | symbol,
    arg2?: PropertyDescriptor
): any {
    const register = (targetPrototype: Object, propertyKey: string, descriptor: PropertyDescriptor, listPath?: string) => {
        if (typeof descriptor.value !== "function") {
            throw new TypeError(`Only methods can be decorated with @ListProvider. <${propertyKey}> is not a method!`);
        }
        if (typeof fgui === "undefined" || !fgui.GObject || (targetPrototype instanceof fgui.GObject)) {
            beanListRendererFunction.push({
                target: targetPrototype,
                className: getMetaClassName(targetPrototype.constructor),
                fun: descriptor.value,
                listPath,
                kind: "provider"
            });
            return;
        }
        // @ts-ignore
        tsCore.Log.debug("[@ListProvider] Can only be used in fgui.GObject = " + String(targetPrototype));
    };

    if (arguments.length === 0 || (arguments.length === 1 && arg0 === undefined)) {
        return function (targetPrototype: Object, propertyKey: string, descriptor: PropertyDescriptor) {
            register(targetPrototype, propertyKey, descriptor);
        };
    }
    if (typeof arg0 === "string") {
        const listPath = arg0;
        return function (targetPrototype: Object, propertyKey: string, descriptor: PropertyDescriptor) {
            register(targetPrototype, propertyKey, descriptor, listPath);
        };
    }
    if (arguments.length >= 3 && typeof arg0 === "object" && arg0 !== null && typeof arg1 === "string") {
        register(arg0, arg1, arg2 as PropertyDescriptor);
        return;
    }
    throw new TypeError("[@ListProvider] Invalid decorator arguments: expected @ListProvider, @ListProvider(), or @ListProvider(listPath)");
}

/**
 * OnListItemClick 方法装饰器（实验性 · 语义化封装 `fgui.Events.CLICK_ITEM`）
 * 响应列表子项点击事件，被装饰方法默认接收 `(item: fgui.GObject, evt?: Laya.Event)`
 *
 * @param listPath 目标列表名称或点号嵌套路径；省略时监听宿主自身
 * @param args 附加回调参数
 */
function OnListItemClick(): MethodDecorator;
function OnListItemClick(listPath: string, args?: unknown[]): MethodDecorator;
function OnListItemClick(targetPrototype: Object, propertyKey: string | symbol, descriptor: PropertyDescriptor): void;
function OnListItemClick(
    arg0?: string | Object,
    arg1?: unknown[] | string | symbol,
    arg2?: PropertyDescriptor
): any {
    if (arguments.length === 0 || (arguments.length === 1 && arg0 === undefined)) {
        return function (targetPrototype: Object, propertyKey: string, descriptor: PropertyDescriptor) {
            _eventOn(targetPrototype, propertyKey, descriptor, fgui.Events.CLICK_ITEM);
        };
    }
    if (typeof arg0 === "string") {
        const listPath = arg0;
        const args = Array.isArray(arg1) ? arg1 : undefined;
        return function (targetPrototype: Object, propertyKey: string, descriptor: PropertyDescriptor) {
            _eventOn(targetPrototype, propertyKey, descriptor, fgui.Events.CLICK_ITEM, listPath, args);
        };
    }
    if (arguments.length >= 3 && typeof arg0 === "object" && arg0 !== null && typeof arg1 === "string") {
        _eventOn(arg0, arg1, arg2 as PropertyDescriptor, fgui.Events.CLICK_ITEM);
        return;
    }
    throw new TypeError("[@OnListItemClick] Invalid decorator arguments: expected @OnListItemClick, @OnListItemClick(), or @OnListItemClick(listPath, args?)");
}