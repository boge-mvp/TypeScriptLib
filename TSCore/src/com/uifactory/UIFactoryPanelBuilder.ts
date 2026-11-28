import { IBaseElementConfig } from "./IBaseElementConfig";
import { IViewConfig } from "./IViewConfig";
import { UIFactory } from "./UIFactory";
import { UIFactoryExtensions } from "./UIFactoryExtensions";
import { UIFactoryPipeline } from "./UIFactoryPipeline";

/**
 * FGUI 五阶段容器构建管线执行器 (从 UIFactory 抽离以保持门面精简)
 */
export class UIFactoryPanelBuilder {

    /**
     * FGUI 官方五阶段标准初始管线协调器 (fillPanel)
     *
     * @param panelNode 待填充初始化的目标 GComponent 容器
     * @param elData 声明式容器配置
     */
    public static fillPanel(panelNode: fgui.GComponent, elData: IBaseElementConfig & IViewConfig): void {
        panelNode["_buildingDisplayList"] = true;
        fgui.UIPackage._constructing++;

        try {
            let initW = elData.width || panelNode.width || 0;
            let initH = elData.height || panelNode.height || 0;

            panelNode.sourceWidth = initW;
            panelNode.sourceHeight = initH;
            panelNode.initWidth = initW;
            panelNode.initHeight = initH;
            panelNode.setSize(initW, initH);

            let overflowVal: fgui.OverflowType | undefined = undefined;
            if (typeof elData.overflow === "string") {
                const key = elData.overflow.firstUpperCase() as keyof typeof fgui.OverflowType;
                overflowVal = fgui.OverflowType[key];
            } else if (typeof elData.overflow === "number") {
                overflowVal = elData.overflow;
            }
            if (overflowVal === fgui.OverflowType.Scroll) {
                if (elData.padding) {
                    panelNode.margin.top = elData.padding.top ?? 0;
                    panelNode.margin.bottom = elData.padding.bottom ?? 0;
                    panelNode.margin.left = elData.padding.left ?? 0;
                    panelNode.margin.right = elData.padding.right ?? 0;
                }
                panelNode.setupScrollPanel(overflowVal, elData.scrollType);
                UIFactoryPanelBuilder.setupNativeScrollBars(panelNode, elData);
                if (elData.pageController && panelNode.scrollPane) {
                    let targetCtrl: Nullable<fgui.Controller> = null;
                    if (typeof elData.pageController === "string") {
                        targetCtrl = panelNode.getController(elData.pageController);
                    } else {
                        targetCtrl = elData.pageController;
                    }
                    if (targetCtrl) {
                        panelNode.scrollPane.pageController = targetCtrl;
                    }
                }
            } else if (overflowVal !== undefined) {
                panelNode["setupOverflow"](overflowVal);
            }

            if (elData.controllers && elData.controllers.length > 0) {
                for (const ctrlData of elData.controllers) {
                    UIFactory.createController(ctrlData, panelNode);
                }
            }

            const rawElements = elData.elements || [];
            for (let i = 0; i < rawElements.length; i++) {
                const rawChild = rawElements[i];
                if (rawChild && rawChild.layout) {
                    throw new Error(
                        `[UIFactory] Unconverted "layout" found on element "${rawChild.name || `elements[${i}]`}" in panel "${elData.name || "panel"}". ` +
                        `Call UIFactory.validateLayoutConfig() before creating panel elements.`
                    );
                }
            }

            const childElements = rawElements.map(el => UIFactory.resolveElementConfig(el));
            const childNodes: Nullable<fgui.GObject>[] = [];
            const isList = panelNode instanceof fgui.GList;

            let panelMaxHeight = elData.height || 0;
            let panelMaxWidth = elData.width || 0;
            let minChildY = Infinity;
            let minChildX = Infinity;

            // Phase 1: 单遍实例化 + setup_beforeAdd（含 setXY）+ 挂载子节点
            for (let i = 0; i < childElements.length; i++) {
                const childData = childElements[i];
                const childNode = UIFactory.createElement<fgui.GObject>(childData, initW, initH);
                if (childNode) {
                    childNode["_underConstruct"] = true;
                    childNodes.push(childNode);

                    if (isList) {
                        panelNode.addChild(childNode);
                    } else {
                        childNode.parent = panelNode;
                        panelNode["_children"].push(childNode);
                    }

                    const scaleY = childNode.scaleY !== undefined ? Math.abs(childNode.scaleY) : 1;
                    const scaleX = childNode.scaleX !== undefined ? Math.abs(childNode.scaleX) : 1;
                    const actualBottom = childNode.y + childNode.height * scaleY;
                    const actualRight = childNode.x + childNode.width * scaleX;
                    if (actualBottom > panelMaxHeight) panelMaxHeight = actualBottom;
                    if (actualRight > panelMaxWidth) panelMaxWidth = actualRight;
                    if (childNode.y < minChildY) minChildY = childNode.y;
                    if (childNode.x < minChildX) minChildX = childNode.x;
                } else {
                    childNodes.push(null);
                }
            }

            // Phase 2: setupRelations 独立关系装配
            for (let i = 0; i < childElements.length; i++) {
                const childData = childElements[i];
                const childNode = childNodes[i];
                if (childNode && childData.relations && Array.isArray(childData.relations)) {
                    for (const r of childData.relations) {
                        let targetNode: Nullable<fgui.GObject> = panelNode;
                        if (r.target && r.target !== "parent") {
                            targetNode = panelNode.getChild(r.target);
                        }
                        if (targetNode) {
                            let relType = r.type;
                            if (typeof relType === "string") {
                                const relKey = relType as keyof typeof fgui.RelationType;
                                relType = fgui.RelationType[relKey] !== undefined ? fgui.RelationType[relKey] : relType;
                            }
                            childNode.addRelation(targetNode, relType as number, r.usePercent || false);
                        } else {
                            console.warn(`[UIFactory] Element "${childNode.name}" failed to find relation target "${r.target}"`);
                        }
                    }
                }
            }

            // Phase 3: setup_afterAdd 统一分流内容注入与齿轮装配
            for (let i = 0; i < childElements.length; i++) {
                const childData = childElements[i];
                const childNode = childNodes[i];
                if (childNode) {
                    UIFactoryPipeline.setup_afterAdd(childNode, childData, panelNode, i, UIFactory.setupElementGears);
                }
            }

            if (!elData.height && minChildY < Infinity && minChildY > 0) {
                panelMaxHeight += minChildY;
            }
            const finalMaxHeight = panelMaxHeight + panelNode.margin.top + panelNode.margin.bottom;
            if (finalMaxHeight > panelNode.height && (!elData.height || !panelNode.scrollPane)) {
                panelNode.height = finalMaxHeight;
            }

            if (!elData.width && minChildX < Infinity && minChildX > 0) {
                panelMaxWidth += minChildX;
            }
            const finalMaxWidth = panelMaxWidth + panelNode.margin.left + panelNode.margin.right;
            if (finalMaxWidth > panelNode.width && !elData.width) {
                panelNode.width = finalMaxWidth;
            }

            if (elData.background) {
                panelNode.drawBackground(elData.background);
            }

            if (elData.transitions && elData.transitions.length > 0) {
                for (const transData of elData.transitions) {
                    UIFactory.createTransition(transData, panelNode);
                }
            }

            // Phase 5: finalize 闭环终态激活
            if (elData.mask) {
                const maskObj = panelNode.getChild(elData.mask) || panelNode.getChildByPath(elData.mask);
                if (maskObj) {
                    panelNode.setMask(maskObj.displayObject, !!elData.maskInverted);
                } else {
                    console.warn(`[UIFactory] Container "${panelNode.name || 'unnamed'}" failed to find mask target: "${elData.mask}".`);
                }
            }

            panelNode.applyAllControllers();

            panelNode["_buildingDisplayList"] = false;
            panelNode["_underConstruct"] = false;

            panelNode["buildNativeDisplayList"]();
            panelNode.setBoundsChangedFlag();

            UIFactory.setupComponentExtension(panelNode, elData);
            UIFactoryExtensions.bindScrollBarTargets(panelNode, childElements);

            panelNode["onConstruct"]();
        } finally {
            fgui.UIPackage._constructing--;
        }
    }

