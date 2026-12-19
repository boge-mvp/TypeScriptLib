import { ITransitionConfig, ITransitionItemConfig, ITransitionPathPointConfig, TransitionActionType } from "../config/ITransitionConfig";
import { IFguiTransitionItem, IFguiTransitionTweenConfig, ITransitionTargetValue } from "../config/ITransitionTargetValue";
import { UIFactoryPipeline } from "./UIFactoryPipeline";

/**
 * UIFactory 声明式过渡动效 (Transition) 引擎
 *
 * 核心特性：
 * 1. 结构化构建：将纯 JSON 动效序列（ITransitionConfig）直接映射为 FairyGUI 原生的 fgui.Transition 对象；
 * 2. 补间映射：支持 XY、Size、Scale、Pivot、Alpha、Rotation、Color、Shake、Skew、ColorFilter 等 16 种动作类型；
 * 3. 缓动与循环：无缝适配 FGUI 原生 EaseType 缓动算法、GPath 路径曲线与 yoyo 往返播放；
 * 4. 自动生命周期：挂接宿主组件的 Event.DISPLAY 与 Event.UNDISPLAY 事件，实现进入舞台自动播放与离开舞台自动终止。
 */
export class UIFactoryTransitions {

    /**
     * 声明式过渡动效 (Transition) 工厂构建器
     *
     * @param config 动效配置对象（含 name、options、autoPlay、items 序列等）
     * @param owner 宿主组件 GComponent
     * @returns 实例化的 fgui.Transition 对象
     */
    public static createTransition(config: ITransitionConfig, owner: fgui.GComponent): fgui.Transition {
        const trans = new fgui.Transition(owner);
        trans.name = config.name || "transition";
        trans["_options"] = config.options != null ? config.options : 0;
        trans["_autoPlay"] = !!config.autoPlay;
        trans["_autoPlayTimes"] = config.autoPlayTimes != null ? config.autoPlayTimes : 1;
        trans["_autoPlayDelay"] = config.autoPlayDelay || 0;

        if (!owner["_transitions"]) {
            owner["_transitions"] = [];
        }
        owner["_transitions"].push(trans);

        trans["_items"] = [];
        let totalDuration = 0;

        if (config.items && Array.isArray(config.items)) {
            for (let i = 0; i < config.items.length; i++) {
                const itemConf = config.items[i];
                if (!itemConf) continue;
                const actionType = this.mapActionType(itemConf.type);

                const item: IFguiTransitionItem = {
                    type: actionType,
                    time: itemConf.time || 0,
                    value: {},
                    displayLockToken: 0,
                    label: itemConf.label || "",
                    hook: this.toFguiHandler(itemConf.hook)
                };

                const targetKey = itemConf.targetId || itemConf.target;
                if (targetKey) {
                    if (typeof targetKey === "object") {
                        item.target = targetKey;
                        item.targetId = targetKey.id || "";
                    } else {
                        const targetNode = UIFactoryPipeline.resolveChild(owner, targetKey);
                        if (targetNode) {
                            item.targetId = targetNode.id;
                            item.target = targetNode;
                        } else {
                            console.warn(`[UIFactory] Transition "${config.name || ""}" target "${targetKey}" was not found in container, action ignored.`);
                            continue;
                        }
                    }
                } else {
                    item.targetId = "";
                    item.target = owner;
                }

                // Shake (11) 在 FGUI 内部走非 tweenConfig 分支，参数存储于 item.value.amplitude / duration
                if (actionType === 11) {
                    const shakeSource = itemConf.shake || itemConf.value || itemConf;
                    this.fillTransitionValue(actionType, shakeSource, item.value);
                    const shakeTotal = item.time + (item.value.duration || 0);
                    if (shakeTotal > totalDuration) {
                        totalDuration = shakeTotal;
                    }
                    trans["_items"].push(item);
                    continue;
                }

                const tw: Nullable<
                    NonNullable<ITransitionItemConfig["tweenConfig"]>
                    & Partial<ITransitionItemConfig>
                > = itemConf.tweenConfig || (itemConf.tween || itemConf.duration != null ? itemConf : null);

                if (tw && typeof tw === "object") {
                    const duration = tw.duration != null ? tw.duration : 0;
                    const ease = tw.easeType != null ? tw.easeType : fgui.EaseType.QuadOut;
                    const tweenCfg: IFguiTransitionTweenConfig = {
                        duration: duration,
                        easeType: ease,
                        repeat: tw.repeat != null ? tw.repeat : 0,
                        yoyo: !!tw.yoyo,
                        endLabel: tw.endLabel || itemConf.endLabel || "",
                        startValue: { b1: true, b2: true },
                        endValue: { b1: true, b2: true },
                        endHook: this.toFguiHandler(tw.endHook || itemConf.endHook || itemConf.hook),
                        path: this.buildGPath(tw.path || itemConf.path)
                    };
                    item.tweenConfig = tweenCfg;

                    this.fillTransitionValue(actionType, tw.startValue, tweenCfg.startValue);
                    this.fillTransitionValue(actionType, tw.endValue, tweenCfg.endValue);

                    const itemTotal = item.time + duration;
                    if (itemTotal > totalDuration) {
                        totalDuration = itemTotal;
                    }
                } else {
                    this.fillTransitionValue(actionType, itemConf.value, item.value);
                    if (item.time > totalDuration) {
                        totalDuration = item.time;
                    }
                }

                trans["_items"].push(item);
            }
        }

        trans["_totalDuration"] = totalDuration;

        if (trans["_autoPlay"] && owner.displayObject) {
            owner.displayObject.on(Laya.Event.DISPLAY, owner, owner["___added"]);
            owner.displayObject.on(Laya.Event.UNDISPLAY, owner, owner["___removed"]);
        }

        return trans;
    }

