import { IElementConfig } from "../config/IElementConfig";
import { ITextConfig } from "../config/ITextConfig";
import { IInputConfig } from "../config/IInputConfig";
import { IGraphConfig } from "../config/IGraphConfig";
import { IIconConfig } from "../config/IIconConfig";
import { IButtonConfig } from "../config/IButtonConfig";
import { IListConfig } from "../config/IListConfig";
import { IGroupConfig } from "../config/IGroupConfig";
import { ILabelConfig } from "../config/ILabelConfig";
import { IComboBoxConfig } from "../config/IComboBoxConfig";
import { ITreeConfig } from "../config/ITreeConfig";
import { IMovieClipConfig } from "../config/IMovieClipConfig";
import { ISpineConfig } from "../config/ISpineConfig";
import { IImageConfig } from "../config/IImageConfig";
import { IShaderGraphConfig } from "../config/IShaderGraphConfig";
import { ShaderGraph } from "../components/ShaderGraph";
import { ShaderCompiler } from "../shader/ShaderCompiler";
import { EPanel } from "../components/EPanel";
import { EFlexBox } from "../components/EFlexBox";
import { PureList, PureTree } from "../components/PureList";
import { UIFactoryExtensions } from "./UIFactoryExtensions";
import { UIFactoryAtlas } from "./UIFactoryAtlas";
import { UIFactory } from "../UIFactory";
import {GSpineSkeleton} from "../../view/GSpineSkeleton";

/**
 * UIFactory 构建管线原子执行器
 *
 * 严格按照官方 FGUI (setup_beforeAdd / setup_afterAdd) 的两阶段离散时序执行属性赋值与内容灌入。
 */
export class UIFactoryPipeline {

    private static _autoIdSeq: number = 0;

    /**
     * 统一节点寻址：优先按官方物理 id (getChildById) 匹配，兼容 name (getChild) 与路径 (getChildByPath)
     */
    public static resolveChild(container: Nullable<fgui.GComponent>, ref: Nullable<string>): Nullable<fgui.GObject> {
        if (!container || !ref) return null;
        return container.getChildById(ref) || container.getChild(ref) || container.getChildByPath(ref) || null;
    }

    /**
     * 统一页面 ID 解析：优先匹配官方 pageId（已存在于 _pageIds），其次按页面名称 (getPageIdByName) 转换
     */
    public static resolvePageId(ctrl: Nullable<fgui.Controller>, ref: Nullable<string>): string {
        if (!ctrl || !ref) return ref || "";
        const pageIds = ctrl["_pageIds"] as string[] | undefined;
        if (pageIds && pageIds.indexOf(ref) !== -1) {
            return ref;
        }
        const pid = ctrl.getPageIdByName ? ctrl.getPageIdByName(ref) : "";
        return pid ? pid : ref;
    }

    /**
     * 容器子元素挂载后执行纯数字自增 _id 防碰撞：
     * 若显式配置了纯数字 id（如 "1"）且与同容器内未显式配 id 的纯代码自增子节点碰撞，
     * 则将未显式配 id 的兄弟节点 _id 重映射为 "__auto_<seq>"，确保显式 id 绝对唯一命中。
     */
    public static resolveIdCollisions(container: fgui.GComponent, configuredIds: Set<string>): void {
        if (!container || configuredIds.size === 0) return;
        const count = container.numChildren;
        for (let i = 0; i < count; i++) {
            const child = container.getChildAt(i);
            if (child && !child["__uiFactoryHasExplicitId"] && configuredIds.has(child.id)) {
                child["_id"] = `__auto_${UIFactoryPipeline._autoIdSeq++}`;
            }
        }
    }

    /**
     * 容器子元素全部装配完毕后，统一收口 ChangePageAction 的 objectId 与 targetPage：
     * - 若 objectId 传入的是子节点 name，归一化为对应子节点的物理 id（对齐 ChangePageAction.enter 的 getChildById）；
     * - 若 targetPage 非 "~1"/"~2"，则按目标控制器将页面 name 归一化为物理 pageId。
     */
    public static resolvePendingChangePageActions(container: fgui.GComponent): void {
        if (!container || !container.controllers || !fgui.ChangePageAction) return;
        for (const ctrl of container.controllers) {
            const actions = ctrl["_actions"] as any[] | undefined;
            if (!actions) continue;
            for (const act of actions) {
                if (act instanceof fgui.ChangePageAction) {
                    let targetComp: Nullable<fgui.GComponent> = container;
                    if (act.objectId) {
                        const resolved = UIFactoryPipeline.resolveChild(container, act.objectId);
                        if (resolved) {
                            act.objectId = resolved.id;
                            targetComp = resolved instanceof fgui.GComponent ? resolved : null;
                        }
                    }
                    if (targetComp && act.controllerName && act.targetPage && act.targetPage !== "~1" && act.targetPage !== "~2") {
                        const targetCtrl = targetComp.getController(act.controllerName);
                        if (targetCtrl) {
                            act.targetPage = UIFactoryPipeline.resolvePageId(targetCtrl, act.targetPage);
                        }
                    }
                }
            }
        }
    }

