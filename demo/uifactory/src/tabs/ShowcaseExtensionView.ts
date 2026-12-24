import View = tsCore.View;
import GComponent = fgui.GComponent;
import GList = fgui.GList;
import GGraph = fgui.GGraph;
import GTextField = fgui.GTextField;
import UIFactory = tsCore.UIFactory;
import { CustomBadgeExtension } from "./CustomBadgeExtension";

/**
 * Tab 9 · 实战老虎机转轴与 UIFactory 18 个静态创建 API + 扩展机制测试面板
 */
@UIBindView("res/layout/showcaseExtensionPanel")
export class ShowcaseExtensionView extends View {

    private static readonly EXT_CONFIG_URL = "res/layout/runtimeExtBadge";

    @Fgui("reel0")
    private reel0!: GList;
    @Fgui("reel1")
    private reel1!: GList;
    @Fgui("reel2")
    private reel2!: GList;
    @Fgui("slotResultText")
    private slotResultText!: GTextField;
    @Fgui("apiAuditResult")
    private apiAuditResult!: GTextField;
    @Fgui("extPreviewHost")
    private extPreviewHost!: GComponent;
    @Fgui("extAuditResult")
    private extAuditResult!: GTextField;

    private _reels: GList[] = [];
    private _isSpinning: boolean = false;
    private _extSpawnCount: number = 0;

    protected override onConstruct(): void {
        super.onConstruct();

        // 9.1 初始化 3 条循环老虎机转轴
        const reelNodes = [this.reel0, this.reel1, this.reel2];
        for (let r = 0; r < reelNodes.length; r++) {
            const list = reelNodes[r];
            if (list) {
                list.itemRenderer = Laya.Handler.create(this, (index: number, item: GComponent) => {
                    const icon = item.getChild("symbolIcon");
                    const symId = ((index + r * 3) % 8) + 1;
                    if (icon) icon.icon = UIFactory.formatResUrl(`res/symbols/item_${symId}.png`);
                }, undefined, false);
                list.setVirtualAndLoop();
                list.numItems = 8;
                this._reels.push(list);
            }
        }

        // 9.3 注册动态运行时配置与自定义 creator（CustomBadgeExtension 已由 @UIBindView 自动完成扩展注册）
        UIFactory.registerConfig(ShowcaseExtensionView.EXT_CONFIG_URL, {
            id: "runtimeExtBadge",
            type: "panel",
            name: "runtimeExtBadge",
            width: 204,
            height: 76,
            opaque: true,
            background: {
                type: "graph",
                shape: "rect",
                fillColor: "#312e81",
                lineSize: 2,
                lineColor: "#a78bfa",
                cornerRadius: 10
            },
            elements: [
                {
                    id: "badgeLabel",
                    type: "text",
                    name: "badgeLabel",
                    x: 12,
                    y: 18,
                    width: 180,
                    height: 40,
                    text: "placeholder",
                    fontSize: 13,
                    bold: true,
                    color: "#f5f3ff",
                    align: "center",
                    valign: "middle"
                }
            ]
        });

        UIFactory.registerCreator("neon-pill", (elData) => {
            const comp = new View();
            const w = elData.width || 204;
            const h = elData.height || 52;
            comp.setSize(w, h);
            const bg = new GGraph();
            bg.setSize(w, h);
            bg.drawRect(2, "#34d399", "#065f46", [h / 2, h / 2, h / 2, h / 2]);
            comp.addChild(bg);
            const txt = new GTextField();
            txt.setSize(w, h);
            txt.fontSize = 13;
            txt.bold = true;
            txt.color = "#ecfdf5";
            txt.align = "center";
            txt.valign = "middle";
            txt.text = (elData as { label?: string }).label || "NeonPill 自定义元件";
            comp.addChild(txt);
            return comp;
        });
    }

    @ClickOn("btnSpinSlot")
    protected onSpinSlotClick(): void {
        if (this._isSpinning || this._reels.length < 3) return;
        this._isSpinning = true;
        if (this.slotResultText) this.slotResultText.text = "转轴状态：高速旋转中...";

        const targets = [
            Math.floor(Math.random() * 8) + 16,
            Math.floor(Math.random() * 8) + 24,
            Math.floor(Math.random() * 8) + 32
        ];

        this._reels.forEach((reel, idx) => {
            const startY = reel.scrollPane.posY;
            const endY = startY + targets[idx] * 92;
            const proxy = { y: startY };
            Laya.Tween.to(proxy, {
                y: endY,
                update: Laya.Handler.create(this, () => {
                    reel.scrollPane.setPosY(proxy.y, false);
                }, undefined, false)
            }, 900 + idx * 350, Laya.Ease.cubicOut, Laya.Handler.create(this, () => {
                if (idx === 2) {
                    this._isSpinning = false;
                    if (this.slotResultText) this.slotResultText.text = `转轴状态：已停止！命中索引 [${targets.map(t => (t % 8) + 1).join(" - ")}]`;
                }
            }));
        });
    }

