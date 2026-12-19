import { IBaseElementConfig } from "../config/IBaseElementConfig";
import { IButtonConfig } from "../config/IButtonConfig";
import { IElementConfig } from "../config/IElementConfig";
import { IViewConfig } from "../config/IViewConfig";
import { UIFactory } from "../UIFactory";
import { UIFactoryExtensions } from "./UIFactoryExtensions";
import { UIFactoryPipeline } from "./UIFactoryPipeline";

/**
 * FGUI 六阶段容器构建管线执行器 (从 UIFactory 抽离以保持门面精简)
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
                UIFactoryPanelBuilder.setupNativeScroll(panelNode, elData);
            } else if (overflowVal != null) {
                panelNode["setupOverflow"](overflowVal);
            }

            if (elData.controllers && elData.controllers.length > 0) {
                for (const ctrlData of elData.controllers) {
                    UIFactory.createController(ctrlData, panelNode);
                }
            }

            if (overflowVal === fgui.OverflowType.Scroll && elData.pageController && panelNode.scrollPane) {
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

            if (panelNode instanceof fgui.GList) {
                const defaultItem = (elData as unknown as { defaultItem?: string }).defaultItem;
                if (defaultItem != null) {
                    if (defaultItem.startsWith("ui://")) {
                        panelNode.defaultItem = defaultItem;
                    } else {
                        panelNode["_defaultItem"] = defaultItem;
                    }
                }
            }

            const rawElements = Array.isArray(elData.elements) ? elData.elements : [];
            for (let i = 0; i < rawElements.length; i++) {
                const rawChild = rawElements[i];
                if (rawChild && rawChild.layout) {
                    throw new Error(
                        `[UIFactory] Unconverted "layout" found on element "${rawChild.name || `elements[${i}]`}" in panel "${elData.name || "panel"}". ` +
                        `Call UIFactory.validateLayoutConfig() before creating panel elements.`
                    );
                }
            }

            const childElements = rawElements.filter(el => el != null).map(el => UIFactory.resolveElementConfig(el));
            const childNodes: Nullable<fgui.GObject>[] = [];
            const isList = panelNode instanceof fgui.GList;

            let panelMaxHeight = elData.height || 0;
            let panelMaxWidth = elData.width || 0;
            let minChildY = Infinity;
            let minChildX = Infinity;

            const configuredIds = new Set<string>();
            // Phase 1: 单遍实例化 + setup_beforeAdd（含 setXY）+ 挂载子节点
            for (let i = 0; i < childElements.length; i++) {
                const childData = childElements[i];
                if (childData.id) configuredIds.add(childData.id);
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

                    const scaleY = childNode.scaleY != null ? Math.abs(childNode.scaleY) : 1;
                    const scaleX = childNode.scaleX != null ? Math.abs(childNode.scaleX) : 1;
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
            UIFactoryPipeline.resolveIdCollisions(panelNode, configuredIds);

            // Phase 2: setupRelations 独立关系装配
            for (let i = 0; i < childElements.length; i++) {
                const childData = childElements[i];
                const childNode = childNodes[i];
                if (childNode && childData.relations && Array.isArray(childData.relations)) {
                    for (const r of childData.relations) {
                        if (!r) continue;
                        let targetNode: Nullable<fgui.GObject> = panelNode;
                        if (r.target && r.target !== "parent") {
                            targetNode = UIFactoryPipeline.resolveChild(panelNode, r.target);
                        }
                        if (targetNode) {
                            let relType = r.type;
                            if (typeof relType === "string") {
                                const relKey = relType as keyof typeof fgui.RelationType;
                                relType = fgui.RelationType[relKey] != null ? fgui.RelationType[relKey] : relType;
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
            if (finalMaxHeight > panelNode.height && !elData.height) {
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
            // Block 4: 1:1 对齐 constructFromResource2 的 opaque -> setMask 时序
            if (elData.opaque != null) {
                panelNode.opaque = elData.opaque;
            } else if (((elData as IElementConfig).type === "button" || panelNode instanceof fgui.GButton) && !(elData as IButtonConfig).skin) {
                panelNode.opaque = true;
            }

            if (elData.mask) {
                const maskObj = UIFactoryPipeline.resolveChild(panelNode, elData.mask);
                if (maskObj) {
                    panelNode.setMask(maskObj.displayObject, !!elData.maskInverted);
                } else {
                    console.warn(`[UIFactory] Container "${panelNode.name || 'unnamed'}" failed to find mask target: "${elData.mask}".`);
                }
            }

            UIFactoryPipeline.resolvePendingChangePageActions(panelNode);
            panelNode.applyAllControllers();

            panelNode["_buildingDisplayList"] = false;
            panelNode["_underConstruct"] = false;

            panelNode["buildNativeDisplayList"]();
            panelNode.setBoundsChangedFlag();

            UIFactory.setupComponentExtension(panelNode, elData);
            UIFactoryExtensions.bindScrollBarTargets(panelNode, childElements);

            panelNode["onConstruct"]();
            UIFactory.onNodeConstructed?.(panelNode);
        } finally {
            fgui.UIPackage._constructing--;
        }
    }

    /**
     * 1:1 还原 FGUI 官方二进制 ScrollPane 装配流程：
     * 按 ScrollPane.setup(buffer) 字节布局编码 fgui.ByteBuffer，并直接调用原生 panelNode["setupScroll"](buffer)。
     * 对于非 ui:// 协议的 JSON 滚动条路径，在原生 setupScroll 完成后按官方字段补充实例化并挂载。
     */
    public static setupNativeScroll(panelNode: fgui.GComponent, elData: IBaseElementConfig & IViewConfig): void {
        const scrollType = elData.scrollType != null ? elData.scrollType : fgui.ScrollType.Vertical;

        let displayType = fgui.ScrollBarDisplayType.Default;
        if (elData.scrollBarDisplay === "visible") displayType = fgui.ScrollBarDisplayType.Visible;
        else if (elData.scrollBarDisplay === "auto") displayType = fgui.ScrollBarDisplayType.Auto;
        else if (elData.scrollBarDisplay === "hidden") displayType = fgui.ScrollBarDisplayType.Hidden;

        let flags = 0;
        if (elData.scrollBarDisplayOnLeft) flags |= 1;
        if (elData.snapToItem) flags |= 2;
        if (elData.displayInDemand) flags |= 4;
        if (elData.pageMode) flags |= 8;
        if (elData.touchEffect === true) flags |= 16;
        else if (elData.touchEffect === false) flags |= 32;
        if (elData.bouncebackEffect === true) flags |= 64;
        else if (elData.bouncebackEffect === false) flags |= 128;
        if (elData.inertiaDisabled) flags |= 256;
        if (elData.clipDisabled) flags |= 512;
        if (elData.scrollBarFloating) flags |= 1024;
        if (elData.dontClipMargin) flags |= 2048;

        const vtRes = elData.vtScrollBar || fgui.UIConfig.verticalScrollBar;
        const hzRes = elData.hzScrollBar || fgui.UIConfig.horizontalScrollBar;
        const vtIsNativeUrl = !!(vtRes && typeof vtRes === "string" && vtRes.startsWith("ui://"));
        const hzIsNativeUrl = !!(hzRes && typeof hzRes === "string" && hzRes.startsWith("ui://"));

        const buffer = new fgui.ByteBuffer(new ArrayBuffer(32));
        const stringTable: string[] = [];
        buffer["stringTable"] = stringTable;

        const writeStringRef = (str: Nullable<string>): void => {
            if (str) {
                const idx = stringTable.length;
                stringTable.push(str);
                buffer.writeUint16(idx);
            } else {
                buffer.writeUint16(65534);
            }
        };

        buffer.writeByte(scrollType);
        buffer.writeByte(displayType);
        buffer.writeInt32(flags);

        if (elData.scrollBarMargin) {
            buffer.writeByte(1);
            buffer.writeInt32(elData.scrollBarMargin.top ?? 0);
            buffer.writeInt32(elData.scrollBarMargin.bottom ?? 0);
            buffer.writeInt32(elData.scrollBarMargin.left ?? 0);
            buffer.writeInt32(elData.scrollBarMargin.right ?? 0);
        } else {
            buffer.writeByte(0);
        }

        writeStringRef(vtIsNativeUrl ? vtRes : null);
        writeStringRef(hzIsNativeUrl ? hzRes : null);
        writeStringRef(null);
        writeStringRef(null);
        buffer.pos = 0;

        // 若全局默认滚动条为非 ui:// 路径（或被非 ui:// 的局部配置覆盖），临时避让原生 createObjectFromURL 校验
        const savedDefaultVt = fgui.UIConfig.verticalScrollBar;
        const savedDefaultHz = fgui.UIConfig.horizontalScrollBar;
        if (!vtIsNativeUrl && savedDefaultVt) fgui.UIConfig.verticalScrollBar = "";
        if (!hzIsNativeUrl && savedDefaultHz) fgui.UIConfig.horizontalScrollBar = "";
        try {
            panelNode["setupScroll"](buffer);
        } finally {
            fgui.UIConfig.verticalScrollBar = savedDefaultVt;
            fgui.UIConfig.horizontalScrollBar = savedDefaultHz;
        }

        const pane = panelNode.scrollPane;
        if (!pane || !fgui.GScrollBar) return;

        const resolvedDisplay = displayType === fgui.ScrollBarDisplayType.Default
            ? fgui.UIConfig.defaultScrollBarDisplay
            : displayType;

        if (resolvedDisplay !== fgui.ScrollBarDisplayType.Hidden) {
            let mountedCustomScrollBar = false;
            if ((scrollType === fgui.ScrollType.Both || scrollType === fgui.ScrollType.Vertical) && vtRes && !vtIsNativeUrl) {
                const sb = UIFactory.createFromConfig<fgui.GScrollBar>(vtRes);
                if (sb && sb instanceof fgui.GScrollBar) {
                    pane["_vtScrollBar"] = sb;
                    sb.setScrollPane(pane, true);
                    panelNode.displayObject.addChild(sb.displayObject);
                    mountedCustomScrollBar = true;
                }
            }
            if ((scrollType === fgui.ScrollType.Both || scrollType === fgui.ScrollType.Horizontal) && hzRes && !hzIsNativeUrl) {
                const sb = UIFactory.createFromConfig<fgui.GScrollBar>(hzRes);
                if (sb && sb instanceof fgui.GScrollBar) {
                    pane["_hzScrollBar"] = sb;
                    sb.setScrollPane(pane, false);
                    panelNode.displayObject.addChild(sb.displayObject);
                    mountedCustomScrollBar = true;
                }
            }
            if (mountedCustomScrollBar) {
                if (pane["_scrollBarDisplayAuto"]) {
                    if (pane["_vtScrollBar"]) pane["_vtScrollBar"].displayObject.visible = false;
                    if (pane["_hzScrollBar"]) pane["_hzScrollBar"].displayObject.visible = false;
                }
                pane.setSize(panelNode.width, panelNode.height);
            }
        }
    }
}