    /**
     * 【官方步骤 1: 纯实例化 (Instantiation)】
     *
     * 仅根据元素声明的 type 调用具体子类的构造函数创建空节点，绝不提前灌入 text / url / gears 数据。
     * 这与 FairyGUI 官方 UIObjectFactory.newObject(type) 的设计完全一致。
     *
     * @param elData 声明式元素配置对象
     * @returns 实例化的空 FGUI 组件对象，若类型无法识别则返回 null
     */
    public static instantiateNode(elData: IElementConfig): fgui.GObject | null {
        const type = String(elData.type || "").toLowerCase();
        switch (type) {
            case "text":
                return (elData as ITextConfig).isUbb ? new fgui.GRichTextField() : new fgui.GBasicTextField();
            case "input": {
                const inputNode = new fgui.GTextInput();
                inputNode.editable = true;
                return inputNode;
            }
            case "icon":
                return new fgui.GLoader();
            case "graph":
                return new fgui.GGraph();
            case "shadergraph":
                return new ShaderGraph();
            case "button":
                const config2 = elData as IButtonConfig
                if (config2.skin) {
                    return fgui.UIPackage.createObjectFromURL(config2.skin) as fgui.GButton;
                } else {
                    return new fgui.GButton();
                }
            case "panel":
                return new EPanel();
            case "flexbox":
                return new EFlexBox();
            case "list":
                return new PureList();
            case "slider":
                return new fgui.GSlider();
            case "progressbar":
                return new fgui.GProgressBar();
            case "group":
                return new fgui.GGroup();
            case "label":
                return new fgui.GLabel();
            case "combobox":
                return new fgui.GComboBox();
            case "scrollbar":
                return new fgui.GScrollBar();
            case "tree":
                return new PureTree();
            case "movieclip":
                return new fgui.GMovieClip();
            case "spine": {
                const spineConf = elData as ISpineConfig;
                const ver = spineConf.ver === "4.0" ? Laya.SpineVersion.v4_0 : Laya.SpineVersion.v3_8;
                return new GSpineSkeleton(ver);
            }
            case "image":
                return new fgui.GImage();
            default:
                return null;
        }
    }

