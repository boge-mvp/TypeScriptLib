import { Body, Delete, Get, Header, HttpClient, Path, Post, Put, Query } from "../experimental/NetworkAnnotations";
import { Cache, CacheClear, CacheRefresh } from "../experimental/StorageAnnotations";

/**
 * 用户资料响应模型
 */
export interface IUserProfile {
    id: string;
    name: string;
    level: number;
    updatedAt: number;
    tag?: string;
}

/**
 * 声明式用户 HTTP 客户端服务
 * 演示 @HttpClient、@Get/@Post/@Put/@Delete、参数装饰器与 @Cache/@CacheClear/@CacheRefresh 协同工作
 */
@HttpClient()
export class UserApiService {

    @Cache({ key: (id: unknown) => "user:" + String(id), storage: "local", ttl: 30000 })
    @Get("/users/{id}")
    public fetchUser(
        @Path("id") id: string,
        @Query("tag") tag?: string,
        @Header("X-Trace") trace?: string
    ): Promise<IUserProfile> {
        void id;
        void tag;
        void trace;
        return Promise.reject(new Error("Not intercepted"));
    }

    @CacheClear({ key: (id: unknown) => "user:" + String(id), storage: "local" })
    @Post("/users/{id}/rename")
    public renameUser(
        @Path("id") id: string,
        @Body body: { name: string }
    ): Promise<IUserProfile> {
        void id;
        void body;
        return Promise.reject(new Error("Not intercepted"));
    }

    @CacheRefresh({ key: (id: unknown) => "user:" + String(id), storage: "local", ttl: 30000 })
    @Put("/users/{id}/level")
    public levelUpUser(
        @Path("id") id: string,
        @Body body: { delta: number }
    ): Promise<IUserProfile> {
        void id;
        void body;
        return Promise.reject(new Error("Not intercepted"));
    }

    @Delete("/users/{id}/session")
    public revokeSession(
        @Path("id") id: string
    ): Promise<{ ok: boolean; id: string }> {
        void id;
        return Promise.reject(new Error("Not intercepted"));
    }
}
