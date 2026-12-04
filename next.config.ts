import type { NextConfig } from "next";

import {surveyBasePath} from "./lib/survey/paths";

const nextConfig: NextConfig = {
  basePath: surveyBasePath,
  output: process.env.SURVEY_ECS_BUILD === "1" ? "standalone" : undefined,
  turbopack: {
    resolveAlias: {
      "@/lib/survey/runtime": "./lib/survey/runtime-node.ts",
    },
  },
};

export default nextConfig;
