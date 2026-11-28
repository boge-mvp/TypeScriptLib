import {IControllerConfig} from "./IControllerConfig";
import {IElementConfig} from "./IElementConfig";
import {IGraphConfig} from "./IGraphConfig";
import {IIconConfig} from "./IIconConfig";
import {IPaddingConfig} from "./IPaddingConfig";
import {ITransitionConfig} from "./ITransitionConfig";

/**
 * 容器视图通用配置（背景、子级、滚动、流式布局、控制器与动效）
 */
export type IViewConfig = {
    /** 容器挂载的控制器列表（支持多页面状态机与单选组控制） */
    controllers?: IControllerConfig[];
    /** 容器挂载的动效列表（支持补间动画与自动播放） */
    transitions?: ITransitionConfig[];
    /** 面板背景：可以是纯图片 URL、颜色值、也可以是嵌套的 icon/graph 元素配置或背景样式简写 */
    background?: string | IIconConfig | IGraphConfig | {
        color?: string;
        fillColor?: string;
        cornerRadius?: number | number[];
        lineSize?: number;
        lineColor?: string;
    };
    /** 面板内部嵌套的一维层级 Elements 子级元件列表 */
    elements?: IElementConfig[];
    /** 面板的安全内边距，主要在滚动时使用 */
    padding?: IPaddingConfig;
    /** 面板内容的滚动方式 (0 - 横向, 1 - 纵向, 2 - 双向) */
    scrollType?: number;
    /** 滚动容器双向绑定的分页控制器 (名称或 Controller 实例，挂载至 scrollPane.pageController) */
    pageController?: string | fgui.Controller;
    /** 垂直滚动条资源路径或配置名称 (1:1 对齐官方 ScrollPane vtScrollBarRes) */
    vtScrollBar?: string;
    /** 水平滚动条资源路径或配置名称 (1:1 对齐官方 ScrollPane hzScrollBarRes) */
    hzScrollBar?: string;
    /** 滚动条显示模式 ("default" | "visible" | "auto" | "hidden") */
    scrollBarDisplay?: "default" | "visible" | "auto" | "hidden";
    /** 滚动条是否浮动于视口之上 (不扣减视口宽高) */
    scrollBarFloating?: boolean;
    /** 垂直滚动条是否显示在左侧 */
    scrollBarDisplayOnLeft?: boolean;
    /** 滚动条内边距 */
    scrollBarMargin?: { top?: number; bottom?: number; left?: number; right?: number };
    /** 容器溢出裁剪状态 (0 - Visible, 1 - Hidden, 2 - Scroll) */
    overflow?: number | string;
    /** 容器自定义遮罩目标（子元件名称或路径） */
    mask?: string;
    /** 遮罩是否反向（反向遮罩/镂空效果） */
    maskInverted?: boolean;
};
