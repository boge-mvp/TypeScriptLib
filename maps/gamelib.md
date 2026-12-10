---
description: "GameLib 游戏业务与 Slot 引擎子地图（GameLib/src/）：覆盖顶层入口、场景基类、Slot 滚动策略、资源加载器、网络、特效与业务组件。"
keywords: ["GameLib", "APP", "BaseScene", "SlotScrollStrategyFactory", "AssetsLoader", "SocketManager", "BaseSlotView"]
status: active
---

# GameLib 业务与 Slot 引擎子地图 (`GameLib/src/`)

`GameLib` 构建在 `TSCore` 之上（命名空间 `gameLib`），编译强依赖 `TSCore/bin/*.d.ts`。

## 1. 全局声明与顶层入口 (`GameLib/src/*.d.ts`, `global/`, `com/`)
- **全局与类型**：`GameLib/src/entity.d.ts`、`GameLib/src/global/Types.ts`、`GameLib/src/global/annotation/FGUIAnnotations.ts`
- **顶层业务入口 (`GameLib/src/com/`)**：
  - `GameLib/src/com/Activation.ts :: Activation`（应用启动激活与监听）
  - `GameLib/src/com/Player.ts :: Player`（玩家数据模型）
  - `GameLib/src/com/Interfaces.ts :: IGameData, IData, ILogin, IGuestModel`
  - `GameLib/src/com/ActionLib.ts :: ActionLib`、`GameLib/src/com/LibStr.ts :: LibStr`

## 2. 场景/视图基类与游戏模型 (`com/core/`)
- **场景与窗口基类**：`BaseScene.ts :: BaseScene`、`BaseView.ts :: BaseView`、`BaseWindow.ts :: BaseWindow`、`BaseSkeletonWindow.ts :: BaseSkeletonWindow`、`BaseStarter.ts :: BaseStarter`、`LoadComponent.ts :: LoadComponent`
- **数据与通信模型**：`BaseGameData.ts :: BaseGameData`、`GameModel.ts :: GameModel`、`GameServlet.ts :: GameServlet`
- **Slot 核心模型与视图**：`BaseSlotView.ts :: BaseSlotView`、`BaseSlotItem.ts :: BaseSlotItem`、`BaseSlotGameData.ts :: BaseSlotGameData`、`SlotModel.ts :: SlotModel`、`SlotScrollModel.ts :: SlotScrollModel`、`SlotScrollTweenModel.ts :: SlotScrollTweenModel`

## 3. Slot 滚动策略族 (`GameLib/src/com/core/strategy/`)
- **策略接口与工厂**：
  - `GameLib/src/com/core/strategy/ISlotScrollStrategy.ts :: ScrollStrategyType, IScrollStrategy`
  - `GameLib/src/com/core/strategy/SlotScrollStrategyFactory.ts :: SlotScrollStrategyFactory`
- **内置滚动策略实现**：`LinearScrollStrategy.ts :: LinearScrollStrategy`、`EaseInOutScrollStrategy.ts :: EaseInOutScrollStrategy`、`ElasticScrollStrategy.ts :: ElasticScrollStrategy`、`BounceScrollStrategy.ts :: BounceScrollStrategy`、`BackOutScrollStrategy.ts :: BackOutScrollStrategy`、`AnticipationScrollStrategy.ts :: AnticipationScrollStrategy`、`SlamStopScrollStrategy.ts :: SlamStopScrollStrategy`

## 4. 管理器、资源加载与网络 (`com/manager/`, `com/net/`, `com/configs/`, `com/kit/`)
- **管理器 (`com/manager/`)**：
  - `GameLib/src/com/manager/APP.ts :: APP`、`GameLib/src/com/manager/AppManager.ts :: AppManager`、`GameLib/src/com/manager/SceneManager.ts :: SceneManager`
  - `GameLib/src/com/manager/AssetsLoader.ts :: AssetsLoader, ICompactVersionConfig`（资源加载与版本哈希解析，规范见 `资源哈希配置JSON规范.md`）
  - `GameLib/src/com/manager/AppRecordManager.ts :: AppRecordManager`、`GameLib/src/com/manager/AnalyticsManager.ts :: AnalyticsManager`
- **网络 (`com/net/`)**：`SocketManager.ts :: SocketManager`、`UrlParam.ts :: UrlParam`、`Common.ts :: Common`
- **配置与套件 (`com/configs/`, `com/kit/`)**：`GameLib/src/com/configs/LoaderConfig.ts`、`GameLib/src/com/kit/GameConfigKit.ts`

## 5. 特效、业务视图、接口与工具 (`com/effect/`, `com/specialEffects/`, `com/view/`, `com/interfaces/`, `com/utils/`)
- **金币喷射特效 (`com/effect/`)**：`GoldEffect.ts`、`GoldLaunch.ts`、`GoldLoader.ts`、`GoldSpray.ts`、`GoldSprayAni.ts`
- **卡牌特效 (`com/specialEffects/`)**：`Deck.ts :: Deck`、`Card.ts :: Card`
- **通用业务弹窗与组件 (`com/view/`)**：`WaitResult.ts`、`RoomNotice.ts`、`RechargeSuccessWindow.ts`、`PromptWindow.ts`、`PromptTip.ts`、`NoticeView.ts`、`LoadingWindow.ts`、`ImageWindow.ts`、`HtmlWindow.ts`、`HomePrompt.ts`、`GlobalWaiting.ts`、`CardDeck.ts`、`ActivityButton.ts`
- **业务接口 (`com/interfaces/`)**：`IHomeServlet.ts`、`IHomeScene.ts`、`IHomeModel.ts`、`IGameServlet.ts`、`IGameScene.ts`、`IGameModel.ts`、`IGame.ts`、`IFruit.ts`
- **业务工具 (`com/utils/`)**：`GoldAniUtils.ts`、`FruitRotationUtils.ts`、`CounterUtils.ts`、`CopyObject.ts`、`StateCode.ts`、`ShowUtils.ts`、`RotationUtils.ts`、`ResUtils.ts`、`ObjectUtil.ts`、`JSUtils.ts`
