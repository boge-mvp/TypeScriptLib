export class EResInfo {
    /** 当前单次加载文件使用的域名下标 */
    useIndex!: number

    url!: string
    type?: string
    cache!: boolean
    ignoreCache?: boolean
    originalUrl?: string
    group?: string
    createCache!: boolean
    complete?: Laya.Handler
    progress?: Laya.Handler
    priority!: number
    useWorkerLoader?: boolean

    createConstructParams?: Nullable<unknown[]>
    createPropertyParams?: Nullable<Record<string, unknown>>
}
