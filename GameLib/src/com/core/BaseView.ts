import HistoryManager = tsCore.HistoryManager;

export class BaseView extends tsCore.EView {

    constructor() {
        super();
    }

    /** 返回按钮处理事件 */
    protected backHandler() {
        if (this.parent)
            HistoryManager.backHistory()
    }

}