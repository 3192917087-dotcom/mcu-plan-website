# 雄鸡工作室

[打开方案设计](https://3192917087-dotcom.github.io/mcu-plan-website/studio-v2/#scheme)

`studio-v2/` 是网站源码，包括方案设计、论文写作、参考文献和项目库。仓库根入口会跳转到方案设计，发布时保留 `studio-v2/` 路径。

## 本地预览

在仓库根目录运行：

```powershell
node studio-v2/tests/mock-server.mjs 8765
```

打开 [本地方案设计](http://127.0.0.1:8765/studio-v2/#scheme)。需要使用真实生成服务时，在工作台的 API 设置中填写自己的账户配置。

## 发布

GitHub Pages 从 `main` 分支的仓库根目录部署。完成测试并提交改动后，推送到原仓库即可发布：

```powershell
git push origin main
```

可在 [GitHub Actions](https://github.com/3192917087-dotcom/mcu-plan-website/actions/workflows/pages/pages-build-deployment) 查看部署结果。