    /**
     * 【官方步骤 2: 前置初始化与分流赋值 (setup_beforeAdd)】
     *
     * 对应官方 GObject.setup_beforeAdd 阶段：
     * 1. 开启构建保护锁 `_underConstruct = true`，确保后续排版调用 setXY/setSize 时不会误触发齿轮拦截；
     * 2. 注入通用基础图元属性（alpha、rotation、visible、touchable、grayed、scale、pivot、size）；
     * 3. 按子类分流注入各类型特有样式（文本的 autoSize/字体/颜色、图形的矩形/圆/圆角、Loader的填充模式与 url）；
     * 4. 文本 `text` 等可变内容延后至 `setup_afterAdd` 注入，避免过早触发文本排版。
     *
     * @param node 刚刚实例化的空 FGUI 目标对象
     * @param elData 声明式元素配置对象
     */
    public static setup_beforeAdd(node: fgui.GObject, elData: IElementConfig): void {
        node["_underConstruct"] = true;

        // 1. 全组件通用基础属性 (严格对齐官方 GObject.setup_beforeAdd 顺序：id -> name -> setXY -> setSize(..., true) -> setScale -> setPivot -> alpha/rotation/...)
        if (elData.id) {
            node["_id"] = elData.id;
            node["__uiFactoryHasExplicitId"] = true;
        }
        if (elData.name) node.name = elData.name;
        if (elData.x != null || elData.y != null) {
            node.setXY(elData.x ?? 0, elData.y ?? 0);
        }

        if (elData.width != null && elData.height != null) {
            node.setSize(elData.width, elData.height, true);
        } else if (elData.width != null) {
            node.setSize(elData.width, node.height, true);
        } else if (elData.height != null) {
            node.setSize(node.width, elData.height, true);
        }

        if (elData.scaleX != null || elData.scaleY != null || elData.scale != null) {
            const sx = elData.scaleX != null ? elData.scaleX : (elData.scale != null ? elData.scale : 1);
            const sy = elData.scaleY != null ? elData.scaleY : (elData.scale != null ? elData.scale : 1);
            node.setScale(sx, sy);
        }

        if (elData.pivotX != null || elData.pivotY != null) {
            node.setPivot(elData.pivotX || 0, elData.pivotY || 0, elData.asAnchor || false);
        }

        if (elData.alpha != null) node.alpha = elData.alpha;
        if (elData.rotation != null) node.rotation = elData.rotation;
        if (elData.visible != null) node.visible = elData.visible;
        if (elData.touchable != null) node.touchable = elData.touchable;
        if (elData.grayed != null) node.grayed = elData.grayed;
        if (elData.draggable != null) node.draggable = elData.draggable;
        if (elData.data != null) node.data = elData.data;
        if (elData.blendMode) node.blendMode = elData.blendMode;

        // 2. 根据组件类型执行各自的 setup_beforeAdd (完全对齐官方子类 setup_beforeAdd 源码)
        if (node instanceof fgui.GTextField) {
            const tConf = elData as ITextConfig | IInputConfig;
            const hasW = tConf.width != null && tConf.width > 0;
            const hasH = tConf.height != null && tConf.height > 0;
            if (hasW && hasH) {
                node.autoSize = fgui.AutoSizeType.None;
            } else if (hasW && !hasH) {
                node.autoSize = fgui.AutoSizeType.Height;
            } else {
                node.autoSize = fgui.AutoSizeType.Both;
            }

            if (tConf.singleLine != null) node.singleLine = tConf.singleLine;
            if (!(node instanceof fgui.GTextInput) && (elData as ITextConfig).isUbb) node.ubbEnabled = true;
            if (tConf.font) node.font = tConf.font;
            if (tConf.fontSize) node.fontSize = tConf.fontSize;
            if (tConf.color) node.color = tConf.color;
            if (tConf.align) node.align = tConf.align;
            if (tConf.valign) node.valign = tConf.valign;
            if (tConf.leading) node.leading = tConf.leading;
            if (tConf.letterSpacing) node.letterSpacing = tConf.letterSpacing;
            if (tConf.underline != null) node.underline = tConf.underline;
            if (tConf.italic != null) node.italic = tConf.italic;
            if (tConf.bold != null) node.bold = tConf.bold;
            if (tConf.stroke != null) node.stroke = tConf.stroke;
            if (tConf.strokeColor) node.strokeColor = tConf.strokeColor;
            if (node instanceof fgui.GTextInput) {
                const iConf = elData as IInputConfig;
                // 对齐 GBasicTextField.singleLine：this._textField.wordWrap = !this._widthAutoSize && !this._singleLine
                const widthAutoSize = node.autoSize === fgui.AutoSizeType.Both;
                node.nativeInput.wordWrap = !widthAutoSize && !node.singleLine;
                let parsedLastColor: Nullable<string> = null;
                if (iConf.promptText != null) {
                    const rawPrompt = String(iConf.promptText);
                    if (iConf.promptColor == null || iConf.promptColor === "") {
                        fgui.UBBParser.inst.parse(rawPrompt, false);
                        if (fgui.UBBParser.inst.lastColor) {
                            parsedLastColor = fgui.UBBParser.inst.lastColor;
                        }
                    }
                    const parsedPrompt = fgui.UBBParser.inst.parse(rawPrompt, true);
                    node.nativeInput.prompt = parsedPrompt != null ? parsedPrompt : rawPrompt;
                }
                const resolvedPromptColor =
                    (iConf.promptColor != null && iConf.promptColor !== "")
                        ? iConf.promptColor
                        : parsedLastColor;
                if (resolvedPromptColor) {
                    node.nativeInput.promptColor = resolvedPromptColor;
                }
                if (iConf.restrict != null) node.restrict = iConf.restrict;
                if (iConf.maxLength != null) node.maxLength = iConf.maxLength;
                if (iConf.keyboardType != null) node.keyboardType = iConf.keyboardType;
                if (iConf.password) {
                    node.password = true;
                } else if (iConf.password === false && iConf.keyboardType == null) {
                    node.password = false;
                }
            }
        } else if (node instanceof ShaderGraph) {
            const sConf = elData as IShaderGraphConfig;
            if (sConf.vectors && sConf.vectors.length > 0) {
                for (const layerConf of sConf.vectors) {
                    const layerName = layerConf.name || "graphics";
                    for (const item of layerConf.items) {
                        switch (item.shape) {
                            case "rect": {
                                node.drawRect(item.lineSize ?? 0, item.lineColor ?? "#000000", item.fillColor ?? "", undefined, layerName);
                                break;
                            }
                            case "roundRect": {
                                const cr = Array.isArray(item.cornerRadius)
                                    ? item.cornerRadius
                                    : [item.cornerRadius, item.cornerRadius, item.cornerRadius, item.cornerRadius];
                                node.drawRoundRect(
                                    item.lineSize ?? 0,
                                    item.lineColor ?? "#000000",
                                    item.fillColor ?? "",
                                    cr[0] ?? 0,
                                    cr[1] ?? 0,
                                    cr[2] ?? 0,
                                    cr[3] ?? 0,
                                    layerName
                                );
                                break;
                            }
                            case "ellipse": {
                                node.drawEllipse(item.lineSize ?? 0, item.lineColor ?? "#000000", item.fillColor ?? "", layerName);
                                break;
                            }
                            case "regularPolygon": {
                                node.drawRegularPolygon(
                                    item.lineSize ?? 0,
                                    item.lineColor ?? "#000000",
                                    item.fillColor ?? "",
                                    item.sides ?? 3,
                                    item.startAngle ?? 0,
                                    item.distances,
                                    layerName
                                );
                                break;
                            }
                            case "polygon": {
                                node.drawPolygon(item.lineSize ?? 0, item.lineColor ?? "#000000", item.fillColor ?? "", item.points || [], layerName);
                                break;
                            }
                            case "line": {
                                node.drawLine(item.fromX, item.fromY, item.toX, item.toY, item.lineColor, item.lineWidth ?? 2, layerName);
                                break;
                            }
                            case "text": {
                                const fontSize = item.fontSize ?? 14;
                                const fontFamily = item.font ?? "Microsoft YaHei";
                                const fontStr = `${item.bold ? "bold " : ""}${fontSize}px ${fontFamily}`;
                                node.drawText(
                                    item.text,
                                    item.x ?? 0,
                                    item.y ?? 0,
                                    fontStr,
                                    item.color ?? "#ffffff",
                                    item.align ?? "center",
                                    item.borderColor,
                                    item.lineWidth ?? 2,
                                    item.lineHeight ?? Math.round(fontSize * 1.4),
                                    layerName
                                );
                                break;
                            }
                        }
                    }
                    if (layerConf.enabled === false) {
                        node.setLayerEnabled(layerName, false);
                    }
                }
            }
            if (sConf.shaders && sConf.shaders.length > 0) {
                for (const passConf of sConf.shaders) {
                    const vs = ShaderCompiler.getSource(passConf.vs);
                    const fs = ShaderCompiler.getSource(passConf.fs);
                    let uniforms: Record<string, any> | undefined;
                    if (passConf.uniforms) {
                        uniforms = {};
                        for (const k in passConf.uniforms) {
                            if (Object.prototype.hasOwnProperty.call(passConf.uniforms, k)) {
                                const v = passConf.uniforms[k];
                                uniforms[k] = Array.isArray(v) ? new Float32Array(v) : v;
                            }
                        }
                    }
                    node.addShader(passConf.name, vs, fs, uniforms, {
                        enabled: passConf.enabled,
                        blendMode: passConf.blendMode
                    });
                }
            }
            if (sConf.renderOrder && sConf.renderOrder.length > 0) {
                node.setRenderOrder(sConf.renderOrder);
            }
        } else if (node instanceof fgui.GGraph) {
            const gConf = elData as IGraphConfig;
            if (gConf.shape === "none") {
                // _type = 0: 空白占位，不绘制任何矢量图元
            } else {
                const lineSize = gConf.lineSize || 0;
                const lineColor = gConf.lineColor || "#000000";
                const fillColor = (gConf.fillColor ?? null) as unknown as string;
                const cornerRadius = gConf.cornerRadius;
                if (gConf.shape === "ellipse") {
                    const w = node.width || gConf.width || 0;
                    const h = node.height || gConf.height || 0;
                    if (w > 0 && h > 0 && w !== h) {
                        const rx = w / 2;
                        const ry = h / 2;
                        const pts: number[] = [];
                        const segs = 48;
                        for (let i = 0; i < segs; i++) {
                            const rad = (i / segs) * Math.PI * 2;
                            pts.push(rx + rx * Math.cos(rad), ry + ry * Math.sin(rad));
                        }
                        node.drawPolygon(lineSize, lineColor, fillColor, pts);
                    } else {
                        node.drawEllipse(lineSize, lineColor, fillColor);
                    }
                } else if (gConf.shape === "circle") {
                    node.drawEllipse(lineSize, lineColor, fillColor);
                } else if (gConf.shape === "polygon") {
                    node.drawPolygon(lineSize, lineColor, fillColor, gConf.points || []);
                } else if (gConf.shape === "regularPolygon") {
                    node.drawRegularPolygon(lineSize, lineColor, fillColor, gConf.sides ?? 3, gConf.startAngle ?? 0, gConf.distances);
                } else if (cornerRadius != null) {
                    const arr = Array.isArray(cornerRadius) ? cornerRadius : [cornerRadius, cornerRadius, cornerRadius, cornerRadius];
                    node.drawRect(lineSize, lineColor, fillColor, arr);
                } else {
                    node.drawRect(lineSize, lineColor, fillColor);
                }
            }
        } else if (node instanceof fgui.GLoader) {
            const iConf = elData as IIconConfig;
            if (iConf.fill != null) {
                if (typeof iConf.fill === "string") {
                    const fillMap: Record<string, number> = {
                        none: fgui.LoaderFillType.None,
                        scale: fgui.LoaderFillType.Scale,
                        scalematchheight: fgui.LoaderFillType.ScaleMatchHeight,
                        scalematchwidth: fgui.LoaderFillType.ScaleMatchWidth,
                        scalefree: fgui.LoaderFillType.ScaleFree,
                        scalenoborder: fgui.LoaderFillType.ScaleNoBorder
                    };
                    node.fill = fillMap[iConf.fill.toLowerCase()] ?? fgui.LoaderFillType.None;
                } else {
                    node.fill = iConf.fill;
                }
            }
            if (iConf.shrinkOnly != null) node.shrinkOnly = iConf.shrinkOnly;
            if (iConf.autoSize != null) node.autoSize = iConf.autoSize;
            if (iConf.align) node.align = iConf.align;
            if (iConf.valign) node.verticalAlign = iConf.valign;
            if (iConf.color) node.color = iConf.color;
            if (iConf.url) {
                const resPath = UIFactory.formatResUrl(iConf.url);
                node.url = Laya.URL.formatURL(resPath);
            }
        } else if (node instanceof fgui.GGroup) {
            const grpConf = elData as IGroupConfig;
            if (grpConf.groupLayout != null) {
                if (typeof grpConf.groupLayout === "string") {
                    const lMap: Record<string, number> = { none: 0, horizontal: 1, vertical: 2 };
                    node.layout = lMap[grpConf.groupLayout.toLowerCase()] ?? 0;
                } else {
                    node.layout = grpConf.groupLayout;
                }
            }
            if (grpConf.lineGap != null) node.lineGap = grpConf.lineGap;
            if (grpConf.columnGap != null) node.columnGap = grpConf.columnGap;
            if (grpConf.excludeInvisibles != null) node.excludeInvisibles = grpConf.excludeInvisibles;
            if (grpConf.autoSizeDisabled != null) node.autoSizeDisabled = grpConf.autoSizeDisabled;
            if (grpConf.mainGridIndex != null) node.mainGridIndex = grpConf.mainGridIndex;
            if (grpConf.mainGridMinSize != null) node.mainGridMinSize = grpConf.mainGridMinSize;
        } else if (node instanceof fgui.GImage) {
            const imgConf = elData as IImageConfig;
            if (imgConf.color) node.color = imgConf.color;
            if (imgConf.flip != null) {
                node.flip = UIFactoryPipeline.parseImageFlip(imgConf.flip);
            }
            if (imgConf.fillMethod != null) {
                node.fillMethod = UIFactoryPipeline.parseImageFillMethod(imgConf.fillMethod);
            }
            if (imgConf.fillOrigin != null) node.fillOrigin = imgConf.fillOrigin;
            if (imgConf.fillClockwise != null) node.fillClockwise = imgConf.fillClockwise;
            if (imgConf.fillAmount != null) node.fillAmount = imgConf.fillAmount;
            if (node.image) {
                if (imgConf.tileGridIndice != null) {
                    node.image.tileGridIndice = imgConf.tileGridIndice;
                }
                if (imgConf.scale9Grid != null) {
                    const rect = UIFactoryPipeline.parseScale9Grid(imgConf.scale9Grid);
                    if (rect) node.image.scale9Grid = rect;
                }
                if (imgConf.scaleByTile != null) {
                    node.image.scaleByTile = imgConf.scaleByTile;
                }
            }
            if (imgConf.url) {
                const tex = UIFactory.getFguiTexture(imgConf.url);
                if (tex && node.image) {
                    UIFactoryPipeline.applyImageTexture(node, tex, imgConf);
                } else {
                    const atlasReady = UIFactoryAtlas.getTexture(imgConf.url);
                    if (atlasReady && node.image) {
                        UIFactoryPipeline.applyImageTexture(node, atlasReady, imgConf);
                    } else if (UIFactoryAtlas.hasFrame(imgConf.url)) {
                        UIFactoryAtlas.loadTexture(imgConf.url).then((atlasTex) => {
                            if (atlasTex && !node.isDisposed && node.image) {
                                UIFactoryPipeline.applyImageTexture(node, atlasTex, imgConf);
                            }
                        });
                    } else {
                        const formattedUrl = UIFactory.formatResUrl(imgConf.url);
                        const cached = (fgui.AssetProxy.inst.getRes(formattedUrl) || Laya.loader.getRes(Laya.URL.formatURL(formattedUrl))) as Nullable<Laya.Texture>;
                        if (cached && node.image) {
                            UIFactoryPipeline.applyImageTexture(node, cached, imgConf);
                        } else {
                            fgui.AssetProxy.inst.load(formattedUrl, Laya.Handler.create(null, (loadedTex: Nullable<Laya.Texture>) => {
                                const finalTex = loadedTex || (fgui.AssetProxy.inst.getRes(formattedUrl) as Nullable<Laya.Texture>);
                                if (finalTex && node.image && !node.isDisposed) {
                                    UIFactoryPipeline.applyImageTexture(node, finalTex, imgConf);
                                }
                            }), undefined, Laya.Loader.IMAGE);
                        }
                    }
                }
            }
        } else if (node instanceof fgui.GMovieClip) {
            const mcConf = elData as IMovieClipConfig;
            if (mcConf.color) node.color = mcConf.color;
            if (mcConf.timeScale != null) node.timeScale = mcConf.timeScale;
            if (mcConf.playing != null) node.playing = mcConf.playing;
            if (mcConf.frame != null) node.frame = mcConf.frame;
            const innerMc = node["_movieClip"];
            if (innerMc) {
                if (mcConf.interval != null) innerMc.interval = mcConf.interval;
                if (mcConf.swing != null) innerMc.swing = mcConf.swing;
                if (mcConf.repeatDelay != null) innerMc.repeatDelay = mcConf.repeatDelay;
            }
        } else if (node instanceof GSpineSkeleton) {
            const spineConf = elData as ISpineConfig;
            if (spineConf.ver != null) {
                node.ver = spineConf.ver === "4.0" ? Laya.SpineVersion.v4_0 : Laya.SpineVersion.v3_8;
            }
            if (spineConf.autoSize != null) node.autoSize = spineConf.autoSize;
            if (spineConf.playbackRate != null) node.playbackRate = spineConf.playbackRate;
        } else if (node instanceof fgui.GTree) {
            const treeConf = elData as ITreeConfig;
            if (treeConf.lineGap != null) node.lineGap = treeConf.lineGap;
            if (treeConf.selectionMode != null) {
                if (typeof treeConf.selectionMode === "string") {
                    const smMap: Record<string, number> = {
                        single: fgui.ListSelectionMode.Single,
                        multiple: fgui.ListSelectionMode.Multiple,
                        multiple_singleclick: fgui.ListSelectionMode.Multiple_SingleClick,
                        none: fgui.ListSelectionMode.None
                    };
                    node.selectionMode = smMap[treeConf.selectionMode.toLowerCase()] ?? fgui.ListSelectionMode.Single;
                } else {
                    node.selectionMode = treeConf.selectionMode;
                }
            }
            if (treeConf.indent != null) node.indent = treeConf.indent;
            if (treeConf.clickToExpand != null) node.clickToExpand = treeConf.clickToExpand;
            if (treeConf.treeNodeRender) node.treeNodeRender = treeConf.treeNodeRender;
            if (treeConf.treeNodeWillExpand) node.treeNodeWillExpand = treeConf.treeNodeWillExpand;
        } else if (node instanceof fgui.GList) {
            const lConf = elData as IListConfig;
            if (lConf.listLayout) {
                node.layout = typeof lConf.listLayout === "string"
                    ? (fgui.ListLayoutType[lConf.listLayout] ?? fgui.ListLayoutType.SingleColumn)
                    : lConf.listLayout;
            }
            if (lConf.selectionMode != null) {
                if (typeof lConf.selectionMode === "string") {
                    const smMap: Record<string, number> = {
                        single: fgui.ListSelectionMode.Single,
                        multiple: fgui.ListSelectionMode.Multiple,
                        multiple_singleclick: fgui.ListSelectionMode.Multiple_SingleClick,
                        none: fgui.ListSelectionMode.None
                    };
                    node.selectionMode = smMap[lConf.selectionMode.toLowerCase()] ?? fgui.ListSelectionMode.Single;
                } else {
                    node.selectionMode = lConf.selectionMode;
                }
            }
            if (lConf.lineGap != null) node.lineGap = lConf.lineGap;
            if (lConf.columnGap != null) node.columnGap = lConf.columnGap;
            if (lConf.autoResizeItem != null) node.autoResizeItem = lConf.autoResizeItem;
        } else if (node instanceof fgui.GComboBox) {
            const cbConf = elData as IComboBoxConfig;
            if (cbConf.visibleItemCount != null) node.visibleItemCount = cbConf.visibleItemCount;
            if (cbConf.titleColor) node.titleColor = cbConf.titleColor;
            if (cbConf.titleFontSize) node.titleFontSize = cbConf.titleFontSize;
            if (cbConf.popupDirection != null) {
                if (typeof cbConf.popupDirection === "string") {
                    const pMap: Record<string, number> = { auto: 0, up: 1, down: 2 };
                    node.popupDirection = pMap[cbConf.popupDirection.toLowerCase()] ?? 0;
                } else {
                    node.popupDirection = cbConf.popupDirection;
                }
            }
        }

        // 3. 通用颜色滤镜（置于子类 color 赋值之后，避免被默认值覆盖；置灰态下优先保留置灰）
        if (elData.colorFilter && node.displayObject && !elData.grayed) {
            const cf = elData.colorFilter;
            const arr: [number, number, number, number] = Array.isArray(cf)
                ? [Number(cf[0]) || 0, Number(cf[1]) || 0, Number(cf[2]) || 0, Number(cf[3]) || 0]
                : [Number(cf.brightness) || 0, Number(cf.contrast) || 0, Number(cf.saturation) || 0, Number(cf.hue) || 0];
            fgui.ToolSet.setColorFilter(node.displayObject, arr);
        }
    }

