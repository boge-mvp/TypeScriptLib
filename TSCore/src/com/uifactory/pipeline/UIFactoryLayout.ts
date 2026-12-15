import { IElementConfig } from "../config/IElementConfig";
import { IBaseElementConfig } from "../config/IBaseElementConfig";
import { IViewConfig } from "../config/IViewConfig";
import { IFlexBoxConfig } from "../config/IFlexBoxConfig";
import { IFlowLayoutState } from "../config/IFlowLayoutState";
import { IPanelConfig } from "../config/IPanelConfig";
import { ILayoutConfig } from "../config/ILayoutConfig";

/**
 * UIFactory 两遍测量排版与物理定位引擎
 *
 * 核心特性：
 * 1. 优先级决策链（Priority Decision Chain）：
 *    - 绝对定位最高：若显式声明了 x 或 y，直接使用该物理坐标，忽略流式排版；
 *    - 相对百分比定位次之：若 layout 声明了 leftPercent / topPercent 等浮点比例，按容器尺寸精确换算；
 *    - 经典对齐模式兜底：通过 alignX / alignY 结合 offsetX / offsetY 换算物理像素。
 * 2. 缩放校准防漂移模型（Scale Correction）：
 *    - 计算占位空间时采用 `Math.abs(scaleX) * width` 真实物理包围盒，避免镜像（scaleX < 0）或缩放导致原点错位。
 * 3. 弹性流式排版与折行 (Flexbox Flow & Flex Wrap)：
 *    - 支持 horizontal / vertical 流式累计、justifyContent 主轴对齐、alignItems 交叉轴对齐与 flexWrap 自动换行。
 */
export class UIFactoryLayout {

