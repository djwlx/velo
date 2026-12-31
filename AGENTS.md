# Velo 开发约定

## 代码组织与封装准则

- 以**高内聚、低耦合**为目标组织代码：相关的数据和逻辑放在同一模块内，模块之间通过清晰、稳定的接口交互。
- 遵循现有分层结构：路由只处理参数和响应，服务层处理业务逻辑，仓储层负责数据访问，外部站点适配放在 `providers/`；不要在路由或组件中直接混入数据查询和外部请求逻辑。
- 保持单向依赖：上层可以依赖下层，下层不要反向依赖上层；避免循环依赖和跨模块直接访问内部实现。
- 拆分是为了表达职责，而不是制造文件：单个文件只承担清晰的职责；当文件同时处理多个独立职责时按需拆分为 `components/`、`hooks/`、`services/`、`repositories/`、`utils/` 等小模块。

## 后端分层约定

- **路由（`route.ts` / `routes/`）**：只负责注册路径、HTTP 方法、权限/中间件和挂载子路由，调用 service 提供的处理函数；不解析 `query`/`param`/`body`，不校验参数，不做业务判断，不直接访问数据库、仓储或外部服务，也不返回具体业务错误细节。
- **服务（`services/`）**：负责参数解析、输入校验、业务规则、流程编排和结果映射；调用 repository、libs、providers 等下层模块，向路由返回类型化结果或提供 Hono handler。service 可以依赖 utils，但不应直接写 SQL。
- **仓储（`repositories/`）**：只封装数据库操作（查询、写入、事务、聚合等），返回数据库行或明确的查询结果；不依赖 Hono/HTTP 上下文，不解析请求参数，不把数据库行映射成接口 DTO，不发起外部请求。
- **表定义（`schema.ts`）**：只定义数据库表、字段、索引、外键和从表推断的类型；不放置请求参数解析、业务判断或接口响应类型。
- **工具函数（`utils/`）**：模块通用工具放在对应模块的 `utils/` 中，全局通用工具放在 `src/utils/`；不要把工具函数散落在 `routes/`、`services/` 等目录或模块根目录。强绑定某个 provider 适配器的解析辅助函数可以留在该适配器目录内。
- **DTO / 响应映射**：数据库行到 API 返回结构的转换放在 service（或 service 层的 mapper）中，不放进 repository。
- 依赖方向保持 `routes -> services -> repositories/schema`，service 可依赖 `providers/`、`libs/`、`utils/`；repository 不得反向依赖 service/route，避免循环依赖。
- 组件保持可组合和可复用：页面负责编排，具体展示拆成组件，状态与请求逻辑抽成 hooks 或 service；避免一个组件同时承担表单、请求、轮询、弹窗和渲染等全部职责。
- 函数、组件和类型命名清晰，一个函数只做一件事；优先复用已有工具和类型，避免复制粘贴实现。
- 不为一次性逻辑过度抽象，也不保留无意义的兼容层和重复重导出；只有真实公共入口、跨模块契约或外部兼容确有需要时才保留转发文件。
- 保持改动聚焦：不顺手重写无关代码；删除确实无用的死代码和未使用导出。
- 边界处校验输入，错误在合适的层级处理并保留上下文；避免吞掉错误、魔法值和随意类型断言。

## 组件与主题

- 优先使用 Semi Design（`@douyinfe/semi-ui`、`@douyinfe/semi-icons`）已有组件、props 和交互能力，不要用原生控件或自行实现重复造轮子；只有 Semi 没有合适组件时才自定义。
- 优先使用 Semi Design 主题 token（`--semi-*`）及组件默认样式，避免硬编码颜色、间距、圆角、阴影等视觉值。

## 样式

- Modal 底部按钮优先使用 Semi Modal 自带配置（`okText`、`cancelText`、`onOk`、`onCancel`、`confirmLoading`、`okButtonProps`、`cancelButtonProps`）；需要自定义底部时可以直接使用 `footer`，Semi 默认已带按钮间距，直接把 Semi `Button` 放进 `footer` 即可，不要额外包 `Space` 或覆盖 footer 布局导致挤压。
- 页面和组件样式只能使用 CSS Modules（`*.module.scss`），并在组件中通过 `styles.xxx` 引用。
- 不要新增全局 CSS 文件，也不要使用内联 `style`、`imgStyle` 等直接写视觉样式（颜色、间距、布局、尺寸等）。
- `web/src/styles/reset.css` 仅用于全局 reset，不得写入业务组件样式。
- 动态数值通过 CSS 自定义属性传递（例如 `style={{ '--value': x }}`），具体样式声明写在 module 中。
- 样式文件与组件同名放在同目录，类名使用 camelCase，优先复用 Semi 主题变量（`--semi-*`）。
- 组件需要样式、工具函数、hooks 等配套文件时，使用独立文件夹组织，入口统一为 `index.tsx`，样式与工具放在同目录，例如：
  ```text
  components/
    folder-card/
      index.tsx
      index.module.scss
      useFolderCard.ts
      utils.ts
  ```
  没有配套文件的简单组件可以保持单文件形式。
- 样式不是禁区：必要时可以使用自定义样式，但只用于 Semi 组件默认样式和 props 无法满足的设计或交互，不要为了“看起来更好”随意堆叠样式。
- 非必要不添加额外样式：优先使用 Semi 组件默认样式、props 和主题变量；只有默认样式无法满足设计/交互，或需要修复明确问题时才写自定义样式。
- 不要为了“看起来更好”随意覆盖组件内部类名、圆角、间距、颜色等；确需覆盖时，尽量缩小作用域并注释原因。
