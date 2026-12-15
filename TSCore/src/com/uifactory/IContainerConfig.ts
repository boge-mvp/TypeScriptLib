import {IButtonConfig} from "./IButtonConfig";
import {IComboBoxConfig} from "./IComboBoxConfig";
import {IFlexBoxConfig} from "./IFlexBoxConfig";
import {ILabelConfig} from "./ILabelConfig";
import {IListConfig} from "./IListConfig";
import {IPanelConfig} from "./IPanelConfig";
import {IProgressBarConfig} from "./IProgressBarConfig";
import {IScrollBarConfig} from "./IScrollBarConfig";
import {ISliderConfig} from "./ISliderConfig";
import {ISpineConfig} from "./ISpineConfig";
import {ITreeConfig} from "./ITreeConfig";

/**
 * 面板/容器类组件配置联合类型（包含所有具备独立容器或复合面板能力的组件）
 */
export type IContainerConfig =
    | IPanelConfig
    | IButtonConfig
    | ILabelConfig
    | IFlexBoxConfig
    | IListConfig
    | IComboBoxConfig
    | IProgressBarConfig
    | IScrollBarConfig
    | ISliderConfig
    | ISpineConfig
    | ITreeConfig;