    /**
     * 【物理定位与弹性排版核心计算函数】
     *
     * 运行时动态计算元件在宿主容器中的目标像素坐标 (targetX, targetY) 与真实物理占用尺寸 (elW, elH)。
     *
     * @param node 待排版的 FGUI 显示对象
     * @param elData 元件声明式配置
     * @param containerW 容器计算宽度
     * @param containerH 容器计算高度
     * @param parentData 父容器全局配置（含 layoutType、alignItems、padding 等）
     * @param flowState 流式排版累计状态上下文
     * @returns 包含 targetX, targetY, elW, elH 的排版几何结果
     */
    public static setupElementPosition(
        node: fgui.GObject,
        elData: IElementConfig,
        containerW: number,
        containerH: number,
        parentData?: IBaseElementConfig & IViewConfig & Partial<IFlexBoxConfig>,
        flowState?: IFlowLayoutState
    ): { targetX: number; targetY: number; elW: number; elH: number; } {
        const layout = elData.layout || {};
        const parentLayoutType = parentData?.layoutType;
        const parentAlignItems = parentData?.alignItems;
        const isVerticalFlow = parentLayoutType === "vertical";
        const isHorizontalFlow = parentLayoutType === "horizontal";
        const isPositionAbsolute = elData.position === "absolute";

        const hasLeftPct = layout.leftPercent !== undefined;
        const hasRightPct = layout.rightPercent !== undefined;
        const hasAlignX = layout.alignX !== undefined;
        if ((hasLeftPct || hasRightPct) && hasAlignX) {
            throw new Error(`[LayoutError] Element '${node.name || "unnamed"}' has conflicting layout properties! Horizontal percentage positioning and absolute horizontal alignment cannot be configured at the same time!`);
        }

        const hasTopPct = layout.topPercent !== undefined;
        const hasBottomPct = layout.bottomPercent !== undefined;
        const hasAlignY = layout.alignY !== undefined;
        if ((hasTopPct || hasBottomPct) && hasAlignY) {
            throw new Error(`[LayoutError] Element '${node.name || "unnamed"}' has conflicting layout properties! Vertical percentage positioning and absolute vertical alignment cannot be configured at the same time!`);
        }

        const scaleX = node.scaleX !== undefined ? Math.abs(node.scaleX) : 1;
        const scaleY = node.scaleY !== undefined ? Math.abs(node.scaleY) : 1;
        const elW = node.width * scaleX;
        const elH = node.height * scaleY;

        let targetX = 0;
        let targetY = 0;

        const parentPadding = parentData?.padding;
        const padTop = parentPadding?.top ?? 0;
        const padBottom = parentPadding?.bottom ?? 0;
        const padLeft = parentPadding?.left ?? 0;
        const padRight = parentPadding?.right ?? 0;

        const contentW = containerW - padLeft - padRight;
        const contentH = containerH - padTop - padBottom;

        const applyPadLeft = 0;
        const applyPadTop = 0;

        const hasFlow = !!flowState && !isPositionAbsolute;
        const isMainAxisX = hasFlow && isHorizontalFlow;
        const isMainAxisY = hasFlow && isVerticalFlow;
        const isFlexWrapY = hasFlow && isHorizontalFlow && parentData?.flexWrap;

        // ==========================================
        // 3.1 水平方向位置换算 (targetX)
        // ==========================================
        if (isMainAxisX && flowState) {
            const offsetX = layout.offsetX || 0;
            let gapValue = (flowState.index > 0 && parentData?.gap !== undefined) ? parentData.gap : 0;
            gapValue += (flowState.index > 0) ? (flowState.perGapSpaceX || 0) : 0;

            if (parentData?.flexWrap && flowState.lastNode) {
                const projectedX = flowState.accumulatedX + offsetX + gapValue + elW;
                const maxW = containerW - padRight;
                if (projectedX > maxW) {
                    const rowGap = parentData.gap ?? 0;
                    flowState.accumulatedY += flowState.currentRowMaxHeight + rowGap;
                    flowState.currentRowMaxHeight = 0;
                    flowState.accumulatedX = padLeft;
                    flowState.lastNode = null;
                    gapValue = 0;
                }
            }

            targetX = flowState.accumulatedX + offsetX + gapValue;
            if (!isPositionAbsolute) flowState.accumulatedX = targetX + elW;
        } else {
            if (elData.x !== undefined) {
                targetX = elData.x;
            } else {
                let alignX = layout.alignX;
                if (layout.leftPercent === undefined && layout.rightPercent === undefined && alignX === undefined) {
                    if (parentLayoutType === "vertical" && parentAlignItems) {
                        if (parentAlignItems === "center") {
                            alignX = "center";
                        } else if (parentAlignItems === "flex-end") {
                            alignX = "right";
                        } else {
                            alignX = "left";
                        }
                    }
                }
                if (alignX === undefined) {
                    alignX = "left";
                }

                if (layout.leftPercent !== undefined) {
                    targetX = applyPadLeft + (contentW - elW) * layout.leftPercent;
                } else if (layout.rightPercent !== undefined) {
                    targetX = applyPadLeft + (contentW - elW) * (1 - layout.rightPercent);
                } else {
                    const offsetX = layout.offsetX || 0;
                    if (alignX === "left") {
                        targetX = applyPadLeft + offsetX;
                    } else if (alignX === "right") {
                        targetX = contentW > 0 ? (applyPadLeft + contentW - elW + offsetX) : (applyPadLeft + offsetX);
                    } else if (alignX === "center") {
                        targetX = contentW > 0 ? (applyPadLeft + (contentW - elW) / 2 + offsetX) : (applyPadLeft + offsetX);
                    }
                }
            }
        }

        // ==========================================
        // 3.2 垂直方向位置换算 (targetY)
        // ==========================================
        if (isMainAxisY && flowState) {
            const offsetY = layout.offsetY || 0;
            let gapValue = (flowState.index > 0 && parentData?.gap !== undefined) ? parentData.gap : 0;
            gapValue += (flowState.index > 0) ? (flowState.perGapSpaceY || 0) : 0;
            targetY = flowState.accumulatedY + offsetY + gapValue;
            if (!isPositionAbsolute) flowState.accumulatedY = targetY + elH;
        } else if (isFlexWrapY && flowState) {
            targetY = flowState.accumulatedY + (layout.offsetY || 0);
            const currentElHeight = (layout.offsetY || 0) + elH;
            if (currentElHeight > flowState.currentRowMaxHeight) {
                flowState.currentRowMaxHeight = currentElHeight;
            }
        } else {
            if (elData.y !== undefined) {
                targetY = elData.y;
            } else {
                let alignY = layout.alignY;
                if (layout.topPercent === undefined && layout.bottomPercent === undefined && alignY === undefined) {
                    if (parentLayoutType === "horizontal" && parentAlignItems) {
                        if (parentAlignItems === "center") {
                            alignY = "middle";
                        } else if (parentAlignItems === "flex-end") {
                            alignY = "bottom";
                        } else {
                            alignY = "top";
                        }
                    }
                }
                if (alignY === undefined) {
                    alignY = "top";
                }

                if (layout.topPercent !== undefined) {
                    targetY = applyPadTop + (contentH - elH) * layout.topPercent;
                } else if (layout.bottomPercent !== undefined) {
                    targetY = applyPadTop + (contentH - elH) * (1 - layout.bottomPercent);
                } else {
                    const offsetY = layout.offsetY || 0;
                    if (alignY === "top") {
                        targetY = applyPadTop + offsetY;
                    } else if (alignY === "bottom") {
                        targetY = contentH > 0 ? (applyPadTop + contentH - elH + offsetY) : (applyPadTop + offsetY);
                    } else if (alignY === "middle") {
                        targetY = contentH > 0 ? (applyPadTop + (contentH - elH) / 2 + offsetY) : (applyPadTop + offsetY);
                    }
                }
            }
        }

        node.setXY(targetX, targetY);
        return { targetX, targetY, elW, elH };
    }

