/**
 * FGUI 内部 TransitionValue 物理存储目标结构
 *
 * 严格对齐 `fairygui.js` 中 `Transition.decodeValue` 与 `Transition.applyValue` 的运行时读写字段。
 */
export interface ITransitionTargetValue {
    /** 第 1 分量生效开关（用于 XY 的 X、Size 的 Width、Pivot 的 PivotX、Skew 的 SkewX） */
    b1?: boolean;
    /** 第 2 分量生效开关（用于 XY 的 Y、Size 的 Height、Pivot 的 PivotY、Skew 的 SkewY） */
    b2?: boolean;
    /** XY 动作是否启用百分比坐标（对应 FGUI buffer.version >= 2 的 percent 开关） */
    b3?: boolean;
    /** 第 1 浮点/数值分量（X / Width / ScaleX / PivotX / Alpha / Rotation / 32位Color / ColorFilter亮度 / SkewX） */
    f1?: number;
    /** 第 2 浮点/数值分量（Y / Height / ScaleY / PivotY / ColorFilter对比度 / SkewY） */
    f2?: number;
    /** 第 3 浮点分量（ColorFilter 饱和度） */
    f3?: number;
    /** 第 4 浮点分量（ColorFilter 色相） */
    f4?: number;
    /** Animation 动作：是否播放动画 */
    playing?: boolean;
    /** Animation 动作：目标帧索引（< 0 表示不修改当前帧） */
    frame?: number;
    /** Visible 动作：目标可见性 */
    visible?: boolean;
    /** Sound 动作：音效资源 URL */
    sound?: string;
    /** Sound 动作：音效音量（0~1） */
    volume?: number;
    /** Sound 动作：运行时缓存的音频资源路径（由 FGUI 内部填充） */
    audioClip?: string;
    /** Transition 嵌套动作：目标子动效名称 */
    transName?: string;
    /** Transition 嵌套动作：子动效播放次数 */
    playTimes?: number;
    /** Transition 嵌套动作：子动效提前停止时间点（秒，< 0 表示不提前停止） */
    stopTime?: number;
    /** Transition 嵌套动作：运行时缓存的 fgui.Transition 实例（由 FGUI 内部填充） */
    trans?: Nullable<fgui.Transition>;
    /** Shake 动作：震动振幅（像素） */
    amplitude?: number;
    /** Shake 动作：震动持续时间（秒） */
    duration?: number;
    /** Shake 动作：运行时当前 X 偏移（由 FGUI 内部维护） */
    offsetX?: number;
    /** Shake 动作：运行时当前 Y 偏移（由 FGUI 内部维护） */
    offsetY?: number;
    /** Shake 动作：运行时上一帧 X 偏移（由 FGUI 内部维护） */
    lastOffsetX?: number;
    /** Shake 动作：运行时上一帧 Y 偏移（由 FGUI 内部维护） */
    lastOffsetY?: number;
    /** Text / Icon 动作：目标文本或图标资源 URL */
    text?: string;
}

/**
 * FGUI 内部动效补间配置结构（对应 `fairygui.js` 内部 `TweenConfig` 类）
 */
export interface IFguiTransitionTweenConfig {
    /** 补间持续时长（秒） */
    duration: number;
    /** 缓动函数类型（对应 `fgui.EaseType` 枚举值，默认 `QuadOut`） */
    easeType: number;
    /** 重复次数（-1 表示无限循环，0 表示不重复） */
    repeat: number;
    /** 是否启用往返悠悠球效果（Yoyo） */
    yoyo: boolean;
    /** 补间结束关键帧标签名（用于 `setHook` 回调检索） */
    endLabel: string;
    /** 补间起始值结构 */
    startValue: ITransitionTargetValue;
    /** 补间目标值结构 */
    endValue: ITransitionTargetValue;
    /** 补间结束回调钩子 */
    endHook: Nullable<Laya.Handler>;
    /** 可选路径动画曲线对象（`fgui.GPath`） */
    path?: Nullable<fgui.GPath>;
}

/**
 * FGUI 内部动效时间轴条目结构（对应 `fairygui.js` 内部 `Item` 类）
 */
export interface IFguiTransitionItem {
    /** 内部动作类型码（对应 `fgui.ActionType` 0~16） */
    type: number;
    /** 动作在时间轴上的起始触发时间（秒） */
    time: number;
    /** 非补间动作的目标值结构（或 Shake 动作的参数存储结构） */
    value: ITransitionTargetValue;
    /** 隐藏锁定令牌（FGUI 运行时内部维护，初始为 0） */
    displayLockToken: number;
    /** 动作作用的目标节点实例（缺省指向宿主组件 owner） */
    target?: Nullable<fgui.GObject>;
    /** 动作作用的目标节点 ID（指向宿主自身时为空字符串 `""`） */
    targetId?: string;
    /** 关键帧起始标签名（用于 `setHook(label, ...)` 与标签区间播放） */
    label?: string;
    /** 非补间动作关键帧触发回调钩子 */
    hook?: Nullable<Laya.Handler>;
    /** 补间动作配置（仅补间类型条目存在） */
    tweenConfig?: IFguiTransitionTweenConfig;
}