    /**
     * 将外部传入的回调（函数或 Laya.Handler）统一适配为 FGUI 内部所需的 Laya.Handler
     *
     * @param cb 回调函数或 Laya.Handler 实例
     * @returns 转换后的 Laya.Handler，若未传入则返回 null
     */
    private static toFguiHandler(cb?: Nullable<Laya.Handler | (() => void)>): Nullable<Laya.Handler> {
        if (!cb) return null;
        if (typeof cb === "function") {
            return Laya.Handler.create(null, cb, null, false);
        }
        return cb;
    }

    /**
     * 根据路径点数组构造 FGUI 原生 GPath 对象
     *
     * @param pathPoints 路径控制点配置数组
     * @returns 实例化的 fgui.GPath，若未配置则返回 null
     */
    private static buildGPath(pathPoints?: Nullable<ITransitionPathPointConfig[]>): Nullable<fgui.GPath> {
        if (!pathPoints || !Array.isArray(pathPoints) || pathPoints.length === 0) {
            return null;
        }
        const gPath = new fgui.GPath();
        const pts: fgui.GPathPoint[] = [];
        for (let i = 0; i < pathPoints.length; i++) {
            const pt = pathPoints[i];
            if (!pt) continue;
            const curveType = pt.curveType != null ? pt.curveType : fgui.CurveType.Straight;
            if (curveType === fgui.CurveType.Bezier) {
                pts.push(fgui.GPathPoint.newBezierPoint(pt.x, pt.y, pt.control1X || 0, pt.control1Y || 0));
            } else if (curveType === fgui.CurveType.CubicBezier) {
                pts.push(
                    fgui.GPathPoint.newCubicBezierPoint(
                        pt.x,
                        pt.y,
                        pt.control1X || 0,
                        pt.control1Y || 0,
                        pt.control2X || 0,
                        pt.control2Y || 0
                    )
                );
            } else {
                pts.push(fgui.GPathPoint.newPoint(pt.x, pt.y, curveType));
            }
        }
        gPath.create(pts);
        return gPath;
    }