    /**
     * 【普通 Panel 专属前置数据预处理】
     *
     * 仅在校验阶段（validateLayoutConfig）调用：将普通 Panel（非 flexbox）子配置中的 `layout`
     * 直接转换为标准 FGUI `x` / `y` / `width` / `height` 与 `relations` 数组，并移除 `layout` 字段保证幂等。
     */
    public static transformPanelChildrenLayout(
        panelData: IPanelConfig | IFlexBoxConfig,
        pagePath: string = "root",
        resolveTemplate?: (src: string) => Nullable<IElementConfig>
    ): void {
        if (!panelData || panelData.type === "flexbox" || !Array.isArray(panelData.elements)) return;

        const pad = panelData.padding;
        const padLeft = pad?.left ?? 0;
        const padRight = pad?.right ?? 0;
        const padTop = pad?.top ?? 0;
        const padBottom = pad?.bottom ?? 0;

        let elementsMutated = false;
        const elements = [...panelData.elements];
        type IRelationItem = NonNullable<IBaseElementConfig["relations"]>[number];
        type IContainerChild = IElementConfig & {
            elements?: IElementConfig[];
            relations?: IRelationItem[];
            width?: number;
            height?: number;
            x?: number;
            y?: number;
            layout?: ILayoutConfig;
        };

        for (let i = 0; i < elements.length; i++) {
            const rawChild = elements[i];
            if (!rawChild) continue;

            if (rawChild.layout) {
                let effective: IElementConfig = rawChild;
                if (rawChild.src) {
                    if (!resolveTemplate) {
                        throw new Error(`[UIFactory] Missing template resolver for src "${rawChild.src}" in "${pagePath}".`);
                    }
                    const tpl = resolveTemplate(rawChild.src);
                    if (!tpl) {
                        throw new Error(
                            `[UIFactory] Layout conversion failed in "${pagePath}": element "${rawChild.name || `elements[${i}]`}" ` +
                            `references missing src template "${rawChild.src}".`
                        );
                    }
                    effective = { ...tpl, ...rawChild } as IElementConfig;
                }

                const layout = effective.layout!;
                const elName = effective.name || `elements[${i}]`;
                const hasLeftPct = layout.leftPercent !== undefined;
                const hasRightPct = layout.rightPercent !== undefined;
                const hasAlignX = layout.alignX !== undefined;
                if ((hasLeftPct || hasRightPct) && hasAlignX) {
                    throw new Error(`[LayoutError] Element '${elName}' in '${pagePath}' has conflicting layout properties! Horizontal percentage positioning and alignX cannot be configured at the same time!`);
                }

                const hasTopPct = layout.topPercent !== undefined;
                const hasBottomPct = layout.bottomPercent !== undefined;
                const hasAlignY = layout.alignY !== undefined;
                if ((hasTopPct || hasBottomPct) && hasAlignY) {
                    throw new Error(`[LayoutError] Element '${elName}' in '${pagePath}' has conflicting layout properties! Vertical percentage positioning and alignY cannot be configured at the same time!`);
                }

                const needsParentW = hasLeftPct || hasRightPct || layout.alignX === "center" || layout.alignX === "right";
                if (needsParentW && panelData.width === undefined) {
                    throw new Error(
                        `[UIFactory] Layout error in "${pagePath}": element "${elName}" uses parent-width-dependent layout, ` +
                        `but parent container has undefined width.`
                    );
                }

                const needsParentH = hasTopPct || hasBottomPct || layout.alignY === "middle" || layout.alignY === "bottom";
                if (needsParentH && panelData.height === undefined) {
                    throw new Error(
                        `[UIFactory] Layout error in "${pagePath}": element "${elName}" uses parent-height-dependent layout, ` +
                        `but parent container has undefined height.`
                    );
                }

                const viewW = Math.max(0, (panelData.width ?? 0) - padLeft - padRight);
                const viewH = Math.max(0, (panelData.height ?? 0) - padTop - padBottom);

                const sx = effective.scaleX !== undefined ? Math.abs(effective.scaleX) : (effective.scale !== undefined ? Math.abs(effective.scale) : 1);
                const sy = effective.scaleY !== undefined ? Math.abs(effective.scaleY) : (effective.scale !== undefined ? Math.abs(effective.scale) : 1);
                const elW = (effective.width ?? 0) * sx;
                const elH = (effective.height ?? 0) * sy;

                const converted: IContainerChild = { ...(rawChild as IContainerChild) };
                const relations: IRelationItem[] = Array.isArray(rawChild.relations)
                    ? [...rawChild.relations]
                    : (Array.isArray(effective.relations) ? [...effective.relations] : []);

                const appendRel = (type: IRelationItem["type"], usePercent: boolean = false) => {
                    const exists = relations.some(r => (!r.target || r.target === "parent") && r.type === type);
                    if (!exists) {
                        relations.push({ target: "parent", type, usePercent });
                    }
                };

                const hasHorizontal = hasLeftPct || hasRightPct || hasAlignX || layout.offsetX !== undefined;
                if (rawChild.x !== undefined) {
                    if (hasHorizontal) {
                        console.warn(`[UIFactory] Element "${elName}" in "${pagePath}" defines both explicit "x" and horizontal "layout"; explicit "x" takes precedence.`);
                    }
                } else if (hasHorizontal) {
                    const offsetX = layout.offsetX ?? 0;
                    let left = 0;
                    if (hasLeftPct && hasRightPct) {
                        left = viewW * layout.leftPercent! + offsetX;
                        const right = viewW * (1 - layout.rightPercent!);
                        converted.width = Math.max(0, right - left) / (sx || 1);
                        appendRel("Left_Left", true);
                        appendRel("RightExt_Right", true);
                    } else if (hasLeftPct) {
                        left = viewW * layout.leftPercent! + offsetX;
                        appendRel("Left_Left", true);
                    } else if (hasRightPct) {
                        left = viewW * (1 - layout.rightPercent!) - elW + offsetX;
                        appendRel("Right_Right", true);
                    } else if (layout.alignX === "center") {
                        left = (viewW - elW) * 0.5 + offsetX;
                        appendRel("Center_Center", false);
                    } else if (layout.alignX === "right") {
                        left = viewW - elW + offsetX;
                        appendRel("Right_Right", false);
                    } else {
                        left = offsetX;
                    }
                    if (effective.asAnchor) {
                        const px = effective.pivotX ?? 0;
                        const finalW = converted.width !== undefined ? converted.width * sx : elW;
                        left += px * finalW;
                    }
                    converted.x = left;
                }

                const hasVertical = hasTopPct || hasBottomPct || hasAlignY || layout.offsetY !== undefined;
                if (rawChild.y !== undefined) {
                    if (hasVertical) {
                        console.warn(`[UIFactory] Element "${elName}" in "${pagePath}" defines both explicit "y" and vertical "layout"; explicit "y" takes precedence.`);
                    }
                } else if (hasVertical) {
                    const offsetY = layout.offsetY ?? 0;
                    let top = 0;
                    if (hasTopPct && hasBottomPct) {
                        top = viewH * layout.topPercent! + offsetY;
                        const bottom = viewH * (1 - layout.bottomPercent!);
                        converted.height = Math.max(0, bottom - top) / (sy || 1);
                        appendRel("Top_Top", true);
                        appendRel("BottomExt_Bottom", true);
                    } else if (hasTopPct) {
                        top = viewH * layout.topPercent! + offsetY;
                        appendRel("Top_Top", true);
                    } else if (hasBottomPct) {
                        top = viewH * (1 - layout.bottomPercent!) - elH + offsetY;
                        appendRel("Bottom_Bottom", true);
                    } else if (layout.alignY === "middle") {
                        top = (viewH - elH) * 0.5 + offsetY;
                        appendRel("Middle_Middle", false);
                    } else if (layout.alignY === "bottom") {
                        top = viewH - elH + offsetY;
                        appendRel("Bottom_Bottom", false);
                    } else {
                        top = offsetY;
                    }
                    if (effective.asAnchor) {
                        const py = effective.pivotY ?? 0;
                        const finalH = converted.height !== undefined ? converted.height * sy : elH;
                        top += py * finalH;
                    }
                    converted.y = top;
                }

                if (relations.length > 0) {
                    converted.relations = relations;
                }
                delete converted.layout;
                elements[i] = converted as IElementConfig;
                elementsMutated = true;
            }

            const currentChild = elements[i] as IContainerChild;
            if (currentChild.type !== "flexbox" && Array.isArray(currentChild.elements) && currentChild.elements.length > 0) {
                UIFactoryLayout.transformPanelChildrenLayout(
                    currentChild as IPanelConfig,
                    `${pagePath} -> elements[${i}](${currentChild.name || currentChild.type})`,
                    resolveTemplate
                );
            }
        }

        if (elementsMutated) {
            panelData.elements = elements;
        }
    }
}
