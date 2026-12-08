# Velo 开发约定

## 样式

- 页面和组件样式只能使用 CSS Modules（`*.module.scss`），并在组件中通过 `styles.xxx` 引用。
- 不要新增全局 CSS 文件，也不要使用内联 `style`、`imgStyle` 等直接写视觉样式（颜色、间距、布局、尺寸等）。
- `apps/web/src/styles/reset.css` 仅用于全局 reset，不得写入业务组件样式。
- 动态数值通过 CSS 自定义属性传递（例如 `style={{ '--value': x }}`），具体样式声明写在 module 中。
- 样式文件与组件同名放在同目录，类名使用 camelCase，优先复用 Semi 主题变量（`--semi-*`）。
