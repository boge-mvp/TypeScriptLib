import {IBaseElementConfig} from "./IBaseElementConfig";

/**
 * 矢量图形绘制元素配置
 */
export type IGraphConfig = IBaseElementConfig & {
    /** 元素类型：固定为 "graph" */
    type: "graph";
    /** 图形类型：none(0-无), rect(1-矩形/圆角矩形), ellipse/circle(2-圆/椭圆), polygon(3-多边形), regularPolygon(4-正多边形) (对应原生组件 fgui.GGraph) */
    shape?: "none" | "rect" | "ellipse" | "circle" | "polygon" | "regularPolygon";
    /** 描边线宽度（无描边用 0；禁止使用 1，有描边/线条统一 >= 2，避免缩放后亚像素断线与锯齿） */
    lineSize?: number;
    /** 描边线条颜色值 */
    lineColor?: string;
    /** 填充颜色值 */
    fillColor?: string;
    /** 圆角半径：单一数值(4角相同) 或 4 个圆角组成的数组 [左上,右上,右下,左下] */
    cornerRadius?: number | number[];
    /** 自定义多边形顶点坐标数组 [x0, y0, x1, y1, ...] (仅 shape="polygon" 时生效) */
    points?: number[];
    /** 正多边形边数，默认 3 (仅 shape="regularPolygon" 时生效) */
    sides?: number;
    /** 正多边形起始角度，默认 0 (仅 shape="regularPolygon" 时生效) */
    startAngle?: number;
    /** 正多边形各顶点半径比例数组，可用于绘制星形等 (仅 shape="regularPolygon" 时生效) */
    distances?: number[];
};
