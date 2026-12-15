import { IBaseElementConfig } from "./IBaseElementConfig";

/**
 * 原生轻量图片配置 (fgui.GImage)
 */
export interface IImageConfig extends IBaseElementConfig {
    /** 元素类型：固定为 "image" */
    type: "image";
    /** 图片资源 URL */
    url?: string;
    /** 颜色滤镜值 */
    color?: string;
    /** 翻转模式 (0/"none": 不翻转, 1/"horizontal": 水平镜像, 2/"vertical": 垂直镜像, 3/"both": 双向镜像) */
    flip?: 0 | 1 | 2 | 3 | "none" | "horizontal" | "vertical" | "both";
    /** 裁剪填充模式 (0/"none", 1/"horizontal", 2/"vertical", 3/"radial90", 4/"radial180", 5/"radial360") */
    fillMethod?: 0 | 1 | 2 | 3 | 4 | 5 | "none" | "horizontal" | "vertical" | "radial90" | "radial180" | "radial360";
    /** 裁剪填充起点 (0: Top/TopLeft, 1: Bottom/BottomLeft, 2: Left/TopRight, 3: Right/BottomRight) */
    fillOrigin?: 0 | 1 | 2 | 3;
    /** 扇形裁剪填充时是否顺时针方向 */
    fillClockwise?: boolean;
    /** 当前裁剪填充进度比例 (0 ~ 1) */
    fillAmount?: number;
    /** 九宫格中心可拉伸区域，对齐 FGUI PackageItem.scale9Grid 语义：[x, y, width, height] 或 "x,y,width,height" */
    scale9Grid?: [number, number, number, number] | string;
    /** 是否开启整图纹理平铺 (fgui.Image.scaleByTile) */
    scaleByTile?: boolean;
    /** 九宫格局部区块平铺掩码 (fgui.Image.tileGridIndice，非 0 时将边/心由拉伸切换为平铺) */
    tileGridIndice?: number;
}
