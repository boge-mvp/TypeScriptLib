import {ELoader} from "../extends/ELoader";
import {StringUtil} from "../utils/StringUtil";
import {Log} from "../Log";
import Utils = Laya.Utils;
import Render = Laya.Render;

export enum EnvType { PROD, DEV, TEST}

/**
 * 配置工具
 */
export class ConfigKit {

    /**
     * 从 window 中获取指定的对象
     */
    static get<T>(key?: string): Nullable<T> {
        return key ? Reflect.get(window, key) : undefined
    }

    /**
     * 将自动检测当前环境是否支持webp图片
     *
     * 如果网址携带参数webp将会强制使用webp图片
     */
    static useWebp() {
        let isWebp = false
        if (!Render.isConchApp && Environment.active != EnvType.TEST) {
            isWebp = window.document.createElement('canvas')?.toDataURL('image/webp')?.indexOf('data:image/webp') == 0
        }
        if (isWebp || Utils.getQueryString("webp")) {
            ELoader.isWebp = true
            Log.info("Support webp")
        }
        return isWebp
    }

    /**
     * 运行环境检测
     * @param url 检测地址
     * @param [isPathName=true] 是否检测路径
     */
    static env(url?: string, isPathName = true) {
        let value = Utils.getQueryString("env")
        if (StringUtil.isNotEmpty(value)) {
            const valueEnv = Environment.findEnv(value)
            if (valueEnv !== null) {
                Environment.active = valueEnv
                return valueEnv
            }
        }
        let checkUrl = url ?? window.location.host
        if (ConfigKit.isLocalHost(checkUrl)) {
            Environment.active = EnvType.TEST
            return EnvType.TEST
        }
        Environment.active = Environment.DEFAULT_ENV
        if(!ConfigKit._check(checkUrl) && !url && isPathName) {
            ConfigKit._check(window.location.pathname)
        }
        return Environment.active
    }

    /**
     * 判断指定地址或当前页面域名是否为本地地址（localhost / 本地 IP / 内网 IP）
     * @param url 可选，支持完整 URL、host:port 或纯 hostname；缺省取 window.location.hostname
     */
    static isLocalHost(url?: string): boolean {
        const raw = (url ?? (typeof window !== "undefined" ? window.location.hostname : "")).trim()
        if (StringUtil.isEmpty(raw)) return false

        const hostname = ConfigKit._extractHostname(raw).toLowerCase()
        if (!hostname) return false

        if (
            hostname === "localhost" ||
            hostname.endsWith(".localhost") ||
            hostname.endsWith(".local") ||
            hostname === "0.0.0.0" ||
            hostname === "::1" ||
            hostname.startsWith("fe80:") ||
            /^f[cd][0-9a-f]{2}:/.test(hostname)
        ) {
            return true
        }

        const ipv4 = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
        if (!ipv4) return false
        const a = Number(ipv4[1])
        const b = Number(ipv4[2])
        const c = Number(ipv4[3])
        const d = Number(ipv4[4])
        if (a > 255 || b > 255 || c > 255 || d > 255) return false

        return (
            a === 127 ||
            a === 10 ||
            (a === 172 && b >= 16 && b <= 31) ||
            (a === 192 && b === 168) ||
            (a === 169 && b === 254)
        )
    }

    private static _extractHostname(raw: string): string {
        const withoutScheme = raw.replace(/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//, "")
        const hostPort = withoutScheme.split(/[/?#]/)[0]
        if (hostPort.startsWith("[")) {
            const end = hostPort.indexOf("]")
            return end !== -1 ? hostPort.slice(1, end) : hostPort.slice(1)
        }
        const colonCount = (hostPort.match(/:/g) || []).length
        if (colonCount > 1) return hostPort
        return hostPort.split(":")[0]
    }

    /**
     * 检测
     * @param url
     */
    private static _check(url:string) {
        if (Environment.verify(url, Environment.TEST)) {
            Environment.active = EnvType.TEST
            return true
        } else if (Environment.verify(url, Environment.DEV)) {
            Environment.active = EnvType.DEV
            return true
        } else if (Environment.verify(url, Environment.PROP)) {
            Environment.active = EnvType.PROD
            return true
        }
        return false
    }

}


export class Environment {

    static TEST = ["test", "debug", "localhost"]
    static DEV = ["dev", "staging"]
    static PROP = ["prod", "production", "release"]
    /**
     * 默认环境
     * @default EnvType.PROD
     */
    static DEFAULT_ENV = EnvType.PROD

    /**
     * 当前运行环境，默认有三个环境
     * ```
     * dev:开发环境|test:测试环境|prod:生产环境
     * 根据域名判断环境
     * prod: prod|production|release
     * dev : dev|staging
     * test: test|debug
     * 判断依据：
     * https://www.game-prod.com prod 环境
     * https://www.game-prod-info.com prod环境
     * https://www.game-prod-info.dev prod环境
     *
     * https://www.game-dev-prod-info.com dev环境
     * https://dev.game-prod-test-info.com dev环境
     * https://www.dev.game-prod.com dev环境
     * https://www.dev-data.game.com dev环境
     *
     * ```
     * 默认使用 window.location.host 判断环境
     * @default EnvType.PROD
     */
    static active = Environment.DEFAULT_ENV

    /**
     * 验证环境
     * @param url url window.location.host
     * @param value 判断条件
     */
    static verify(url: string, value: string[]) {
        if (StringUtil.isEmpty(url) || value?.length < 1) return false
        // 后行断言在旧版本的 JavaScript 以及某些浏览器和环境中是不支持的，因此使用非捕获组更具有兼容性。
        return new RegExp(`\\b(${value.join("|")})\\b`).test(url)
        // return new RegExp("(?<=\\/|-|(\\.))" + value.join("|") + "(?=(\\.)|-)").test(url)
    }

    /**
     * 查询指定的环境是否存在
     * @param value test, debug, localhost, dev, staging, prod, production, release
     */
    static findEnv(value: string) {
        if (Environment.TEST.indexOf(value) != -1) return EnvType.TEST
        if (Environment.DEV.indexOf(value) != -1) return EnvType.DEV
        return Environment.PROP.indexOf(value) != -1 ? EnvType.PROD : null

    }
}