    /**
     * 【官方步骤 3: 后置初始化与内容安全注入 (setup_afterAdd)】
     *
     * 对应官方 GObject.setup_afterAdd 阶段：
     * 1. 此时节点已加入父级层级树（child.parent 已确立），且已完成尺寸测量与 RelationType 关系绑定；
     * 2. 安全灌入真实可变内容：文本内容的 text/promptText、图标图片的 url、按钮的 title/icon/selectedTitle/selectedIcon 及关联控制器；
     * 3. 归属组 (group) 绑定：若声明了 group 属性，自动连接到父容器中的 GGroup 组对象；
     * 4. 集中调度装配全系 10 大 Gears 状态机；
     * 5. 安全解除构建保护锁：`node["_underConstruct"] = false`，组件正式投入运行。
     *
     * @param node 已加入显示列表的目标 FGUI 对象
     * @param elData 声明式元素配置对象
     * @param parentNode 直接父级容器 GComponent
     * @param index 子元件在父容器中的索引顺序
     * @param setupGearsFunc 齿轮装配引擎回调函数
     */
    public static setup_afterAdd(
        node: fgui.GObject,
        elData: IElementConfig,
        parentNode: fgui.GComponent,
        index: number,
        setupGearsFunc: (childNode: fgui.GObject, childData: IElementConfig, panelNode: fgui.GComponent, index: number) => void
    ): void {
        // 1. 文本内容此时才注入 (对齐 GTextField.setup_afterAdd)
        if (node instanceof fgui.GTextField) {
            const tConf = elData as ITextConfig | IInputConfig;
            if (tConf.text != null) {
                const rawText = String(tConf.text).replace(/\\n/g, "\n");
                if (node instanceof fgui.GRichTextField) {
                    node.text = rawText.replace(/\n/g, "<br/>");
                } else {
                    node.text = rawText;
                }
            }
            node.ensureSizeCorrect();
        }
        // 2. 按钮 Title 与 Icon 注入 (对齐 GButton.setup_afterAdd 第 3832 行)
        else if (node instanceof fgui.GButton) {
            const bConf = elData as IButtonConfig;
            if (bConf.title != null) node.title = bConf.title;
            if (bConf.icon != null) node.icon = UIFactory.formatResUrl(bConf.icon);
            if (bConf.selectedTitle != null) node.selectedTitle = bConf.selectedTitle;
            if (bConf.selectedIcon != null) node.selectedIcon = UIFactory.formatResUrl(bConf.selectedIcon);
            if (bConf.titleColor) node.titleColor = bConf.titleColor;
            if (bConf.titleFontSize) node.titleFontSize = bConf.titleFontSize;

            // 对齐 GButton.setup_afterAdd 第 3858~3866 行：先绑定直接父容器关联控制器，再设置 selected
            if (bConf.relatedController) {
                const targetCtrl = typeof bConf.relatedController === "string"
                    ? parentNode.getController(bConf.relatedController)
                    : bConf.relatedController;
                if (targetCtrl) {
                    node.relatedController = targetCtrl;
                    if (bConf.pageId) {
                        node.relatedPageId = UIFactoryPipeline.resolvePageId(targetCtrl, bConf.pageId);
                    }
                    if (bConf.selected != null) {
                        node.selected = bConf.selected;
                    } else if (node.relatedPageId && targetCtrl.selectedPageId) {
                        node.selected = (node.relatedPageId === targetCtrl.selectedPageId);
                    }
                } else if (bConf.selected != null) {
                    node.selected = bConf.selected;
                }
            } else if (bConf.selected != null) {
                node.selected = bConf.selected;
            }
        }
        // 3. GLabel 内容注入 (对齐 GLabel.setup_afterAdd)
        else if (node instanceof fgui.GLabel) {
            const lConf = elData as ILabelConfig;
            if (lConf.title != null) node.title = lConf.title;
            if (lConf.icon != null) node.icon = UIFactory.formatResUrl(lConf.icon);
            if (lConf.titleColor) node.titleColor = lConf.titleColor;
            if (lConf.titleFontSize) node.titleFontSize = lConf.titleFontSize;
            if (lConf.color) node.color = lConf.color;
            if (lConf.editable != null) node.editable = lConf.editable;
        }
        // 4. GComboBox 选项数据与选择控制器注入 (对齐 GComboBox.setup_afterAdd)
        else if (node instanceof fgui.GComboBox) {
            const cbConf = elData as IComboBoxConfig;
            if (cbConf.items) node.items = cbConf.items;
            if (cbConf.values) node.values = cbConf.values;
            if (cbConf.icons) node.icons = cbConf.icons.map(u => u != null ? UIFactory.formatResUrl(u) : "");
            if (cbConf.selectedIndex != null) node.selectedIndex = cbConf.selectedIndex;
            if (cbConf.value != null) node.value = cbConf.value;

            if (cbConf.selectionController) {
                const targetCtrl = typeof cbConf.selectionController === "string"
                    ? parentNode.getController(cbConf.selectionController)
                    : cbConf.selectionController;
                if (targetCtrl) {
                    node.selectionController = targetCtrl;
                }
            }
        }
        // 5. GList / GTree 属性控制器与分页控制器绑定 (对齐 GList.setup_afterAdd 仅查直接父容器)
        else if (node instanceof fgui.GList) {
            const listConf = elData as IListConfig;
            if (listConf.selectionController) {
                const targetCtrl = typeof listConf.selectionController === "string"
                    ? parentNode.getController(listConf.selectionController)
                    : listConf.selectionController;
                if (targetCtrl) {
                    node.selectionController = targetCtrl;
                }
            }
            if (listConf.pageController && node.scrollPane) {
                const targetCtrl = typeof listConf.pageController === "string"
                    ? parentNode.getController(listConf.pageController)
                    : listConf.pageController;
                if (targetCtrl) {
                    node.scrollPane.pageController = targetCtrl;
                }
            }
            if (node instanceof fgui.GTree) {
                const treeConf = elData as ITreeConfig;
                if (treeConf.nodes && treeConf.nodes.length > 0) {
                    UIFactoryExtensions.populateTreeNodes(node, node.rootNode, treeConf.nodes);
                }
            }
        }
        // 7. GMovieClip 资源注入（支持 package url 或外部 frames 图片路径序列）
        else if (node instanceof fgui.GMovieClip) {
            const mcConf = elData as IMovieClipConfig;
            if (mcConf.url) {
                node.url = UIFactory.formatResUrl(mcConf.url);
            } else if (mcConf.frames && mcConf.frames.length > 0) {
                const rawFrames = mcConf.frames;
                const atlasFrames: string[] = [];
                const looseUrls: string[] = [];
                const frameEntries: { raw: string; isAtlas: boolean; formattedUrl: string }[] = [];
                for (let i = 0; i < rawFrames.length; i++) {
                    const f = rawFrames[i];
                    if (UIFactoryAtlas.hasFrame(f)) {
                        atlasFrames.push(f);
                        frameEntries.push({ raw: f, isAtlas: true, formattedUrl: "" });
                    } else {
                        const formatted = UIFactory.formatResUrl(f);
                        looseUrls.push(formatted);
                        frameEntries.push({ raw: f, isAtlas: false, formattedUrl: formatted });
                    }
                }
                const targetW = mcConf.width;
                const targetH = mcConf.height;
                if (atlasFrames.length === 0) {
                    const frameUrls = looseUrls;
                    fgui.AssetProxy.inst.load(frameUrls, Laya.Handler.create(null, () => {
                        if (node.isDisposed) return;
                        const innerMc = node["_movieClip"] as fgui.MovieClip;
                        if (!innerMc) return;
                        const fguiFrames: fgui.Frame[] = [];
                        let maxW = 0;
                        let maxH = 0;
                        for (const u of frameUrls) {
                            const tex = (fgui.AssetProxy.inst.getRes(u) || Laya.loader.getRes(Laya.URL.formatURL(u))) as Nullable<Laya.Texture>;
                            if (tex) {
                                const frame = { addDelay: 0, texture: tex } as fgui.Frame;
                                fguiFrames.push(frame);
                                if (tex.sourceWidth > maxW) maxW = tex.sourceWidth;
                                if (tex.sourceHeight > maxH) maxH = tex.sourceHeight;
                            }
                        }
                        if (fguiFrames.length > 0) {
                            innerMc.frames = fguiFrames;
                            if (mcConf.interval != null) innerMc.interval = mcConf.interval;
                            if (mcConf.swing != null) innerMc.swing = mcConf.swing;
                            if (mcConf.repeatDelay != null) innerMc.repeatDelay = mcConf.repeatDelay;
                            if (targetW && targetH) {
                                node.setSize(targetW, targetH);
                                innerMc.size(targetW, targetH);
                            } else if (maxW > 0 && maxH > 0) {
                                node.setSize(maxW, maxH);
                                innerMc.size(maxW, maxH);
                            }
                            if (mcConf.frame != null) node.frame = mcConf.frame;
                            node.playing = mcConf.playing !== false;
                        }
                    }));
                } else {
                    const atlasPromise = UIFactoryAtlas.loadTextures(atlasFrames);
                    const loosePromise = looseUrls.length > 0
                        ? new Promise<void>((resolve) => {
                            fgui.AssetProxy.inst.load(looseUrls, Laya.Handler.create(null, () => {
                                resolve();
                            }));
                        })
                        : Promise.resolve();
                    Promise.all([atlasPromise, loosePromise]).then(() => {
                        if (node.isDisposed) return;
                        const innerMc = node["_movieClip"] as fgui.MovieClip;
                        if (!innerMc) return;
                        const fguiFrames: fgui.Frame[] = [];
                        let maxW = 0;
                        let maxH = 0;
                        for (let i = 0; i < frameEntries.length; i++) {
                            const entry = frameEntries[i];
                            const tex = entry.isAtlas
                                ? UIFactoryAtlas.getTexture(entry.raw)
                                : ((fgui.AssetProxy.inst.getRes(entry.formattedUrl) || Laya.loader.getRes(Laya.URL.formatURL(entry.formattedUrl))) as Nullable<Laya.Texture>);
                            if (tex) {
                                const frame = { addDelay: 0, texture: tex } as fgui.Frame;
                                fguiFrames.push(frame);
                                const srcW = tex.sourceWidth || tex.width;
                                const srcH = tex.sourceHeight || tex.height;
                                if (srcW > maxW) maxW = srcW;
                                if (srcH > maxH) maxH = srcH;
                            }
                        }
                        if (fguiFrames.length > 0) {
                            innerMc.frames = fguiFrames;
                            if (mcConf.interval != null) innerMc.interval = mcConf.interval;
                            if (mcConf.swing != null) innerMc.swing = mcConf.swing;
                            if (mcConf.repeatDelay != null) innerMc.repeatDelay = mcConf.repeatDelay;
                            if (targetW && targetH) {
                                node.setSize(targetW, targetH);
                                innerMc.size(targetW, targetH);
                            } else if (maxW > 0 && maxH > 0) {
                                node.setSize(maxW, maxH);
                                innerMc.size(maxW, maxH);
                            }
                            if (mcConf.frame != null) node.frame = mcConf.frame;
                            node.playing = mcConf.playing !== false;
                        }
                    });
                }
            }
        }
        // 8. GSpineSkeleton 骨骼资源与多态播放注入
        else if (node instanceof GSpineSkeleton) {
            const spineConf = elData as ISpineConfig;
            if (spineConf.url) {
                const formattedUrl = UIFactory.formatResUrl(spineConf.url);
                const ver = spineConf.ver === "4.0" ? Laya.SpineVersion.v4_0 : Laya.SpineVersion.v3_8;
                node.load(formattedUrl, () => {
                    if (node.isDisposed) return;
                    if (spineConf.skinName != null) {
                        node.showSkinByName(spineConf.skinName);
                    } else if (spineConf.skinIndex != null) {
                        node.showSkinByIndex(spineConf.skinIndex);
                    }
                    if (spineConf.playbackRate != null) {
                        node.playbackRate = spineConf.playbackRate;
                    }
                    if (spineConf.playing === false) {
                        node.paused();
                        return;
                    }
                    const playTarget = spineConf.play != null ? spineConf.play : spineConf.animationName;
                    if (playTarget != null) {
                        node.play(
                            playTarget,
                            spineConf.loop ?? true,
                            spineConf.force ?? true,
                            spineConf.start ?? 0,
                            spineConf.end ?? 0,
                            spineConf.freshSkin ?? true,
                            spineConf.playAudio ?? true
                        );
                    }
                }, ver);
            }
        }
        // 9. 组关联与通用后置属性绑定 (对齐 GObject.setup_afterAdd 第 1558~1564 行)
        if (elData.tooltips) node.tooltips = elData.tooltips;
        if (elData.group && parentNode) {
            const grp = UIFactoryPipeline.resolveChild(parentNode, elData.group);
            if (grp instanceof fgui.GGroup) {
                node.group = grp;
            }
        }

        // 10. 集中装配齿轮 Gears
        setupGearsFunc(node, elData, parentNode, index);

        // 11. 官方生命周期保护期结束，解除锁定
        node["_underConstruct"] = false;
    }

