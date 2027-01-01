# 八斗半 · 个人教学工作台

GitHub Pages 免费浏览器版。界面、样式与程序由此仓库统一维护；试卷识别、原卷预览、名单处理和错题文档导出在设备上完成，不需要付费解析服务器。

支持六学期、班级与试卷管理，DOCX/PDF 自动提取题号、题型与初中数学主题知识点，扫描件 OCR，参考答案关联，学生出勤与答题统计、正确率、批量每人独立 Word/PDF 错题文档，以及 Excel/Word 名单去重。

学生名单、原卷和答题记录保存在当前浏览器，不上传此公开仓库。换设备或清理浏览器数据前，请点击右上角“本机数据”导出完整备份；在另一设备导入即可恢复。仅导出记录不包含原卷。当前版本不提供自动云同步或账号登录，不使用固定前端密码伪装数据保护。

现代文件格式为 DOCX、PDF、XLSX；旧版 DOC/XLS 请先另存新格式。复杂 Word 公式与扫描边界应在预览中核对；对版式要求高的原卷，推荐上传 PDF。首次扫描识别需加载本网站提供的 OCR 引擎和语言包，手机处理速度取决于设备性能。

## 使用与维护

启用仓库 Settings → Pages → GitHub Actions 后，推送 `main` 会自动构建发布。免费公开仓库可使用 GitHub 提供的 `github.io` 地址，无需购买域名。不同网络下的连通性需要实际验证，不能保证所有中国大陆网络都稳定访问。

本地构建：

```sh
npm ci --prefix pages
npm run build --prefix pages
node pages/tests/dev-server.mjs
```

打开 `http://127.0.0.1:19473/badouban/` 测试。不要直接双击源码 HTML；浏览器模块、PDF Worker 和 OCR Worker 需要 HTTP/HTTPS。

仓库的 `index.html`、`assets/`、`lib/` 保留页面与分析规则的源文件，`pages/scripts/build.mjs` 生成真正发布的 `pages/dist/`。`lib/` 中的 Node.js 外壳不会在 GitHub Pages 上运行；构建程序仅提取可在浏览器复用的题目与名单分析函数。

此项目使用 PDF.js、Tesseract.js、docx、docx-preview、pdf-lib、fflate 和 html2canvas。程序遵循各依赖许可发布，识别结果仅供教学整理，不能保证所有文档排版与复杂数学公式零误差。
