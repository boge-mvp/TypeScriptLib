import { IButtonConfig } from "./IButtonConfig";
import { IGraphConfig } from "./IGraphConfig";
import { IIconConfig } from "./IIconConfig";
import { IListConfig } from "./IListConfig";
import { IPanelConfig } from "./IPanelConfig";
import { ITextConfig } from "./ITextConfig";
import { IInputConfig } from "./IInputConfig";
import { ISliderConfig } from "./ISliderConfig";
import { IProgressBarConfig } from "./IProgressBarConfig";
import { IGroupConfig } from "./IGroupConfig";
import { ILabelConfig } from "./ILabelConfig";
import { IComboBoxConfig } from "./IComboBoxConfig";
import { IScrollBarConfig } from "./IScrollBarConfig";
import { ITreeConfig } from "./ITreeConfig";
import { IMovieClipConfig } from "./IMovieClipConfig";
import { ISpineConfig } from "./ISpineConfig";
import { IImageConfig } from "./IImageConfig";
import { IFlexBoxConfig } from "./IFlexBoxConfig";
import { IShaderGraphConfig } from "./IShaderGraphConfig";

/**
 * 页面所有组件配置的多态联合类型 (对齐官方原生组件体系 + 独立 Flexbox/Spine/ShaderGraph 扩展组件)
 */
export type IElementConfig =
    | ITextConfig
    | IInputConfig
    | IIconConfig
    | IGraphConfig
    | IShaderGraphConfig
    | IPanelConfig
    | IFlexBoxConfig
    | IListConfig
    | IButtonConfig
    | ISliderConfig
    | IProgressBarConfig
    | IGroupConfig
    | ILabelConfig
    | IComboBoxConfig
    | IScrollBarConfig
    | ITreeConfig
    | IMovieClipConfig
    | ISpineConfig
    | IImageConfig;