    /**
     * 1:1 还原 FGUI 官方 ScrollPane.setup 二进制滚动条装配流程
     */
    public static setupNativeScrollBars(panelNode: fgui.GComponent, elData: IBaseElementConfig & IViewConfig): void {
        const pane = panelNode.scrollPane;
        if (!pane || !fgui.GScrollBar) return;

        let displayType = fgui.UIConfig.defaultScrollBarDisplay;
        if (elData.scrollBarDisplay === "visible") displayType = fgui.ScrollBarDisplayType.Visible;
        else if (elData.scrollBarDisplay === "auto") displayType = fgui.ScrollBarDisplayType.Auto;
        else if (elData.scrollBarDisplay === "hidden") displayType = fgui.ScrollBarDisplayType.Hidden;

        if (elData.scrollBarMargin) {
            pane["_scrollBarMargin"].top = elData.scrollBarMargin.top ?? 0;
            pane["_scrollBarMargin"].bottom = elData.scrollBarMargin.bottom ?? 0;
            pane["_scrollBarMargin"].left = elData.scrollBarMargin.left ?? 0;
            pane["_scrollBarMargin"].right = elData.scrollBarMargin.right ?? 0;
        }
        if (elData.scrollBarFloating !== undefined) pane["_floating"] = elData.scrollBarFloating;
        if (elData.scrollBarDisplayOnLeft !== undefined) pane["_displayOnLeft"] = elData.scrollBarDisplayOnLeft;

        const scrollType = elData.scrollType !== undefined ? elData.scrollType : fgui.ScrollType.Vertical;
        const vtRes = elData.vtScrollBar || fgui.UIConfig.verticalScrollBar;
        const hzRes = elData.hzScrollBar || fgui.UIConfig.horizontalScrollBar;

        if (displayType !== fgui.ScrollBarDisplayType.Hidden) {
            if ((scrollType === fgui.ScrollType.Both || scrollType === fgui.ScrollType.Vertical) && vtRes) {
                const sb = UIFactory.createFromConfig<fgui.GScrollBar>(vtRes);
                if (sb && sb instanceof fgui.GScrollBar) {
                    pane["_vtScrollBar"] = sb;
                    sb.setScrollPane(pane, true);
                    panelNode.displayObject.addChild(sb.displayObject);
                }
            }
            if ((scrollType === fgui.ScrollType.Both || scrollType === fgui.ScrollType.Horizontal) && hzRes) {
                const sb = UIFactory.createFromConfig<fgui.GScrollBar>(hzRes);
                if (sb && sb instanceof fgui.GScrollBar) {
                    pane["_hzScrollBar"] = sb;
                    sb.setScrollPane(pane, false);
                    panelNode.displayObject.addChild(sb.displayObject);
                }
            }
            pane["_scrollBarDisplayAuto"] = displayType === fgui.ScrollBarDisplayType.Auto;
            if (pane["_scrollBarDisplayAuto"]) {
                if (pane["_vtScrollBar"]) pane["_vtScrollBar"].displayObject.visible = false;
                if (pane["_hzScrollBar"]) pane["_hzScrollBar"].displayObject.visible = false;
            }
        }
        pane.setSize(panelNode.width, panelNode.height);
    }
}
