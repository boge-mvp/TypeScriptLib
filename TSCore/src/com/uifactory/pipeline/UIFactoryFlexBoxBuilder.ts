import { IBaseElementConfig } from "../config/IBaseElementConfig";
import { IFlexBoxConfig } from "../config/IFlexBoxConfig";
import { UIFactory } from "../UIFactory";
import { UIFactoryExtensions } from "./UIFactoryExtensions";
import { UIFactoryLayout } from "./UIFactoryLayout";
import { UIFactoryPanelBuilder } from "./UIFactoryPanelBuilder";
import { UIFactoryPipeline } from "./UIFactoryPipeline";

/**
 * 独立 Flexbox 弹性流式容器构建管线执行器
 *
 * 专职处理 `type: "flexbox"` 的两遍测量、流式折行、主/交叉轴对齐与流式定位，
 * 与标准 FGUI 单遍构造器 `UIFactoryPanelBuilder` 彻底隔离。
 */
export class UIFactoryFlexBoxBuilder {

    public static fillFlexBox(flexNode: fgui.GComponent, elData: IBaseElementConfig & Partial<IFlexBoxConfig>): void {
        flexNode["_buildingDisplayList"] = true;
        fgui.UIPackage._constructing++;

        try {
            let initW = elData.width || flexNode.width || 0;
            let initH = elData.height || flexNode.height || 0;

            flexNode.sourceWidth = initW;
            flexNode.sourceHeight = initH;
            flexNode.initWidth = initW;
            flexNode.initHeight = initH;
            flexNode.setSize(initW, initH);

            let overflowVal: fgui.OverflowType | undefined = undefined;
            if (typeof elData.overflow === "string") {
                const key = elData.overflow.firstUpperCase() as keyof typeof fgui.OverflowType;
                overflowVal = fgui.OverflowType[key];
            } else if (typeof elData.overflow === "number") {
                overflowVal = elData.overflow;
            }
            if (overflowVal === fgui.OverflowType.Scroll) {
                if (elData.padding) {
                    flexNode.margin.top = elData.padding.top ?? 0;
                    flexNode.margin.bottom = elData.padding.bottom ?? 0;
                    flexNode.margin.left = elData.padding.left ?? 0;
                    flexNode.margin.right = elData.padding.right ?? 0;
                }
                UIFactoryPanelBuilder.setupNativeScroll(flexNode, elData);
            } else if (overflowVal != null) {
                flexNode["setupOverflow"](overflowVal);
            }

            if (elData.controllers && elData.controllers.length > 0) {
                for (const ctrlData of elData.controllers) {
                    UIFactory.createController(ctrlData, flexNode);
                }
            }

            if (overflowVal === fgui.OverflowType.Scroll && elData.pageController && flexNode.scrollPane) {
                const targetCtrl = typeof elData.pageController === "string"
                    ? flexNode.getController(elData.pageController)
                    : elData.pageController;
                if (targetCtrl) {
                    flexNode.scrollPane.pageController = targetCtrl;
                }
            }

            const childElements = (Array.isArray(elData.elements) ? elData.elements.filter(el => el != null) : []).map(el => UIFactory.resolveElementConfig(el));
            let panelMaxHeight = elData.height || 0;
            let panelMaxWidth = elData.width || 0;

            const isVerticalFlow = elData.layoutType === "vertical";
            const isHorizontalFlow = elData.layoutType === "horizontal";

            const padTop = elData.padding?.top ?? 0;
            const padBottom = elData.padding?.bottom ?? 0;
            const padLeft = elData.padding?.left ?? 0;
            const padRight = elData.padding?.right ?? 0;

            const childNodes: Nullable<fgui.GObject>[] = [];
            let totalH = 0;
            let totalW = 0;
            let maxChildH = 0;
            let maxChildW = 0;
            let flowChildCount = 0;

            let wrapCurrentX = padLeft;
            let wrapCurrentRowMaxH = 0;
            let wrapTotalH = 0;
            let wrapHasItemInRow = false;
            const maxLineWidth = (initW > 0 ? initW : 0) - padRight;

            const configuredIds = new Set<string>();
            // Phase 1: 实例化与流式尺寸预测量
            for (let i = 0; i < childElements.length; i++) {
                const childData = childElements[i];
                if (childData.id) configuredIds.add(childData.id);
                const childNode = UIFactory.createElement<fgui.GObject>(childData, childData.width || 0, childData.height || 0);
                if (childNode) {
                    childNode["_underConstruct"] = true;
                    childNodes.push(childNode);
                    const childIsAbsolute = childData.position === "absolute";
                    if (!childIsAbsolute) {
                        flowChildCount++;
                        const layout = childData.layout || {};
                        const scaleY = childNode.scaleY != null ? Math.abs(childNode.scaleY) : 1;
                        const scaleX = childNode.scaleX != null ? Math.abs(childNode.scaleX) : 1;
                        const elH = childNode.height * scaleY;
                        const elW = childNode.width * scaleX;

                        if (isVerticalFlow) {
                            const offsetY = layout.offsetY || 0;
                            const gapValue = (i > 0 && elData.gap != null) ? elData.gap : 0;
                            totalH += offsetY + gapValue + elH;
                        } else if (isHorizontalFlow && !elData.flexWrap) {
                            const offsetX = layout.offsetX || 0;
                            const gapValue = (i > 0 && elData.gap != null) ? elData.gap : 0;
                            totalW += offsetX + gapValue + elW;
                        } else if (isHorizontalFlow && elData.flexWrap) {
                            const offsetX = layout.offsetX || 0;
                            const offsetY = layout.offsetY || 0;
                            const gapValue = (wrapHasItemInRow && elData.gap != null) ? elData.gap : 0;
                            const projectedX = wrapCurrentX + offsetX + gapValue + elW;
                            const currentItemH = offsetY + elH;

                            if (wrapHasItemInRow && projectedX > maxLineWidth && maxLineWidth > padLeft) {
                                const rowGap = elData.gap ?? 0;
                                wrapTotalH += wrapCurrentRowMaxH + rowGap;
                                wrapCurrentRowMaxH = currentItemH;
                                wrapCurrentX = padLeft + offsetX + elW;
                            } else {
                                wrapCurrentX = wrapCurrentX + offsetX + gapValue + elW;
                                if (currentItemH > wrapCurrentRowMaxH) {
                                    wrapCurrentRowMaxH = currentItemH;
                                }
                                wrapHasItemInRow = true;
                            }
                        }

                        if (elH > maxChildH) maxChildH = elH;
                        if (elW > maxChildW) maxChildW = elW;
                    }
                } else {
                    childNodes.push(null);
                }
            }

            if (wrapHasItemInRow) {
                wrapTotalH += wrapCurrentRowMaxH;
            }

            if (!elData.height) {
                if (isVerticalFlow && totalH > 0) {
                    initH = totalH + padTop + padBottom;
                } else if (isHorizontalFlow && elData.flexWrap && wrapTotalH > 0) {
                    initH = wrapTotalH + padTop + padBottom;
                } else if (isHorizontalFlow && maxChildH > 0) {
                    initH = maxChildH + padTop + padBottom;
                }
            }
            if (!elData.width) {
                if (isHorizontalFlow && !elData.flexWrap && totalW > 0) {
                    initW = totalW + padLeft + padRight;
                } else if (isVerticalFlow && maxChildW > 0) {
                    initW = maxChildW + padLeft + padRight;
                }
            }

            flexNode.sourceWidth = initW;
            flexNode.sourceHeight = initH;
            flexNode.initWidth = initW;
            flexNode.initHeight = initH;
            flexNode.setSize(initW, initH);

            for (let i = 0; i < childNodes.length; i++) {
                const childNode = childNodes[i];
                if (childNode) {
                    childNode.parent = flexNode;
                    flexNode["_children"].push(childNode);
                }
            }

            let startOffsetY = 0;
            let startOffsetX = 0;
            const justifyContent = elData.justifyContent;
            let perGapSpaceX = 0;
            let perGapSpaceY = 0;
            if (justifyContent && justifyContent !== "flex-start") {
                if (isVerticalFlow && initH > 0) {
                    const availableH = initH - padTop - padBottom;
                    const freeSpaceH = availableH - totalH;
                    if (freeSpaceH > 0) {
                        if (justifyContent === "center") startOffsetY = freeSpaceH / 2;
                        else if (justifyContent === "flex-end") startOffsetY = freeSpaceH;
                        else if (justifyContent === "space-between" && flowChildCount > 1) perGapSpaceY = freeSpaceH / (flowChildCount - 1);
                        else if (justifyContent === "space-around" && flowChildCount > 0) {
                            const unit = freeSpaceH / flowChildCount;
                            startOffsetY = unit / 2;
                            perGapSpaceY = unit;
                        }
                    }
                } else if (isHorizontalFlow && !elData.flexWrap && initW > 0) {
                    const availableW = initW - padLeft - padRight;
                    const freeSpaceW = availableW - totalW;
                    if (freeSpaceW > 0) {
                        if (justifyContent === "center") startOffsetX = freeSpaceW / 2;
                        else if (justifyContent === "flex-end") startOffsetX = freeSpaceW;
                        else if (justifyContent === "space-between" && flowChildCount > 1) perGapSpaceX = freeSpaceW / (flowChildCount - 1);
                        else if (justifyContent === "space-around" && flowChildCount > 0) {
                            const unit = freeSpaceW / flowChildCount;
                            startOffsetX = unit / 2;
                            perGapSpaceX = unit;
                        }
                    }
                }
            }

            const flowState = {
                accumulatedX: padLeft + startOffsetX,
                accumulatedY: padTop + startOffsetY,
                perGapSpaceX,
                perGapSpaceY,
                lastNode: null as Nullable<fgui.GObject>,
                currentRowMaxHeight: 0,
                index: 0
            };

            let minChildY = Infinity;
            let minChildX = Infinity;

            // Phase 2: 流式排版定位
            for (let i = 0; i < childElements.length; i++) {
                const childData = childElements[i];
                const childNode = childNodes[i];
                if (childNode) {
                    flowState.index = i;
                    const posInfo = UIFactoryLayout.setupElementPosition(childNode, childData, initW, initH, elData, flowState);
                    flowState.lastNode = childNode;

                    const actualBottom = posInfo.targetY + posInfo.elH;
                    const actualRight = posInfo.targetX + posInfo.elW;
                    if (actualBottom > panelMaxHeight) panelMaxHeight = actualBottom;
                    if (actualRight > panelMaxWidth) panelMaxWidth = actualRight;
                    if (childNode.y < minChildY) minChildY = childNode.y;
                    if (childNode.x < minChildX) minChildX = childNode.x;
                }
            }
            UIFactoryPipeline.resolveIdCollisions(flexNode, configuredIds);

            // Phase 2.5: Relations 装配
            for (let i = 0; i < childElements.length; i++) {
                const childData = childElements[i];
                const childNode = childNodes[i];
                if (childNode && childData.relations && Array.isArray(childData.relations)) {
                    for (const r of childData.relations) {
                        let targetNode: Nullable<fgui.GObject> = flexNode;
                        if (r.target && r.target !== "parent") {
                            targetNode = UIFactoryPipeline.resolveChild(flexNode, r.target);
                        }
                        if (targetNode) {
                            let relType = r.type;
                            if (typeof relType === "string") {
                                const relKey = relType as keyof typeof fgui.RelationType;
                                relType = fgui.RelationType[relKey] != null ? fgui.RelationType[relKey] : relType;
                            }
                            childNode.addRelation(targetNode, relType as number, r.usePercent || false);
                        }
                    }
                }
            }

            // Phase 3: setup_afterAdd
            for (let i = 0; i < childElements.length; i++) {
                const childData = childElements[i];
                const childNode = childNodes[i];
                if (childNode) {
                    UIFactoryPipeline.setup_afterAdd(childNode, childData, flexNode, i, UIFactory.setupElementGears);
                }
            }

            if (!isVerticalFlow && !elData.height && minChildY < Infinity && minChildY > 0) {
                panelMaxHeight += minChildY;
            }
            const finalMaxHeight = panelMaxHeight + flexNode.margin.top + flexNode.margin.bottom;
            if (finalMaxHeight > flexNode.height && (!elData.height || !flexNode.scrollPane)) {
                flexNode.height = finalMaxHeight;
            }

            if (!isHorizontalFlow && !elData.width && minChildX < Infinity && minChildX > 0) {
                panelMaxWidth += minChildX;
            }
            const finalMaxWidth = panelMaxWidth + flexNode.margin.left + flexNode.margin.right;
            if (finalMaxWidth > flexNode.width && !elData.width) {
                flexNode.width = finalMaxWidth;
            }

            if (elData.background) {
                flexNode.drawBackground(elData.background);
            }

            if (elData.transitions && elData.transitions.length > 0) {
                for (const transData of elData.transitions) {
                    UIFactory.createTransition(transData, flexNode);
                }
            }

            // Block 4: 1:1 对齐 constructFromResource2 的 opaque -> setMask 时序
            if (elData.opaque != null) {
                flexNode.opaque = elData.opaque;
            }

            if (elData.mask) {
                const maskObj = UIFactoryPipeline.resolveChild(flexNode, elData.mask);
                if (maskObj) {
                    flexNode.setMask(maskObj.displayObject, !!elData.maskInverted);
                }
            }

            UIFactoryPipeline.resolvePendingChangePageActions(flexNode);
            flexNode.applyAllControllers();

            flexNode["_buildingDisplayList"] = false;
            flexNode["_underConstruct"] = false;

            flexNode["buildNativeDisplayList"]();
            flexNode.setBoundsChangedFlag();

            UIFactory.setupComponentExtension(flexNode, elData);
            UIFactoryExtensions.bindScrollBarTargets(flexNode, childElements);

            flexNode["onConstruct"]();
            UIFactory.onNodeConstructed?.(flexNode);
        } finally {
            fgui.UIPackage._constructing--;
        }
    }
}