    /**
     * 将配置中的动作类型字符串/枚举映射为 FGUI 内部 ActionType 整数
     *
     * @param type 动效动作类型字符串（如 "xy"、"scale"、"alpha"、"shake"）或数字
     * @returns 内部数字动作类型码 (0~16)
     */
    public static mapActionType(type: TransitionActionType | number): number {
        if (typeof type === "number") {
            return type;
        }
        switch (type) {
            case "xy": return 0;
            case "size": return 1;
            case "scale": return 2;
            case "pivot": return 3;
            case "alpha": return 4;
            case "rotation": return 5;
            case "color": return 6;
            case "animation": return 7;
            case "visible": return 8;
            case "sound": return 9;
            case "transition": return 10;
            case "shake": return 11;
            case "colorFilter": return 12;
            case "skew": return 13;
            case "text": return 14;
            case "icon": return 15;
            default: return 16;
        }
    }

    /**
     * 将外部易读的参数对象注入到 FGUI TransitionValue 内部物理结构中
     *
     * @param actionType 内部动作类型码 (0~16)
     * @param source 外部声明式参数对象（支持数组 [x, y] 或对象 { x, y } / { scaleX, scaleY } 等）
     * @param target FGUI 内部 TransitionValue 存储目标对象
     */
    public static fillTransitionValue(actionType: number, source: unknown, target: ITransitionTargetValue): void {
        if (source == null || !target) return;
        const src = (typeof source === "object" && !Array.isArray(source) ? source : {}) as Record<string, unknown>;
        switch (actionType) {
            case 0: // XY
                target.b1 = typeof src.b1 === "boolean" ? src.b1 : true;
                target.b2 = typeof src.b2 === "boolean" ? src.b2 : true;
                target.b3 = typeof src.b3 === "boolean" ? src.b3 : (typeof src.percent === "boolean" ? src.percent : false);
                if (Array.isArray(source)) {
                    target.f1 = source[0] != null ? (Number(source[0]) || 0) : 0;
                    target.f2 = source[1] != null ? (Number(source[1]) || 0) : 0;
                } else {
                    target.f1 = src.x != null ? Number(src.x) : (src.f1 != null ? Number(src.f1) : 0);
                    target.f2 = src.y != null ? Number(src.y) : (src.f2 != null ? Number(src.f2) : 0);
                }
                break;
            case 1: // Size
                target.b1 = typeof src.b1 === "boolean" ? src.b1 : true;
                target.b2 = typeof src.b2 === "boolean" ? src.b2 : true;
                if (Array.isArray(source)) {
                    target.f1 = source[0] != null ? (Number(source[0]) || 0) : 0;
                    target.f2 = source[1] != null ? (Number(source[1]) || 0) : 0;
                } else {
                    target.f1 = src.width != null ? Number(src.width) : (src.w != null ? Number(src.w) : (src.f1 != null ? Number(src.f1) : 0));
                    target.f2 = src.height != null ? Number(src.height) : (src.h != null ? Number(src.h) : (src.f2 != null ? Number(src.f2) : 0));
                }
                break;
            case 2: // Scale
                if (Array.isArray(source)) {
                    target.f1 = source[0] != null ? Number(source[0]) : 1;
                    target.f2 = source[1] != null ? Number(source[1]) : target.f1;
                } else if (typeof source === "number") {
                    target.f1 = source;
                    target.f2 = source;
                } else {
                    target.f1 = src.scaleX != null ? Number(src.scaleX) : (src.scale != null ? Number(src.scale) : (src.f1 != null ? Number(src.f1) : 1));
                    target.f2 = src.scaleY != null ? Number(src.scaleY) : (src.scale != null ? Number(src.scale) : (src.f2 != null ? Number(src.f2) : 1));
                }
                break;
            case 3: // Pivot
                if (Array.isArray(source)) {
                    target.f1 = source[0] != null ? (Number(source[0]) || 0) : 0;
                    target.f2 = source[1] != null ? (Number(source[1]) || 0) : 0;
                } else {
                    target.f1 = src.pivotX != null ? Number(src.pivotX) : (src.f1 != null ? Number(src.f1) : 0);
                    target.f2 = src.pivotY != null ? Number(src.pivotY) : (src.f2 != null ? Number(src.f2) : 0);
                }
                break;
            case 4: // Alpha
                target.f1 = typeof source === "number" ? source : (src.alpha != null ? Number(src.alpha) : (src.f1 != null ? Number(src.f1) : 1));
                break;
            case 5: // Rotation
                target.f1 = typeof source === "number" ? source : (src.rotation != null ? Number(src.rotation) : (src.f1 != null ? Number(src.f1) : 0));
                break;
            case 6: // Color（FGUI 内部 f1 为 32 位颜色整数）
                if (typeof source === "number") {
                    target.f1 = source;
                } else if (typeof src.f1 === "number") {
                    target.f1 = src.f1;
                } else {
                    const colorStr = typeof source === "string" ? source : String(src.color || src.c || "#ffffff");
                    target.f1 = fgui.ToolSet.convertFromHtmlColor(colorStr, true);
                }
                break;
            case 7: // Animation
                target.frame = src.frame != null ? Number(src.frame) : (src.i != null ? Number(src.i) : 0);
                target.playing = typeof src.playing === "boolean" ? src.playing : (typeof src.b === "boolean" ? src.b : true);
                break;
            case 8: // Visible
                target.visible = typeof source === "boolean" ? source : (typeof src.visible === "boolean" ? src.visible : (typeof src.b === "boolean" ? src.b : true));
                break;
            case 9: // Sound
                target.sound = typeof source === "string" ? source : String(src.sound || src.s || "");
                target.volume = src.volume != null ? Number(src.volume) : (src.f1 != null ? Number(src.f1) : 1);
                break;
            case 10: // Transition
                target.transName = typeof source === "string" ? source : String(src.transName || src.s || "");
                target.playTimes = src.playTimes != null ? Number(src.playTimes) : (src.i != null ? Number(src.i) : 1);
                target.stopTime = src.stopTime != null ? Number(src.stopTime) : -1;
                break;
            case 11: // Shake
                target.amplitude = src.amplitude != null ? Number(src.amplitude) : (src.f1 != null ? Number(src.f1) : 0);
                target.duration = src.duration != null ? Number(src.duration) : (src.f2 != null ? Number(src.f2) : 0);
                break;
            case 12: // ColorFilter
                if (Array.isArray(source)) {
                    target.f1 = source[0] != null ? (Number(source[0]) || 0) : 0;
                    target.f2 = source[1] != null ? (Number(source[1]) || 0) : 0;
                    target.f3 = source[2] != null ? (Number(source[2]) || 0) : 0;
                    target.f4 = source[3] != null ? (Number(source[3]) || 0) : 0;
                } else {
                    target.f1 = src.brightness != null ? Number(src.brightness) : (src.f1 != null ? Number(src.f1) : 0);
                    target.f2 = src.contrast != null ? Number(src.contrast) : (src.f2 != null ? Number(src.f2) : 0);
                    target.f3 = src.saturation != null ? Number(src.saturation) : (src.f3 != null ? Number(src.f3) : 0);
                    target.f4 = src.hue != null ? Number(src.hue) : (src.f4 != null ? Number(src.f4) : 0);
                }
                break;
            case 13: // Skew
                target.b1 = typeof src.b1 === "boolean" ? src.b1 : true;
                target.b2 = typeof src.b2 === "boolean" ? src.b2 : true;
                if (Array.isArray(source)) {
                    target.f1 = source[0] != null ? (Number(source[0]) || 0) : 0;
                    target.f2 = source[1] != null ? (Number(source[1]) || 0) : 0;
                } else {
                    target.f1 = src.skewX != null ? Number(src.skewX) : (src.f1 != null ? Number(src.f1) : 0);
                    target.f2 = src.skewY != null ? Number(src.skewY) : (src.f2 != null ? Number(src.f2) : 0);
                }
                break;
            case 14: // Text
                target.text = typeof source === "string" ? source : String(src.text || src.s || "");
                break;
            case 15: // Icon
                target.text = typeof source === "string" ? source : String(src.icon || src.url || src.text || src.s || "");
                break;
            default:
                break;
        }
    }
}
