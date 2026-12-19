import { ITextConfig } from "./ITextConfig";

/**
 * 文本输入框元素配置 (实例化 fgui.GTextInput)
 * 继承自 ITextConfig 的文本样式与排版属性，并扩展原生输入交互专属配置。
 */
export interface IInputConfig extends Omit<ITextConfig, "type" | "isUbb"> {
    /** 元素类型：固定为 "input" */
    type: "input";
    /** 输入框提示文案 (对应 node.nativeInput.prompt，支持 UBB 颜色提取作为 promptColor 兜底) */
    promptText?: string;
    /** 输入框提示文案颜色值 (如: "#94a3b8"，对应 node.nativeInput.promptColor；未配置时若存在 UBB 解析产生的 lastColor 则自动兜底) */
    promptColor?: string;
    /** 是否为密码掩码输入 (对应官方二进制 GTextInput.setup_beforeAdd: password) */
    password?: boolean;
    /** 最大允许输入字符数 (对应官方二进制 GTextInput.setup_beforeAdd: maxChars) */
    maxLength?: number;
    /** 输入字符正则约束规则 (对应官方二进制 GTextInput.setup_beforeAdd: restrict) */
    restrict?: string;
    /** 软键盘类型 (对应官方二进制 GTextInput.setup_beforeAdd: keyboardType) */
    keyboardType?: "text" | "number" | "url";
}
