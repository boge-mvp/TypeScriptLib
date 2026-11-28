import {IBaseElementConfig} from "./IBaseElementConfig";
import {IViewConfig} from "./IViewConfig";

/**
 * 独立弹性流式布局容器配置协议 (`type: "flexbox"`)
 */
export type IFlexBoxConfig = IBaseElementConfig & IViewConfig & {
    /** 组件类型标识 */
    type: "flexbox";
    /**
     * 子级元件的流式排版方向：
     *  - "none": 传统绝对定位（默认）
     *  - "vertical": 纵向流式自动向下累加排布
     *  - "horizontal": 横向流式自动向右累加排布
     */
    layoutType?: "none" | "vertical" | "horizontal";
    /** 流式布局子元件固定像素间距 */
    gap?: number;
    /** 是否在 layoutType 为 "horizontal" 时启用弹性自适应折行 (Flex Wrap) */
    flexWrap?: boolean;
    /** 交叉轴子元件对齐方式 */
    alignItems?: "flex-start" | "center" | "flex-end" | "stretch";
    /** 主轴子元件排列对齐方式 */
    justifyContent?: "flex-start" | "center" | "flex-end" | "space-between" | "space-around" | "space-evenly";
};
