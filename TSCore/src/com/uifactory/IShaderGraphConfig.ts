import { IBaseElementConfig } from "./IBaseElementConfig";

/**
 * 矢量图元公共填充与描边样式基接口
 */
export interface IShaderGraphVectorFillStyle {
    /** 填充颜色（十六进制，如 "#1e293b"） */
    fillColor?: string;
    /** 边框线条颜色 */
    lineColor?: string;
    /** 边框线宽（像素） */
    lineSize?: number;
}

/**
 * 矢量图元公共矩形包围盒位置尺寸基接口（默认铺满 ShaderGraph 节点自身宽高）
 */
export interface IShaderGraphVectorBounds {
    /** 局部 X 坐标（默认 0） */
    x?: number;
    /** 局部 Y 坐标（默认 0） */
    y?: number;
    /** 局部宽度（默认取节点自身 width） */
    width?: number;
    /** 局部高度（默认取节点自身 height） */
    height?: number;
}

/**
 * 1. 直角矩形矢量图元配置
 */
export interface IShaderGraphRectItem extends IShaderGraphVectorFillStyle, IShaderGraphVectorBounds {
    /** 形状类型：直角矩形 */
    shape: "rect";
}

/**
 * 2. 圆角矩形矢量图元配置
 */
export interface IShaderGraphRoundRectItem extends IShaderGraphVectorFillStyle, IShaderGraphVectorBounds {
    /** 形状类型：圆角矩形 */
    shape: "roundRect";
    /** 圆角半径（支持单数字或四角独立数组 [lt, rt, rb, lb]） */
    cornerRadius: number | number[];
}

/**
 * 3. 椭圆/正圆矢量图元配置
 */
export interface IShaderGraphEllipseItem extends IShaderGraphVectorFillStyle, IShaderGraphVectorBounds {
    /** 形状类型：椭圆 */
    shape: "ellipse";
}

/**
 * 4. 正多边形/星形矢量图元配置
 */
export interface IShaderGraphRegularPolygonItem extends IShaderGraphVectorFillStyle, IShaderGraphVectorBounds {
    /** 形状类型：正多边形/星形 */
    shape: "regularPolygon";
    /** 正多边形边数（默认 3） */
    sides?: number;
    /** 初始旋转角度（默认 0） */
    startAngle?: number;
    /** 各顶点向径比例数组（用于调制五角星、八角星等） */
    distances?: number[];
}

/**
 * 5. 自由多边形矢量图元配置
 */
export interface IShaderGraphPolygonItem extends IShaderGraphVectorFillStyle {
    /** 形状类型：自由多边形 */
    shape: "polygon";
    /** 多边形顶点坐标数组 [x1, y1, x2, y2, ...] */
    points: number[];
    /** 局部 X 偏移（默认 0） */
    x?: number;
    /** 局部 Y 偏移（默认 0） */
    y?: number;
}

/**
 * 6. 线段矢量图元配置
 */
export interface IShaderGraphLineItem {
    /** 形状类型：线段 */
    shape: "line";
    /** 起点 X */
    fromX: number;
    /** 起点 Y */
    fromY: number;
    /** 终点 X */
    toX: number;
    /** 终点 Y */
    toY: number;
    /** 线段颜色 */
    lineColor: string;
    /** 线宽（像素，默认 2） */
    lineWidth?: number;
}

/**
 * 7. 矢量文本图元配置
 */
export interface IShaderGraphTextItem {
    /** 形状类型：矢量文本 */
    shape: "text";
    /** 文本内容（支持 \n 换行） */
    text: string;
    /** 局部 X 坐标（默认 0） */
    x?: number;
    /** 局部 Y 坐标（默认 0） */
    y?: number;
    /** 文本框宽度（默认取节点自身 width） */
    width?: number;
    /** 字体大小（默认 14） */
    fontSize?: number;
    /** 文字颜色（默认 "#ffffff"） */
    color?: string;
    /** 水平对齐方式 */
    align?: "left" | "center" | "right";
    /** 描边颜色（留空则无描边） */
    borderColor?: string;
    /** 描边线宽（默认 2） */
    lineWidth?: number;
    /** 是否加粗 */
    bold?: boolean;
}

