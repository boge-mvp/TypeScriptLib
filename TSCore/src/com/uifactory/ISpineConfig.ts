import { IBaseElementConfig } from "./IBaseElementConfig";

/**
 * Spine 骨骼动画组件配置 (GSpineSkeleton)
 * 支持单动画名/索引、多段帧序列数组及完整 ISkeletonPlay 调度对象
 */
export interface ISpineConfig extends IBaseElementConfig {
    /** 元素类型：固定为 "spine" */
    type: "spine";
    /** Spine 骨骼动画资源地址 (.json / .skel) */
    url?: string;
    /** Spine 运行时版本号（默认 "3.8"） */
    ver?: "3.8" | "4.0";
    /** 加载完成后是否自动将组件宽高同步为骨骼原始尺寸 */
    autoSize?: boolean;
    /** 初始显示的皮肤名称（优先级高于 skinIndex） */
    skinName?: string;
    /** 初始显示的皮肤索引 */
    skinIndex?: number;
    /** 播放速率倍率（1 为正常速率，默认 1） */
    playbackRate?: number;
    /** 是否在加载完成后自动播放（默认 true） */
    playing?: boolean;
    /**
     * 播放指令配置，100% 兼容 GSpineSkeleton.play() 全部入参形态：
     * - string: 动画名称（如 "idle"）
     * - number: 动画索引（如 0，-1 表示不自动播放）
     * - Array: 队列连播列表（支持 string | number | PlaySkeletonFrame 混排）
     * - ISkeletonPlay: 完整播放调度对象（支持延迟、循环次数、倍速等）
     */
    play?: string | number | (string | number | PlaySkeletonFrame)[] | ISkeletonPlay;
    /** 兼容别名：未指定 play 时回退使用的默认动画名或索引 */
    animationName?: string | number;
    /** 是否循环播放（play 为 string/number/数组 时生效，默认 true） */
    loop?: boolean;
    /** 是否强制重播当前同名动画（play 为 string/number/数组 时生效，默认 true） */
    force?: boolean;
    /** 播放起始时间（毫秒，play 为 string/number/数组 时生效，默认 0） */
    start?: number;
    /** 播放结束时间（毫秒，0 表示播至末尾，默认 0） */
    end?: number;
    /** 切换动画时是否重置皮肤槽位状态（默认 true） */
    freshSkin?: boolean;
    /** 是否触发骨骼绑定的音效事件（默认 true） */
    playAudio?: boolean;
}
