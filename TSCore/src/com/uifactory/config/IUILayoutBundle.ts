import { IElementConfig } from "./IElementConfig";

/**
 * 图集帧矩形区域 (像素坐标与宽高)
 */
export interface IAtlasRect {
    x: number;
    y: number;
    w: number;
    h: number;
}

/**
 * 图集帧原始尺寸
 */
export interface IAtlasSize {
    w: number;
    h: number;
}

/**
 * 标准图集子图帧描述 (TexturePacker / Laya / FairyGUI 通用 JSON-Hash 子集)
 */
export interface IAtlasFrame {
    /** 子图在大图中的裁剪矩形 */
    frame: IAtlasRect;
    /** 是否在合图中顺时针旋转 90 度（对齐 FairyGUI 官方实现，暂不执行旋转变换） */
    rotated?: boolean;
    /** 是否裁掉了周围透明像素 */
    trimmed?: boolean;
    /** 裁剪后内容在原始图片中的偏移与尺寸 */
    spriteSourceSize?: IAtlasRect;
    /** 原始未裁剪图片尺寸 */
    sourceSize?: IAtlasSize;
}

/**
 * 集中打包的图集映射表
 * 外层 key 为大图文件名（如 "atlas_0.png"），内层 key 为子图名/相对路径
 */
export type IAtlasMap = Record<string, Record<string, IAtlasFrame>>;

/**
 * 集中打包的 UI 布局合集包数据规范 (UI Layout Bundle)
 *
 * 核心目标：
 * 彻底消除生产环境中散落多文件的碎片化 HTTP 请求，在构建期将全部独立的页面布局与组件配置收敛为一个紧凑的单一合包；
 * 客户端仅需 1 次网络请求即可将整个游戏的 UI 结构载入内存字典，实现真正的瞬时分发与零延迟上屏。
 */
export interface IUILayoutBundle {
    /** 布局合包规范版本号 */
    version?: string;
    /** 打包生成时间戳 (毫秒) */
    timestamp?: number;
    /**
     * 布局配置数据字典
     * 键为组件名称或路径标识（如 "header"、"res/layout/header.json"），值为完整的声明式组件/面板配置
     */
    layouts: Record<string, IElementConfig>;
    /**
     * 可选图集映射表
     * 外层 key 为大图文件名（如 "atlas_0.png"），内层 key 为子图名/相对路径；
     * 保留全部标准属性，`rotated` 对齐 FairyGUI 官方暂不执行旋转变换。
     */
    atlas?: IAtlasMap;
}