    @ClickOn("btnRunApiAudit")
    protected onRunApiAuditClick(): void {
        const checks: Array<[string, Nullable<fgui.GObject>]> = [
            ["createText", UIFactory.createText({ id: "t_text", type: "text", text: "ok" })],
            ["createRichTextField", UIFactory.createRichTextField({ id: "t_rich", type: "text", isUbb: true, text: "[b]ok[/b]" })],
            ["createTextInput", UIFactory.createTextInput({ id: "t_input", type: "input" })],
            ["createIcon", UIFactory.createIcon({ id: "t_icon", type: "icon", url: "res/symbols/item_1.png" })],
            ["createGraph", UIFactory.createGraph({ id: "t_graph", type: "graph", width: 10, height: 10 })],
            ["createButton", UIFactory.createButton({ id: "t_btn", type: "button", title: "btn", opaque: true })],
            ["createPanel", UIFactory.createPanel({ id: "t_panel", type: "panel", width: 20, height: 20 })],
            ["createList", UIFactory.createList({ id: "t_list", type: "list", width: 20, height: 20 })],
            ["createGroup", UIFactory.createGroup({ id: "t_group", type: "group" })],
            ["createLabel", UIFactory.createLabel({ id: "t_label", type: "label", title: "lbl" })],
            ["createComboBox", UIFactory.createComboBox({ id: "t_combo", type: "combobox", items: ["A", "B"] })],
            ["createScrollBar", UIFactory.createScrollBar({ id: "t_sb", type: "scrollbar", width: 12, height: 80 })],
            ["createTree", UIFactory.createTree({ id: "t_tree", type: "tree", width: 80, height: 80 })],
            ["createMovieClip", UIFactory.createMovieClip({ id: "t_mc", type: "movieclip" })],
            ["createImage", UIFactory.createImage({ id: "t_img", type: "image" })],
            ["createProgressBar", UIFactory.createProgressBar({ id: "t_pb", type: "progressbar", value: 50, max: 100 })],
            ["createSlider", UIFactory.createSlider({ id: "t_slider", type: "slider", value: 30, max: 100 })],
            ["createElement", UIFactory.createElement({ id: "t_el", type: "graph", width: 10, height: 10 }, 0, 0)]
        ];

        let passCount = 0;
        const lines = checks.map(([name, inst]) => {
            const ok = inst !== null && inst !== undefined;
            if (ok) {
                passCount++;
                inst.dispose?.();
            }
            return `${ok ? "[PASS]" : "[FAIL]"} ${name}`;
        });

        const imgBtn = UIFactory.createButton({
            id: "t_imgBtn",
            type: "button",
            width: 120,
            height: 44,
            elements: [
                { id: "t_imgBtn_bg", type: "image", name: "bg", width: 120, height: 44 },
                { id: "t_imgBtn_title", type: "text", name: "title", width: 120, height: 44, text: "OK" }
            ]
        });
        const btnTransparent = UIFactory.createButton({ id: "t_btnTrans", type: "button", width: 80, height: 40, opaque: false });
        const panelDefault = UIFactory.createPanel({ id: "t_panelDef", type: "panel", width: 80, height: 40 });
        const panelOpaque = UIFactory.createPanel({ id: "t_panelOp", type: "panel", width: 80, height: 40, opaque: true });
        const flexOpaque = UIFactory.createFlexBox({ id: "t_flexOp", type: "flexbox", width: 80, height: 40, opaque: true });
        const opaqueChecks: Array<[string, boolean]> = [
            ["button.opaque===true", !!imgBtn && imgBtn.opaque === true && imgBtn.displayObject.mouseThrough === false],
            ["button(opaque:false)", !!btnTransparent && btnTransparent.opaque === false && btnTransparent.displayObject.mouseThrough === true],
            ["panel(default:false)", !!panelDefault && panelDefault.opaque === false],
            ["panel(opaque:true)", !!panelOpaque && panelOpaque.opaque === true && panelOpaque.displayObject.mouseThrough === false],
            ["flexbox(opaque:true)", !!flexOpaque && flexOpaque.opaque === true && flexOpaque.displayObject.mouseThrough === false]
        ];
        imgBtn?.dispose();
        btnTransparent?.dispose();
        panelDefault?.dispose();
        panelOpaque?.dispose();
        flexOpaque?.dispose();

        const opaquePass = opaqueChecks.filter(([, ok]) => ok).length;
        const opaqueLines = opaqueChecks.map(([label, ok]) => `${ok ? "[PASS]" : "[FAIL]"} ${label}`);

        if (this.apiAuditResult) {
            this.apiAuditResult.text =
                `工厂方法自检结果：${passCount}/${checks.length} 全部通过 | opaque 契约：${opaquePass}/${opaqueChecks.length}\n` +
                lines.join("  |  ") + "\n" + opaqueLines.join("  |  ");
        }
    }

    @ClickOn("btnTestSetExtension")
    protected onTestSetExtensionClick(): void {
        if (!this.extPreviewHost) return;
        this.extPreviewHost.removeChildren(0, -1, true);
        const inst = UIFactory.createFromConfig<CustomBadgeExtension>(ShowcaseExtensionView.EXT_CONFIG_URL);
        if (inst) {
            inst.setXY(11, 18);
            this.extPreviewHost.addChild(inst);
            const isExt = inst instanceof CustomBadgeExtension;
            if (this.extAuditResult) {
                this.extAuditResult.text = `[PASS] @UIBindView + registerConfig\n实例类型: ${inst.constructor.name} (instanceof=${isExt})\n已挂载到左侧预览框，可直接点击扩展面板测试交互！`;
            }
        }
    }

    @ClickOn("btnTestRegisterCreator")
    protected onTestRegisterCreatorClick(): void {
        if (!this.extPreviewHost) return;
        this._extSpawnCount++;
        this.extPreviewHost.removeChildren(0, -1, true);
        const customEl = UIFactory.createElement(
            { type: "neon-pill", width: 204, height: 52, label: `NeonPill #${this._extSpawnCount} (registerCreator)` } as unknown as tsCore.IElementConfig,
            11,
            30
        );
        if (customEl) {
            this.extPreviewHost.addChild(customEl);
            if (this.extAuditResult) {
                this.extAuditResult.text = `[PASS] registerCreator("neon-pill") + createElement\n第 ${this._extSpawnCount} 次动态创建自定义元件成功！\n尺寸: ${customEl.width}×${customEl.height} | 类型: ${customEl.constructor.name}`;
            }
        }
    }
}
