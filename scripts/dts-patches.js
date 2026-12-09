'use strict';

/**
 * 第三方 .d.ts（libs/ -> bin/）AST 类型补丁配置
 *
 * Key 为 libs/ 下的相对路径（统一使用 `/` 分隔），Value 为按顺序执行的 AST 修改规则数组。
 * 支持的 action：
 * - setSignature: { target, typeParameters?, params?, returnType?, overloadIndex?, match? }
 * - setType: { target, type, param?, paramIndex?, overloadIndex?, match? }
 * - setTypeParameters: { target, typeParameters, overloadIndex?, match? }
 * - setModifiers: { target, add?, remove?, overloadIndex?, match? }
 * - setOptional: { target, optional, param?, paramIndex?, overloadIndex?, match? }
 * - setHeritage: { target, clause: 'extends'|'implements', types }
 * - addMember: { target, code, position?: 'start'|'end' }
 * - remove: { target, keepComments?, overloadIndex?, match? }
 * - custom: { transform(sourceFile, ts, helpers) }
 */
module.exports = {
    'LayaAir.d.ts': [
        {
            action: 'setSignature',
            target: 'Laya.Node.addComponentIntance',
            typeParameters: 'T extends Component',
            params: [{param: 'component', type: 'T'}],
            returnType: 'T'
        },
        {
            action: 'setSignature',
            target: 'Laya.Node.addComponent',
            typeParameters: 'T extends Component',
            params: [{param: 'componentType', type: 'new (...args: any[]) => T'}],
            returnType: 'T'
        },
        {
            action: 'setSignature',
            target: 'Laya.Node.getComponent',
            typeParameters: 'T extends Component',
            params: [{param: 'componentType', type: 'abstract new (...args: any[]) => T'}],
            returnType: 'T'
        },
        {
            action: 'setSignature',
            target: 'Laya.Node.getComponents',
            typeParameters: 'T extends Component',
            params: [{param: 'componentType', type: 'abstract new (...args: any[]) => T'}],
            returnType: 'T[]'
        }
    ],
    'fairygui.d.ts': [
        {
            action: 'setSignature',
            target: 'fgui.GComponent.getChildAt',
            typeParameters: 'T extends GObject = GObject',
            params: [{param: 'index', type: 'number'}],
            returnType: 'T'
        },
        {
            action: 'setSignature',
            target: 'fgui.GComponent.getChild',
            typeParameters: 'T extends GObject = GObject',
            params: [{param: 'name', type: 'string'}],
            returnType: 'T'
        }
    ]
};