    private static parseImageFlip(flip: NonNullable<IImageConfig["flip"]>): number {
        if (typeof flip === "number") return flip;
        if (flip === "horizontal") return fgui.FlipType.Horizontal;
        if (flip === "vertical") return fgui.FlipType.Vertical;
        if (flip === "both") return fgui.FlipType.Both;
        return fgui.FlipType.None;
    }

    private static parseImageFillMethod(method: NonNullable<IImageConfig["fillMethod"]>): number {
        if (typeof method === "number") return method;
        if (method === "horizontal") return fgui.FillMethod.Horizontal;
        if (method === "vertical") return fgui.FillMethod.Vertical;
        if (method === "radial90") return fgui.FillMethod.Radial90;
        if (method === "radial180") return fgui.FillMethod.Radial180;
        if (method === "radial360") return fgui.FillMethod.Radial360;
        return fgui.FillMethod.None;
    }

    private static parseScale9Grid(grid: NonNullable<IImageConfig["scale9Grid"]>): Nullable<Laya.Rectangle> {
        const parts = Array.isArray(grid) ? grid : grid.split(",").map(s => Number(s.trim()));
        if (parts.length < 4 || parts.some(n => Number.isNaN(n))) return null;
        return new Laya.Rectangle(parts[0], parts[1], parts[2], parts[3]);
    }

    private static applyImageTexture(node: fgui.GImage, tex: Laya.Texture, imgConf: IImageConfig): void {
        const srcW = tex.sourceWidth || tex.width;
        const srcH = tex.sourceHeight || tex.height;
        node.sourceWidth = srcW;
        node.sourceHeight = srcH;
        node.image.texture = tex;
        if (imgConf.width == null || imgConf.height == null) {
            const targetW = imgConf.width ?? srcW;
            const targetH = imgConf.height ?? srcH;
            if (imgConf.width == null) node.initWidth = targetW;
            if (imgConf.height == null) node.initHeight = targetH;
            node.setSize(targetW, targetH, true);
            if (node.flip !== fgui.FlipType.None) {
                const curFlip = node.flip;
                node.flip = fgui.FlipType.None;
                node.flip = curFlip;
            }
        }
    }
}
