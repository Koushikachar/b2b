import type { StorybookConfig } from '@storybook/nextjs';

const config: StorybookConfig = {
  "stories": [
    "../components/**/*.mdx",
    "../components/**/*.stories.@(js|jsx|mjs|ts|tsx)"
  ],
  "addons": [
    "@storybook/addon-a11y",
    "@storybook/addon-docs",
    "@storybook/addon-onboarding"
  ],
  "framework": "@storybook/nextjs",
  "staticDirs": [
    "../public"
  ],
  // Storybook's own page stays unminified: the minifier has unfixed security
  // warnings, so it is not installed (pnpm-workspace.yaml, overrides).
  webpackFinal(config) {
    for (const plugin of config.plugins ?? []) {
      if (plugin && "userOptions" in plugin) Object.assign(plugin.userOptions as object, { minify: false })
    }
    return config
  }
};
export default config;