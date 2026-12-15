import {IContainerConfig} from "./IContainerConfig";
import {IPanelConfig} from "./IPanelConfig";

/**
 * 动态网格/滚动列表配置
 */
export type IListConfig = Omit<IPanelConfig, "type"> & {
    /** 元素类型：固定为 "list" */
    type: "list";
    /** 默认子项资源 URL */
    defaultItem?: string;
    /** 列表项排列布局 */
    listLayout?: "SingleColumn" | "SingleRow" | "FlowHorizontal" | "FlowVertical" | "Pagination";
    /** 列表单选/多选交互模式 ("Single" | "Multiple" | "Multiple_SingleClick" | "None" 或数字) */
    selectionMode?: number | "Single" | "Multiple" | "Multiple_SingleClick" | "None";
    /** 初始默认选中的子项索引 (默认为 -1 或 0) */
    selectedIndex?: number;
    /** 双向绑定的选择状态控制器 (名称或 Controller 实例) */
    selectionController?: string | fgui.Controller;
    /** 双向绑定的滚动分页控制器 (名称或 Controller 实例，挂载至 scrollPane.pageController) */
    pageController?: string | fgui.Controller;
    /** 行间距 */
    lineGap?: number;
    /** 列间距 */
    columnGap?: number;
    /** 列表整体在水平方向的对齐方式 */
    align?: "left" | "center" | "right";
    /** 列表整体在垂直方向的对齐方式 */
    verticalAlign?: "top" | "middle" | "bottom";
    /** 面板内部嵌套的一维层级容器/面板子级元件列表 */
    elements?: IContainerConfig[];
    /** 列表项行数，仅在 listLayout 为 Pagination 或 FlowVertical 时有效 */
    lineCount?: number;
    /** 列表项列数，仅在 listLayout 为 FlowHorizontal 或 Pagination 时有效 */
    columnCount?: number;
    /** 是否随列表视口尺寸变化自动调整子项大小（对应 fgui.GList.autoResizeItem） */
    autoResizeItem?: boolean;
};