/**
 * 矢量图元绘制指令联合类型（按 shape 正交区分，各类型仅暴露合法私有字段）
 */
export type IShaderGraphVectorItem =
    | IShaderGraphRectItem
    | IShaderGraphRoundRectItem
    | IShaderGraphEllipseItem
    | IShaderGraphRegularPolygonItem
    | IShaderGraphPolygonItem
    | IShaderGraphLineItem
    | IShaderGraphTextItem;

/**
 * 独立命名矢量图层配置
 */
export interface IShaderGraphVectorLayerConfig {
    /** 图层名称（如 "bg", "reticle", "title" 或默认 "graphics"） */
    name: string;
    /** 初始是否启用显示（默认 true） */
    enabled?: boolean;
    /** 该图层内的矢量图元绘制指令列表 */
    items: IShaderGraphVectorItem[];
}

/**
 * GPU 2D 着色器 Pass 配置
 */
export interface IShaderGraphPassConfig {
    /** Pass 唯一名称（用于运行时 setUniform / setShaderEnabled / setRenderOrder） */
    name: string;
    /** 顶点着色器源码或已通过 ShaderCompiler.registerSource 注册的 key（必填） */
    vs: string;
    /** 片段着色器源码或已通过 ShaderCompiler.registerSource 注册的 key（必填） */
    fs: string;
    /** 初始 Uniform 参数键值对 */
    uniforms?: Record<string, number | number[] | boolean>;
    /** 初始是否启用（默认 true） */
    enabled?: boolean;
    /** 混合模式（如 "lighter"） */
    blendMode?: string;
}

/**
 * GPU 2D 着色器复合图元配置协议 (IShaderGraphConfig)
 *
 * 架构定位：专用于 GPU 2D Shader 渲染、多 Pass 通道叠加与自由编排独立命名矢量图层与着色器的光栅化层级。
 * JSON 配置标识符推荐使用全小写 "shadergraph"，底层自动支持任意大小写（如 "shaderGraph"、"ShaderGraph"）的容错解析。
 */
export interface IShaderGraphConfig extends IBaseElementConfig {
    /** 组件类型标识符 */
    type: "shadergraph";

    /** 单图元快捷几何形状类型，默认为 "none"（纯着色器或使用 vectors 分层时推荐） */
    shape?: "none" | "rect" | "ellipse" | "polygon" | "regularPolygon";

    /** 单图元快捷填充颜色（十六进制，如 "#1e293b"） */
    fillColor?: string;

    /** 单图元快捷边框线条颜色 */
    lineColor?: string;

    /** 单图元快捷边框线宽（像素） */
    lineSize?: number;

    /** 单图元快捷圆角半径（支持单数字或四角独立数组 [lt, rt, rb, lb]） */
    cornerRadius?: number | number[];

    /** 单图元快捷多边形顶点坐标（shape === "polygon"） */
    points?: number[];

    /** 单图元快捷正多边形边数（shape === "regularPolygon"） */
    sides?: number;

    /** 单图元快捷正多边形初始旋转角度 */
    startAngle?: number;

    /** 单图元快捷正多边形各顶点向径比例数组 */
    distances?: number[];

    /** 多矢量独立分层声明列表（支持将底板、准星、文字等绘制到不同命名图层，各自独立显隐与调序） */
    vectors?: IShaderGraphVectorLayerConfig[];

    /** 多 Pass 着色器声明列表（vs/fs 需通过 ShaderCompiler.registerSource 注册 key 后引用） */
    shaders?: IShaderGraphPassConfig[];

    /** 自定义矢量图层与 ShaderPass 的光栅化渲染顺序（自底向上，如 ["bg", "flow", "reticle", "title"]） */
    renderOrder?: string[];
}
